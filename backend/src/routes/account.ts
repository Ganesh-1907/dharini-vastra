import argon2 from 'argon2';
import { Router, type Request, type Response } from 'express';
import { db, isUniqueViolation } from '../db.js';
import { cards } from '../data/products.js';
import { isProduction } from '../env.js';
import { AppError, badRequest, conflict, notFound, unauthorised } from '../lib/errors.js';
import { loginIpLimiter, loginLimiter, otpLimiter } from '../lib/limits.js';
import { route, z } from '../lib/route.js';
import { issueSession, revokeAll, revokeSession, rotateSession, type Realm, type Session } from '../lib/tokens.js';
import { ProductCard } from '../schemas/catalogue.js';
import { Id, identifier, IdParams, newPassword, Ok, ok, otpCode, paged, PageQuery, slice, text, When } from '../schemas/common.js';
import { Address, AddressInput } from '../schemas/orders.js';
import { releaseReservation } from '../services/orders.js';
import { assertSms, sendOtp, verifyOtp } from '../services/otp.js';

export const account = Router();
const auth = 'Account';

export const Profile = z.object({ id: Id, name: z.string(), email: z.string().nullable(), phone: z.string().nullable(), emailVerified: z.boolean(), phoneVerified: z.boolean() }).openapi('Profile');
export const SessionBody = z.object({ accessToken: z.string(), refreshToken: z.string().nullable() }).openapi('Session');
const Login = SessionBody.extend({ user: Profile }).openapi('LoginResult');
/** testCode is filled only when messages are not really being sent, in development. */
export const CodeSent = z.object({ sentTo: z.string(), testCode: z.string().nullable() }).openapi('CodeSent');

