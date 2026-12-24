import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { db } from '../src/db.js';
import { loadEnv } from '../src/env.js';
import { admin, app, as, checkout, customer, product } from './helpers.js';

const api = as();
const cookieOf = (r: request.Response) => (r.headers['set-cookie'] as unknown as string[] | undefined)?.[0]?.split(';')[0] ?? '';
const register = async (identifier = 'asha@example.com') =>
  (await api('post', '/auth/register', { name: 'Asha', identifier, password: 'Password1' })).testCode as string;

describe('customer accounts', () => {
  it('registers with email, verifies the code and logs in', async () => {
    const code = await register();
    await api('post', '/auth/login', { identifier: 'asha@example.com', password: 'Password1' }, 403);
    await api('post', '/auth/verify', { identifier: 'asha@example.com', code: code === '000000' ? '111111' : '000000' }, 400);
    const s = await api('post', '/auth/verify', { identifier: 'ASHA@example.com', code });
    expect((await as(s.accessToken)('get', '/me')).email).toBe('asha@example.com');
    expect(JSON.stringify(s)).not.toContain('passwordHash');
    await api('post', '/auth/verify', { identifier: 'asha@example.com', code }, 400);
  });
  it('accepts a mobile number written in any common way', async () => {
    const code = await register('098765 43210');
    await api('post', '/auth/verify', { identifier: '+91 98765-43210', code });
    await api('post', '/auth/login', { identifier: '9876543210', password: 'Password1' });
    expect(await db.user.count({ where: { phone: '+919876543210' } })).toBe(1);
  });
  it('stores argon2 hashes and gives the same answer for wrong and unknown logins', async () => {
    const c = await customer();
    expect(c.user.passwordHash).toMatch(/^\$argon2id\$/);
    const a = await api('post', '/auth/login', { identifier: c.user.email, password: 'nope' }, 401);
    const b = await api('post', '/auth/login', { identifier: 'nobody@example.com', password: 'nope' }, 401);
    expect(a).toEqual(b);
  });
  it('locks a code after five wrong guesses, even in parallel', async () => {
    const code = await register();
    const wrong = code === '123456' ? '654321' : '123456';
    await Promise.all(Array.from({ length: 8 }, () => api('post', '/auth/verify', { identifier: 'asha@example.com', code: wrong }, 400)));
    await api('post', '/auth/verify', { identifier: 'asha@example.com', code }, 400);
  });
  it('resets a password and ends other sessions', async () => {
    const c = await customer();
    const login = await request(app).post('/api/v1/auth/login').set('X-Client', 'web').send({ identifier: c.user.email, password: 'Password1' });
    const { testCode } = await api('post', '/auth/forgot', { identifier: c.user.email });
    await api('post', '/auth/reset', { identifier: c.user.email, code: testCode, password: 'NewPass99' });
    expect((await request(app).post('/api/v1/auth/refresh').set('X-Client', 'web').set('Cookie', cookieOf(login)).send({})).status).toBe(401);
    await api('post', '/auth/login', { identifier: c.user.email, password: 'Password1' }, 401);
    await api('post', '/auth/login', { identifier: c.user.email, password: 'NewPass99' });
    expect((await api('post', '/auth/forgot', { identifier: 'nobody@example.com' })).testCode).toBeNull();
  });
  it('rotates refresh tokens and ends the family when an old one is replayed', async () => {
    const c = await customer();
    const web = (cookie: string) => request(app).post('/api/v1/auth/refresh').set('X-Client', 'web').set('Cookie', cookie).send({});
    const login = await request(app).post('/api/v1/auth/login').set('X-Client', 'web').send({ identifier: c.user.email, password: 'Password1' });
    expect(login.body.refreshToken).toBeNull();
    expect((login.headers['set-cookie'] as unknown as string[])[0]).toMatch(/HttpOnly/);
    const first = cookieOf(login);
    const next = await web(first);
    expect(next.status).toBe(200);
    expect(cookieOf(next)).not.toBe(first);
    // Move past the short grace period meant for two tabs refreshing together.
    await db.refreshToken.updateMany({ where: { revokedAt: { not: null } }, data: { revokedAt: new Date(Date.now() - 60_000) } });
    expect((await web(first)).status).toBe(401);
    expect((await web(cookieOf(next))).status).toBe(401);
  });
  it('refuses a refresh without the custom header, which other sites cannot send', async () => {
    const c = await customer();
    const login = await request(app).post('/api/v1/auth/login').set('X-Client', 'web').send({ identifier: c.user.email, password: 'Password1' });
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookieOf(login)).send({})).status).toBe(401);
  });
  it('gives the mobile app its refresh token in the body instead of a cookie', async () => {
    const c = await customer();
    const r = await request(app).post('/api/v1/auth/login').set('X-Client', 'native').send({ identifier: c.user.email, password: 'Password1' });
    expect(r.headers['set-cookie']).toBeUndefined();
    const again = await request(app).post('/api/v1/auth/refresh').set('X-Client', 'native').send({ refreshToken: r.body.refreshToken });
    expect(again.body.refreshToken).toBeTruthy();
  });
  it('deletes an account, removing personal details but keeping orders', async () => {
    const [c, a] = [await customer(), await admin()];
    const { variant } = await product();
    const o = await checkout(c, variant.id);
    await c.call('post', '/me/delete', { password: 'Password1' }, 409);
    await a.call('post', `/admin/orders/${o.id}/cancel`, { reason: 'test' });
    await c.call('post', '/me/delete', { password: 'wrong' }, 400);
    await c.call('post', '/me/delete', { password: 'Password1' });
    await c.call('get', '/me', undefined, 401);
    expect(await db.user.findUnique({ where: { id: c.user.id } })).toMatchObject({ name: 'Deleted customer', email: null, phone: null });
    expect(await db.order.count()).toBe(1);
    expect(await db.address.count()).toBe(0);
  });
});

