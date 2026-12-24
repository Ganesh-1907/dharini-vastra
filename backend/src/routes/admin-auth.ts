import argon2 from 'argon2';
import { Router } from 'express';
import { AdminRole, db, isUniqueViolation } from '../db.js';
import { AppError, badRequest, conflict, notFound, unauthorised } from '../lib/errors.js';
import { loginIpLimiter, loginLimiter } from '../lib/limits.js';
import { route, z } from '../lib/route.js';
import { issueSession, revokeAll, revokeSession, rotateSession } from '../lib/tokens.js';
import { email, Id, IdParams, newPassword, Ok, ok, text, When } from '../schemas/common.js';
import { audit } from '../services/audit.js';
import { clearSession, readRefresh, sendSession, SessionBody } from './account.js';

export const adminAuth = Router();
const tag = 'Admin login';
const AdminView = z.object({ id: Id, name: z.string(), email: z.string(), role: z.enum(AdminRole), active: z.boolean(), createdAt: When }).openapi('Admin');
const decoy = argon2.hash('not-a-real-password');

route(adminAuth, { method: 'post', path: '/admin/auth/login', tag, summary: 'Admin login', auth: 'public', before: [loginIpLimiter, loginLimiter], body: z.object({ email, password: z.string().min(1, 'Enter your password.').max(128) }), response: SessionBody.extend({ admin: AdminView }).openapi('AdminLoginResult') }, async ({ body, req, res }) => {
  const admin = await db.admin.findUnique({ where: { email: body.email } });
  const good = await argon2.verify(admin?.passwordHash ?? (await decoy), body.password);
  if (!admin?.active || !good) throw new AppError(401, 'wrong_login', 'The email or password is not correct.');
  await audit(admin, req, 'Logged in', 'Admin', admin.id);
  return { ...sendSession('admin', req, res, await issueSession('admin', admin.id)), admin };
});
route(adminAuth, { method: 'post', path: '/admin/auth/refresh', tag, summary: 'New access token', auth: 'public', response: SessionBody }, async ({ req, res }) => {
  const token = readRefresh('admin', req);
  if (!token) throw unauthorised();
  try {
    const s = await rotateSession('admin', token);
    if (!(await db.admin.findUnique({ where: { id: s.subjectId } }))?.active) throw unauthorised();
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
route(adminAuth, { method: 'get', path: '/admin/me', tag, summary: 'My admin profile', auth: 'staff', response: AdminView }, async ({ admin }) => admin);
route(adminAuth, { method: 'post', path: '/admin/me/password', tag, summary: 'Change my password', auth: 'staff', before: [loginLimiter], body: z.object({ current: z.string().min(1, 'Enter your current password.'), password: newPassword }), response: SessionBody }, async ({ admin, body, req, res }) => {
  if (!(await argon2.verify(admin.passwordHash, body.current))) throw badRequest('Your current password is not correct.', 'wrong_password', { current: 'This is not your current password.' });
  await db.admin.update({ where: { id: admin.id }, data: { passwordHash: await argon2.hash(body.password) } });
  await revokeAll('admin', admin.id);
  await audit(admin, req, 'Changed own password', 'Admin', admin.id);
  return sendSession('admin', req, res, await issueSession('admin', admin.id));
});

// Team, owner only
const listAdmins = () => db.admin.findMany({ orderBy: { createdAt: 'asc' } });
route(adminAuth, { method: 'get', path: '/admin/team', tag: 'Team', summary: 'Admin users', auth: 'owner', response: z.array(AdminView) }, listAdmins);
route(adminAuth, { method: 'post', path: '/admin/team', tag: 'Team', summary: 'Add an admin user', auth: 'owner', body: z.object({ name: text(80, 'Enter a name.'), email, password: newPassword, role: z.enum(AdminRole) }), response: z.array(AdminView) }, async ({ admin, body, req }) => {
  const { password, ...rest } = body;
  try {
    const a = await db.admin.create({ data: { ...rest, passwordHash: await argon2.hash(password) } });
    await audit(admin, req, 'Added admin user', 'Admin', a.id, { email: a.email, role: a.role });
  } catch (e) {
    throw isUniqueViolation(e) ? conflict('Someone on the team already uses this email.') : e;
  }
  return listAdmins();
});
route(adminAuth, { method: 'patch', path: '/admin/team/:id', tag: 'Team', summary: 'Change an admin user', auth: 'owner', params: IdParams, body: z.object({ name: text(80).optional(), role: z.enum(AdminRole).optional(), active: z.boolean().optional(), password: newPassword.optional() }), response: z.array(AdminView) }, async ({ admin, params, body, req }) => {
  if (params.id === admin.id && (body.active === false || body.role === 'STAFF')) throw badRequest('You cannot remove your own owner access.');
  const { password, ...rest } = body;
  const done = await db.admin.updateMany({ where: { id: params.id }, data: { ...rest, ...(password && { passwordHash: await argon2.hash(password) }) } });
  if (!done.count) throw notFound('This user');
  if (password || body.active === false) await revokeAll('admin', params.id);
  await audit(admin, req, 'Changed admin user', 'Admin', params.id, { ...rest, ...(password && { password: 'changed' }) });
  return listAdmins();
});
