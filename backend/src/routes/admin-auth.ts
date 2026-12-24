import argon2 from 'argon2';
import { Router } from 'express';
import { AdminRole, db, isUniqueViolation } from '../db.js';
import { env } from '../env.js';
import { AppError, badRequest, conflict, notFound, unauthorised } from '../lib/errors.js';
import { loginIpLimiter, loginLimiter, otpLimiter } from '../lib/limits.js';
import { log } from '../lib/log.js';
import { route, z } from '../lib/route.js';
import { issueSession, revokeAll, revokeSession, rotateSession } from '../lib/tokens.js';
import { email, Id, IdParams, newPassword, Ok, ok, otpCode, text, When } from '../schemas/common.js';
import { adminByEmail, adminById, changeAdmin, passwordHashOf, setPassword, team } from '../services/admins.js';
import { audit } from '../services/audit.js';
import { sendOtp, verifyOtp } from '../services/otp.js';
import { clearSession, CodeSent, mask, readRefresh, sendSession, SessionBody } from './account.js';

export const adminAuth = Router();
const tag = 'Admin login';
const AdminView = z.object({ id: Id, name: z.string(), email: z.string(), role: z.enum(AdminRole), active: z.boolean(), createdAt: When }).openapi('Admin');
const LoginResult = SessionBody.extend({ admin: AdminView }).openapi('AdminLoginResult');
const decoy = argon2.hash('not-a-real-password');

route(adminAuth, { method: 'post', path: '/admin/auth/login', tag, summary: 'Admin login', auth: 'public', before: [loginIpLimiter, loginLimiter], body: z.object({ email, password: z.string().min(1, 'Enter your password.').max(128) }), response: LoginResult }, async ({ body, req, res }) => {
  const admin = await adminByEmail(body.email);
  const good = await argon2.verify(admin ? passwordHashOf(admin) : await decoy, body.password);
  if (!admin || !good) throw new AppError(401, 'wrong_login', 'The email or password is not correct.');
  await audit(admin, req, 'Logged in', 'Admin', admin.id);
  return { ...sendSession('admin', req, res, await issueSession('admin', admin.id)), admin };
});
route(adminAuth, { method: 'post', path: '/admin/auth/refresh', tag, summary: 'New access token', auth: 'public', response: SessionBody }, async ({ req, res }) => {
  const token = readRefresh('admin', req);
  if (!token) throw unauthorised();
  try {
    const s = await rotateSession('admin', token);
    if (!(await adminById(s.subjectId))) throw unauthorised();
    return sendSession('admin', req, res, s);
  } catch (e) {
    clearSession('admin', res);
    throw e;
  }
});
route(adminAuth, { method: 'post', path: '/admin/auth/logout', tag, summary: 'Log out', auth: 'public', response: Ok }, async ({ req, res }) => {
  const token = readRefresh('admin', req);
  if (token) await revokeSession(token);
  clearSession('admin', res);
  return ok;
});
// Forgotten password. Works for team members and for customers with an admin role.
route(adminAuth, { method: 'post', path: '/admin/auth/forgot', tag, summary: 'Email a password reset code', auth: 'public', before: [otpLimiter], body: z.object({ email }), response: CodeSent }, async ({ body }) => {
  const admin = await adminByEmail(body.email);
  const sending = admin ? sendOtp(body.email, 'RESET') : null;
  // The answer, and the time it takes, must not show which emails have access. So a real email is not waited for.
  if (env.EMAIL_PROVIDER !== 'console') void sending?.catch((err: unknown) => log.error({ err }, 'admin reset code not sent'));
  return { sentTo: mask(body.email), testCode: env.EMAIL_PROVIDER === 'console' && sending ? (await sending).devCode : null };
});
route(adminAuth, { method: 'post', path: '/admin/auth/reset', tag, summary: 'Set a new password with the code', auth: 'public', before: [otpLimiter], body: z.object({ email, code: otpCode, password: newPassword }), response: LoginResult }, async ({ body, req, res }) => {
  await verifyOtp(body.email, 'RESET', body.code);
  const admin = await adminByEmail(body.email);
  if (!admin) throw badRequest('This code has expired. Ask for a new one.', 'otp_expired');
  await setPassword(admin, body.password);
  await audit(admin, req, 'Reset own password by email', 'Admin', admin.id);
  return { ...sendSession('admin', req, res, await issueSession('admin', admin.id)), admin };
});
route(adminAuth, { method: 'get', path: '/admin/me', tag, summary: 'My admin profile', auth: 'staff', response: AdminView }, async ({ admin }) => admin);
route(adminAuth, { method: 'post', path: '/admin/me/password', tag, summary: 'Change my password', auth: 'staff', before: [loginLimiter], body: z.object({ current: z.string().min(1, 'Enter your current password.'), password: newPassword }), response: SessionBody }, async ({ admin, body, req, res }) => {
  const me = await adminById(admin.id);
  if (!me || !(await argon2.verify(passwordHashOf(me), body.current))) throw badRequest('Your current password is not correct.', 'wrong_password', { current: 'This is not your current password.' });
  await setPassword(admin, body.password);
  await audit(admin, req, 'Changed own password', 'Admin', admin.id);
  return sendSession('admin', req, res, await issueSession('admin', admin.id));
});

// Team, owner only
route(adminAuth, { method: 'get', path: '/admin/team', tag: 'Team', summary: 'Admin users', auth: 'owner', response: z.array(AdminView) }, team);
route(adminAuth, { method: 'post', path: '/admin/team', tag: 'Team', summary: 'Add an admin user', auth: 'owner', body: z.object({ name: text(80, 'Enter a name.'), email, password: newPassword, role: z.enum(AdminRole) }), response: z.array(AdminView) }, async ({ admin, body, req }) => {
  const { password, ...rest } = body;
  try {
    const a = await db.admin.create({ data: { ...rest, passwordHash: await argon2.hash(password) } });
    await audit(admin, req, 'Added admin user', 'Admin', a.id, { email: a.email, role: a.role });
  } catch (e) {
    throw isUniqueViolation(e) ? conflict('Someone on the team already uses this email.') : e;
  }
  return team();
});
route(adminAuth, { method: 'patch', path: '/admin/team/:id', tag: 'Team', summary: 'Change an admin user', auth: 'owner', params: IdParams, body: z.object({ name: text(80).optional(), role: z.enum(AdminRole).optional(), active: z.boolean().optional(), password: newPassword.optional() }), response: z.array(AdminView) }, async ({ admin, params, body, req }) => {
  if (params.id === admin.id && (body.active === false || body.role === 'STAFF')) throw badRequest('You cannot remove your own owner access.');
  const { password, ...rest } = body;
  const changed = await changeAdmin(params.id, rest);
  if (!changed) throw notFound('This user');
  if (password) await setPassword(changed, password);
  if (body.active === false) await revokeAll('admin', params.id);
  await audit(admin, req, 'Changed admin user', 'Admin', params.id, { ...rest, ...(password && { password: 'changed' }) });
  return team();
});