describe('who may do what', () => {
  it('keeps customer and admin tokens apart', async () => {
    const [c, a] = [await customer(), await admin()];
    await c.call('get', '/admin/orders', undefined, 401);
    await a.call('get', '/me', undefined, 401);
    await api('get', '/admin/dashboard', undefined, 401);
  });
  it('keeps staff out of settings, team, coupons and content', async () => {
    const s = await admin('STAFF');
    await s.call('get', '/admin/orders');
    await s.call('get', '/admin/products');
    for (const path of ['/admin/settings', '/admin/team', '/admin/coupons', '/admin/audit', '/admin/content?type=HERO']) await s.call('get', path, undefined, 403);
  });
  it('hides one customer from another', async () => {
    const [a, b] = [await customer(), await customer()];
    const { variant } = await product();
    const o = await checkout(a, variant.id);
    await b.call('get', `/orders/${o.id}`, undefined, 404);
    await b.call('post', `/orders/${o.id}/cancel`, { reason: 'x' }, 404);
    await b.call('get', `/orders/${o.id}/invoice`, undefined, 404);
    await b.call('put', `/me/addresses/${a.address.id}`, { name: 'X', phone: '9876543210', line1: 'x', city: 'x', state: 'Goa', pincode: '403001' }, 404);
    await b.call('delete', `/me/addresses/${a.address.id}`, undefined, 404);
  });
  it('blocks a customer at once', async () => {
    const [c, a] = [await customer(), await admin('STAFF')];
    await a.call('post', `/admin/customers/${c.user.id}/block`, { blocked: true });
    await c.call('get', '/me', undefined, 403);
    await api('post', '/auth/login', { identifier: c.user.email, password: 'Password1' }, 403);
  });
  it('limits repeated logins', async () => {
    process.env.TEST_RATE_LIMITS = 'on';
    try {
      const tries: number[] = [];
      for (let i = 0; i < 12; i++) tries.push((await request(app).post('/api/v1/auth/login').send({ identifier: 'target@example.com', password: 'x' })).status);
      expect(tries.slice(0, 10).every((s) => s === 401)).toBe(true);
      expect(tries.at(-1)).toBe(429);
    } finally {
      delete process.env.TEST_RATE_LIMITS;
    }
  });
  it('answers only the known web addresses and app origins', async () => {
    const from = (o: string) => request(app).get('/api/v1/site').set('Origin', o);
    expect((await from('capacitor://localhost')).headers['access-control-allow-origin']).toBe('capacitor://localhost');
    expect((await from('https://localhost')).headers['access-control-allow-origin']).toBe('https://localhost');
    expect((await from('https://evil.example')).headers['access-control-allow-origin']).toBeUndefined();
  });
  it('refuses to start in production with test services', () => {
    const live = { ...process.env, NODE_ENV: 'production', USER_JWT_SECRET: 'a'.repeat(40), ADMIN_JWT_SECRET: 'b'.repeat(40) } as NodeJS.ProcessEnv;
    expect(() => loadEnv(live)).toThrow(/PAYMENT_PROVIDER=mock/);
    expect(() => loadEnv(live)).toThrow(/SMS_PROVIDER=console/);
    expect(() => loadEnv({ ...live, SMS_PROVIDER: 'off' })).not.toThrow(/SMS/);
  });
});