/** The mobile app keeps its refresh token in the device keychain; browsers get an httpOnly cookie. */
export const isNative = (req: Request) => req.headers['x-client'] === 'native';
const cookieName = (realm: Realm) => `dv_${realm}_refresh`;
export function sendSession(realm: Realm, req: Request, res: Response, s: Session) {
  if (isNative(req)) return { accessToken: s.accessToken, refreshToken: s.refreshToken };
  res.cookie(cookieName(realm), s.refreshToken, { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/api/v1', maxAge: s.refreshMaxAgeMs });
  return { accessToken: s.accessToken, refreshToken: null };
}
export const readRefresh = (realm: Realm, req: Request): string | undefined => {
  // A custom header cannot be sent by another site without passing CORS, which blocks forged refreshes.
  if (!req.headers['x-client']) return undefined;
  const fromBody = (req.body as { refreshToken?: unknown } | undefined)?.refreshToken;
  return isNative(req) ? (typeof fromBody === 'string' ? fromBody : undefined) : (req.cookies as Record<string, string>)[cookieName(realm)];
};
export const clearSession = (realm: Realm, res: Response) => res.clearCookie(cookieName(realm), { path: '/api/v1' });

const isEmail = (s: string) => s.includes('@');
const by = (id: string) => (isEmail(id) ? { email: id } : { phone: id });
export const mask = (id: string) => (isEmail(id) ? id.replace(/^(.{2}).*(@.*)$/, '$1•••$2') : `••••• ${id.slice(-4)}`);
const verifiedField = (id: string) => (isEmail(id) ? { emailVerified: true } : { phoneVerified: true });
// Hashing something for unknown accounts keeps the response time the same, so accounts cannot be guessed.
const decoy = argon2.hash('not-a-real-password');

route(account, {
  method: 'post', path: '/auth/register', tag: auth, summary: 'Create an account and send a code', auth: 'public', before: [otpLimiter],
  body: z.object({ name: text(80, 'Enter your name.'), identifier, password: newPassword }), response: CodeSent,
}, async ({ body }) => {
  if (!isEmail(body.identifier)) assertSms();
  const existing = await db.user.findUnique({ where: by(body.identifier) });
  const verified = existing && (isEmail(body.identifier) ? existing.emailVerified : existing.phoneVerified);
  if (verified) throw conflict(`An account with this ${isEmail(body.identifier) ? 'email' : 'mobile number'} already exists. Please log in.`, 'account_exists');
  const data = { name: body.name, passwordHash: await argon2.hash(body.password) };
  if (existing) await db.user.update({ where: { id: existing.id }, data });
  else await db.user.create({ data: { ...data, ...by(body.identifier) } });
  const { devCode } = await sendOtp(body.identifier, 'VERIFY');
  return { sentTo: mask(body.identifier), testCode: devCode };
});

route(account, {
  method: 'post', path: '/auth/resend', tag: auth, summary: 'Send the verification code again', auth: 'public', before: [otpLimiter], body: z.object({ identifier }), response: CodeSent,
}, async ({ body }) => {
  const user = await db.user.findUnique({ where: by(body.identifier) });
  const pending = user && !(isEmail(body.identifier) ? user.emailVerified : user.phoneVerified);
  return { sentTo: mask(body.identifier), testCode: pending ? (await sendOtp(body.identifier, 'VERIFY')).devCode : null };
});

route(account, {
  method: 'post', path: '/auth/verify', tag: auth, summary: 'Confirm the code and log in', auth: 'public', before: [otpLimiter], body: z.object({ identifier, code: otpCode }), response: Login,
}, async ({ body, req, res }) => {
  await verifyOtp(body.identifier, 'VERIFY', body.code);
  const user = await db.user.update({ where: by(body.identifier) as { email: string }, data: verifiedField(body.identifier) });
  if (user.blocked) throw new AppError(403, 'blocked', 'This account is blocked. Please contact the store.');
  return { ...sendSession('user', req, res, await issueSession('user', user.id)), user };
});

route(account, {
  method: 'post', path: '/auth/login', tag: auth, summary: 'Log in with email or mobile number', auth: 'public', before: [loginIpLimiter, loginLimiter],
  body: z.object({ identifier, password: z.string().min(1, 'Enter your password.').max(128) }), response: Login,
}, async ({ body, req, res }) => {
  const user = await db.user.findUnique({ where: by(body.identifier) });
  const good = await argon2.verify(user?.passwordHash ?? (await decoy), body.password);
  if (!user || !good || user.deletedAt) throw new AppError(401, 'wrong_login', 'The email, mobile number or password is not correct.');
  if (user.blocked) throw new AppError(403, 'blocked', 'This account is blocked. Please contact the store.');
  if (!(isEmail(body.identifier) ? user.emailVerified : user.phoneVerified)) throw new AppError(403, 'not_verified', 'Please confirm your account with the code we send you.');
  return { ...sendSession('user', req, res, await issueSession('user', user.id)), user };
});

route(account, {
  method: 'post', path: '/auth/refresh', tag: auth, summary: 'Get a new access token', auth: 'public', body: z.object({ refreshToken: z.string().optional() }).default({}), response: SessionBody,
}, async ({ req, res }) => {
  const token = readRefresh('user', req);
  if (!token) throw unauthorised();
  try {
    const s = await rotateSession('user', token);
    const user = await db.user.findUnique({ where: { id: s.subjectId } });
    if (!user || user.blocked || user.deletedAt) throw unauthorised();
    return sendSession('user', req, res, s);
  } catch (e) {
    clearSession('user', res);
    throw e;
  }
});

route(account, {
  method: 'post', path: '/auth/logout', tag: auth, summary: 'Log out on this device', auth: 'public',
  body: z.object({ refreshToken: z.string().optional(), pushToken: z.string().max(4096).optional() }).default({}), response: Ok,
}, async ({ req, res, body }) => {
  const token = readRefresh('user', req);
  if (token) await revokeSession(token);
  if (body.pushToken) await db.pushToken.deleteMany({ where: { token: body.pushToken } });
  clearSession('user', res);
  return ok;
});

route(account, {
  method: 'post', path: '/auth/forgot', tag: auth, summary: 'Send a password reset code', auth: 'public', before: [otpLimiter], body: z.object({ identifier }), response: CodeSent,
}, async ({ body }) => {
  const user = await db.user.findUnique({ where: by(body.identifier) });
  // The answer is the same whether or not the account exists.
  return { sentTo: mask(body.identifier), testCode: user && !user.deletedAt ? (await sendOtp(body.identifier, 'RESET')).devCode : null };
});

route(account, {
  method: 'post', path: '/auth/reset', tag: auth, summary: 'Set a new password with the code', auth: 'public', before: [otpLimiter], body: z.object({ identifier, code: otpCode, password: newPassword }), response: Login,
}, async ({ body, req, res }) => {
  await verifyOtp(body.identifier, 'RESET', body.code);
  const user = await db.user.update({ where: by(body.identifier) as { email: string }, data: { passwordHash: await argon2.hash(body.password), ...verifiedField(body.identifier) } });
  await revokeAll('user', user.id);
  if (user.blocked) throw new AppError(403, 'blocked', 'This account is blocked. Please contact the store.');
  return { ...sendSession('user', req, res, await issueSession('user', user.id)), user };
});

route(account, { method: 'get', path: '/me', tag: auth, summary: 'My profile', auth: 'user', response: Profile }, async ({ user }) => user);

route(account, { method: 'patch', path: '/me', tag: auth, summary: 'Change my name', auth: 'user', body: z.object({ name: text(80, 'Enter your name.') }), response: Profile },
  ({ user, body }) => db.user.update({ where: { id: user.id }, data: body }));

route(account, {
  method: 'post', path: '/me/contact', tag: auth, summary: 'Send a code to a new email or mobile number', auth: 'user', before: [otpLimiter], body: z.object({ identifier }), response: CodeSent,
}, async ({ user, body }) => {
  const taken = await db.user.findUnique({ where: by(body.identifier) });
  if (taken && taken.id !== user.id && (isEmail(body.identifier) ? taken.emailVerified : taken.phoneVerified)) throw conflict('Another account already uses this.', 'account_exists');
  return { sentTo: mask(body.identifier), testCode: (await sendOtp(body.identifier, 'VERIFY')).devCode };
});
route(account, {
  method: 'post', path: '/me/contact/verify', tag: auth, summary: 'Confirm the new email or mobile number', auth: 'user', before: [otpLimiter], body: z.object({ identifier, code: otpCode }), response: Profile,
}, async ({ user, body }) => {
  await verifyOtp(body.identifier, 'VERIFY', body.code);
  return db.$transaction(async (tx) => {
    // An unverified sign-up must not be able to hold on to someone else's address.
    await tx.user.deleteMany({ where: { ...by(body.identifier), id: { not: user.id }, emailVerified: false, phoneVerified: false, orders: { none: {} } } });
    return tx.user.update({ where: { id: user.id }, data: { ...by(body.identifier), ...verifiedField(body.identifier) } });
  }).catch((e: unknown) => { throw isUniqueViolation(e) ? conflict('Another account already uses this.', 'account_exists') : e; });
});

route(account, {
  method: 'post', path: '/me/password', tag: auth, summary: 'Change my password', auth: 'user', before: [loginLimiter], body: z.object({ current: z.string().min(1, 'Enter your current password.'), password: newPassword }), response: SessionBody,
}, async ({ user, body, req, res }) => {
  if (!(await argon2.verify(user.passwordHash, body.current))) throw badRequest('Your current password is not correct.', 'wrong_password', { current: 'This is not your current password.' });
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await argon2.hash(body.password) } });
  await revokeAll('user', user.id);
  return sendSession('user', req, res, await issueSession('user', user.id));
});

