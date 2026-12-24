import { describe, expect, it } from 'vitest';
import { db } from '../src/db.js';
import { hmac } from '../src/lib/tokens.js';
import { outbox } from '../src/providers/outbox.js';
import { signatureChecks } from '../src/providers/payment.js';
import { admin, as, checkout, customer, product } from './helpers.js';

const api = as();
const login = (email: string | null, password: string, status = 200) => api('post', '/admin/auth/login', { email, password }, status);

describe('admin access from a role in the User table', () => {
  it('lets a customer in with their store password once the role is set, and out when it is taken back', async () => {
    const c = await customer();
    await login(c.user.email, 'Password1', 401);
    await db.user.update({ where: { id: c.user.id }, data: { role: 'SUPER_ADMIN' } });
    const s = await login(c.user.email, 'Password1');
    expect(s.admin.role).toBe('OWNER');
    const call = as(s.accessToken);
    expect((await call('get', '/admin/team')).map((a: { email: string }) => a.email)).toContain(c.user.email);
    await db.user.update({ where: { id: c.user.id }, data: { role: 'ADMIN' } });
    await call('get', '/admin/orders');
    await call('get', '/admin/settings', undefined, 403);
    await db.user.update({ where: { id: c.user.id }, data: { role: 'CUSTOMER' } });
    await call('get', '/admin/me', undefined, 401);
    await login(c.user.email, 'Password1', 401);
    await c.call('get', '/me');
  });
  it('keeps out blocked customers and emails that were never confirmed', async () => {
    const [a, b] = [await customer(), await customer()];
    await db.user.update({ where: { id: a.user.id }, data: { role: 'SUPER_ADMIN', blocked: true } });
    await db.user.update({ where: { id: b.user.id }, data: { role: 'SUPER_ADMIN', emailVerified: false } });
    await login(a.user.email, 'Password1', 401);
    await login(b.user.email, 'Password1', 401);
  });
  it('changes the customer role when the owner changes the team list', async () => {
    const [c, o] = [await customer(), await admin()];
    await db.user.update({ where: { id: c.user.id }, data: { role: 'ADMIN' } });
    const row = (await o.call('get', '/admin/team')).find((a: { email: string }) => a.email === c.user.email);
    expect(row.role).toBe('STAFF');
    await o.call('patch', `/admin/team/${row.id}`, { role: 'OWNER' });
    expect((await db.user.findUniqueOrThrow({ where: { id: c.user.id } })).role).toBe('SUPER_ADMIN');
    await o.call('patch', `/admin/team/${row.id}`, { active: false });
    await login(c.user.email, 'Password1', 401);
  });
});

describe('forgotten admin password', () => {
  it('sets a new password by emailed code and ends other sessions', async () => {
    const a = await admin();
    const { testCode } = await api('post', '/admin/auth/forgot', { email: a.admin.email });
    await api('post', '/admin/auth/reset', { email: a.admin.email, code: testCode === '000000' ? '111111' : '000000', password: 'NewPass99' }, 400);
    await api('post', '/admin/auth/reset', { email: a.admin.email, code: testCode, password: 'NewPass99' });
    expect(await db.refreshToken.count({ where: { adminId: a.admin.id, revokedAt: null } })).toBe(1);
    await login(a.admin.email, 'Password1', 401);
    await login(a.admin.email, 'NewPass99');
    await api('post', '/admin/auth/reset', { email: a.admin.email, code: testCode, password: 'Another99' }, 400);
  });
  it('changes the store password too for someone with an admin role', async () => {
    const c = await customer();
    await db.user.update({ where: { id: c.user.id }, data: { role: 'SUPER_ADMIN' } });
    const { testCode } = await api('post', '/admin/auth/forgot', { email: c.user.email });
    await api('post', '/admin/auth/reset', { email: c.user.email, code: testCode, password: 'NewPass99' });
    await login(c.user.email, 'NewPass99');
    await api('post', '/auth/login', { identifier: c.user.email, password: 'NewPass99' });
  });
  it('sends nothing to people without access, with the same answer', async () => {
    const c = await customer();
    for (const email of [c.user.email!, 'nobody@example.com']) {
      const r = await api('post', '/admin/auth/forgot', { email });
      expect(r).toEqual({ sentTo: expect.any(String), testCode: null });
    }
    expect(outbox.all()).toHaveLength(0);
  });
});

describe('emails', () => {
  it('sends the order confirmation with the bill and tells the store', async () => {
    const c = await customer();
    await db.user.update({ where: { id: c.user.id }, data: { name: 'Asha <b>Rao</b>' } });
    const { variant, product: p } = await product();
    const o = await checkout(c, variant.id, { quantity: 2 });
    await expect.poll(() => outbox.all().filter((m) => m.channel === 'email').length).toBe(2);
    const mail = outbox.all().find((m) => m.to === c.user.email)!;
    for (const part of [o.number, p.name, '₹10,000', 'Cash on delivery', '1 Road', '560001', `/account/orders/${o.id}`]) {
      expect(mail.html).toContain(part);
      expect(mail.text).toContain(part);
    }
    expect(mail.html).toContain('cid:logo@dharini-vastra');
    expect(mail.html).not.toContain('<b>Rao</b>');
    expect(outbox.all().filter((m) => m.to === 'store@example.com')[0]!.text).toContain('New order');
  });
});

it('accepts no payment message when no webhook secret is set', () => {
  const body = Buffer.from('{"event":"payment.captured","payload":{}}');
  expect(signatureChecks('key', 'secret').parseWebhook(body, hmac('secret', body), 'evt')).not.toBeNull();
  expect(signatureChecks('key', '').parseWebhook(body, hmac('', body), 'evt')).toBeNull();
});
