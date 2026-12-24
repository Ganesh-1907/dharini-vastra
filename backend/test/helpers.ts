import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db, type AdminRole } from '../src/db.js';
import { issueSession } from '../src/lib/tokens.js';

export const app = createApp();
const cheap = { memoryCost: 1024, timeCost: 2 };
let n = 0;
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Calls the API as someone. Checks the status so a surprise is reported with the server's own message. */
export const as = (token?: string) => async (method: Method, path: string, body?: object, status = 200) => {
  const r = request(app)[method](`/api/v1${path}`).set('X-Client', 'web');
  if (token) r.set('Authorization', `Bearer ${token}`);
  const res = await (body ? r.send(body) : r);
  if (res.status !== status) throw new Error(`${method} ${path}: expected ${status}, got ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};

export async function customer(over: { phone?: string } = {}) {
  n++;
  const phone = over.phone ?? `+9198${String(10_000_000 + n)}`;
  const user = await db.user.create({
    data: { name: `Buyer ${n}`, email: `buyer${n}@example.com`, phone, emailVerified: true, phoneVerified: true, passwordHash: await argon2.hash('Password1', cheap) },
  });
  const address = await db.address.create({
    data: { userId: user.id, name: user.name, phone, line1: '1 Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', isDefault: true },
  });
  const { accessToken } = await issueSession('user', user.id);
  return { user, address, token: accessToken, call: as(accessToken) };
}

export async function admin(role: AdminRole = 'OWNER') {
  n++;
  const a = await db.admin.create({ data: { name: `${role} ${n}`, email: `admin${n}@example.com`, role, passwordHash: await argon2.hash('Password1', cheap) } });
  const { accessToken } = await issueSession('admin', a.id);
  return { admin: a, token: accessToken, call: as(accessToken) };
}

export async function groups() {
  return {
    category: await db.category.upsert({ where: { slug: 'sarees' }, create: { slug: 'sarees', name: 'sarees' }, update: {} }),
    fabric: await db.fabric.upsert({ where: { slug: 'cotton' }, create: { slug: 'cotton', name: 'cotton' }, update: {} }),
  };
}

interface ProductOptions {
  stock?: number;
  pricePaise?: number;
  variants?: { colour: string; stock: number; family?: string }[];
  status?: 'PUBLISHED' | 'DRAFT';
}
export async function product(o: ProductOptions = {}) {
  n++;
  const { category, fabric } = await groups();
  const pricePaise = o.pricePaise ?? 5000_00;
  const p = await db.product.create({
    data: {
      name: `Saree ${n}`, slug: `saree-${n}`, categoryId: category.id, fabricId: fabric.id, pricePaise, mrpPaise: pricePaise + 500_00,
      status: o.status ?? 'PUBLISHED', publishedAt: new Date(), images: { create: { url: '/images/x-{w}.webp' } },
      variants: {
        create: (o.variants ?? [{ colour: 'Red', stock: o.stock ?? 5 }]).map((v, i) => ({
          sku: `SKU-${n}-${i}`, colour: v.colour, colourFamily: v.family ?? 'Red', colourHex: '#aa0000', stock: v.stock, sortOrder: i,
        })),
      },
    },
    include: { variants: { orderBy: { sortOrder: 'asc' } } },
  });
  return { product: p, variant: p.variants[0]!, variants: p.variants };
}

export type Buyer = Awaited<ReturnType<typeof customer>>;
export type Staff = Awaited<ReturnType<typeof admin>>;

export async function place(b: Buyer, method: 'ONLINE' | 'COD' = 'COD', status = 200, key: string = randomUUID()) {
  const q = await b.call('post', '/checkout/quote', { pincode: '560001', paymentMethod: method });
  return b.call('post', '/orders', { addressId: b.address.id, paymentMethod: method, idempotencyKey: key, expectedTotalPaise: q.totalPaise }, status);
}
export async function checkout(b: Buyer, variantId: string, o: { quantity?: number; method?: 'ONLINE' | 'COD'; status?: number; key?: string } = {}) {
  await b.call('post', '/cart/items', { variantId, quantity: o.quantity ?? 1 });
  return place(b, o.method ?? 'COD', o.status, o.key);
}
export async function pay(b: Buyer, orderId: string) {
  const s = await b.call('post', `/orders/${orderId}/payment`);
  const r = await b.call('post', '/payments/test-pay', { providerOrderId: s.providerOrderId, succeed: true });
  await b.call('post', '/payments/verify', { providerOrderId: s.providerOrderId, ...r });
  return b.call('get', `/orders/${orderId}`);
}
export async function deliver(a: Staff, orderId: string) {
  for (const status of ['CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
    await a.call('post', `/admin/orders/${orderId}/status`, { status, ...(status === 'SHIPPED' && { courierName: 'Test Courier', trackingNumber: 'T123' }) });
  }
}

export const stockOf = async (id: string) => (await db.variant.findUniqueOrThrow({ where: { id } })).stock;
/** Stock must always equal the opening count plus everything in its history. */
export async function historyMatches(id: string, opening: number) {
  const { _sum } = await db.stockMovement.aggregate({ where: { variantId: id }, _sum: { delta: true } });
  return opening + (_sum.delta ?? 0) === (await stockOf(id));
}