route(account, {
  method: 'post', path: '/me/delete', tag: auth, summary: 'Delete my account', auth: 'user', before: [loginLimiter], body: z.object({ password: z.string().min(1, 'Enter your password.') }), response: Ok,
}, async ({ user, body, res }) => {
  if (!(await argon2.verify(user.passwordHash, body.password))) throw badRequest('That password is not correct.', 'wrong_password', { password: 'This password is not correct.' });
  const open = await db.order.count({ where: { userId: user.id, checkoutState: 'COMPLETE', status: { in: ['PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'RETURN_REQUESTED'] } } });
  if (open) throw conflict('You have an order in progress. You can delete your account once it is delivered or cancelled.', 'open_orders');
  for (const o of await db.order.findMany({ where: { userId: user.id, checkoutState: 'PENDING' } })) await releaseReservation(o.id);
  // Personal details go; order records stay because invoices must be kept by law.
  await db.$transaction([
    ...[db.address, db.wishlistItem, db.notification, db.pushToken, db.refreshToken, db.cart].map((m) => (m as typeof db.address).deleteMany({ where: { userId: user.id } })),
    db.stockAlert.deleteMany({ where: { contact: { in: [user.email, user.phone].filter((x) => x !== null) } } }),
    db.newsletterSubscriber.deleteMany({ where: { email: user.email ?? '' } }),
    db.user.update({ where: { id: user.id }, data: { name: 'Deleted customer', email: null, phone: null, passwordHash: '!', emailVerified: false, phoneVerified: false, deletedAt: new Date() } }),
  ]);
  clearSession('user', res);
  return ok;
});

// Addresses
const addressList = (userId: string) => db.address.findMany({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
async function saveAddress(userId: string, data: z.output<typeof AddressInput>, id?: string) {
  await db.$transaction(async (tx) => {
    const others = await tx.address.count({ where: { userId, ...(id && { id: { not: id } }) } });
    if (!id && others >= 20) throw badRequest('You can save up to 20 addresses.');
    const isDefault = data.isDefault || others === 0;
    if (isDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    if (!id) return void (await tx.address.create({ data: { ...data, isDefault, userId } }));
    const done = await tx.address.updateMany({ where: { id, userId }, data: { ...data, isDefault } });
    if (!done.count) throw notFound('This address');
  });
  return addressList(userId);
}
route(account, { method: 'get', path: '/me/addresses', tag: 'Addresses', summary: 'My addresses', auth: 'user', response: z.array(Address) }, ({ user }) => addressList(user.id));
route(account, { method: 'post', path: '/me/addresses', tag: 'Addresses', summary: 'Add an address', auth: 'user', body: AddressInput, response: z.array(Address) }, ({ user, body }) => saveAddress(user.id, body));
route(account, { method: 'put', path: '/me/addresses/:id', tag: 'Addresses', summary: 'Change an address', auth: 'user', params: IdParams, body: AddressInput, response: z.array(Address) }, ({ user, body, params }) => saveAddress(user.id, body, params.id));
route(account, { method: 'delete', path: '/me/addresses/:id', tag: 'Addresses', summary: 'Remove an address', auth: 'user', params: IdParams, response: z.array(Address) }, async ({ user, params }) => {
  const done = await db.address.deleteMany({ where: { id: params.id, userId: user.id } });
  if (!done.count) throw notFound('This address');
  const rest = await addressList(user.id);
  if (rest[0] && !rest[0].isDefault) await db.address.update({ where: { id: rest[0].id }, data: { isDefault: true } });
  return addressList(user.id);
});

// Wishlist
const wishlist = async (userId: string) => {
  const rows = await db.wishlistItem.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
  const found = await cards({ where: { id: { in: rows.map((r) => r.productId) }, status: 'PUBLISHED' } });
  return rows.flatMap((r) => found.filter((f) => f.id === r.productId));
};
const ProductParams = z.object({ productId: Id });
route(account, { method: 'get', path: '/me/wishlist', tag: 'Wishlist', summary: 'My wishlist', auth: 'user', response: z.array(ProductCard) }, ({ user }) => wishlist(user.id));
route(account, { method: 'put', path: '/me/wishlist/:productId', tag: 'Wishlist', summary: 'Add to wishlist', auth: 'user', params: ProductParams, response: z.array(ProductCard) }, async ({ user, params }) => {
  if (!(await db.product.count({ where: { id: params.productId, status: 'PUBLISHED' } }))) throw notFound('This saree');
  await db.wishlistItem.createMany({ data: [{ userId: user.id, productId: params.productId }], skipDuplicates: true });
  return wishlist(user.id);
});
route(account, { method: 'delete', path: '/me/wishlist/:productId', tag: 'Wishlist', summary: 'Remove from wishlist', auth: 'user', params: ProductParams, response: z.array(ProductCard) }, async ({ user, params }) => {
  await db.wishlistItem.deleteMany({ where: { userId: user.id, productId: params.productId } });
  return wishlist(user.id);
});

// Notifications
const Note = z.object({ id: Id, title: z.string(), body: z.string(), orderId: Id.nullable(), readAt: When.nullable(), createdAt: When }).openapi('Notification');
route(account, { method: 'get', path: '/me/notifications', tag: 'Notifications', summary: 'My notifications', auth: 'user', query: PageQuery, response: paged(Note).extend({ unread: z.number() }).openapi('NotificationPage') }, async ({ user, query }) => {
  const where = { userId: user.id };
  const [items, total, unread] = await Promise.all([db.notification.findMany({ where, orderBy: { createdAt: 'desc' }, ...slice(query) }), db.notification.count({ where }), db.notification.count({ where: { ...where, readAt: null } })]);
  return { items, total, unread, page: query.page, pageSize: query.pageSize };
});
route(account, { method: 'post', path: '/me/notifications/read', tag: 'Notifications', summary: 'Mark all as read', auth: 'user', response: Ok }, async ({ user }) => {
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  return ok;
});
route(account, { method: 'post', path: '/me/push-token', tag: 'Notifications', summary: 'Register this phone for push messages', auth: 'user', body: z.object({ token: z.string().min(10).max(4096), platform: z.enum(['android', 'ios']) }), response: Ok }, async ({ user, body }) => {
  await db.pushToken.upsert({ where: { token: body.token }, create: { ...body, userId: user.id }, update: { userId: user.id } });
  return ok;
});
