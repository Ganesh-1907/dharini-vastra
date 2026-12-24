import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { db } from '../src/db.js';
import { outbox } from '../src/providers/outbox.js';
import { admin, app, as, checkout, customer, deliver, historyMatches, pay, product, stockOf } from './helpers.js';

const pdf = (token: string, path: string) =>
  request(app).get(`/api/v1${path}`).set('Authorization', `Bearer ${token}`).buffer().parse((res, done) => {
    const parts: Buffer[] = [];
    res.on('data', (b: Buffer) => parts.push(b));
    res.on('end', () => done(null, Buffer.concat(parts)));
  });
/** Messages are sent after the reply, so give them a moment. */
const soon = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 40; i++) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
};
const steps = (o: { history: { status: string }[] }) => o.history.map((h) => h.status);

describe('order steps', () => {
  it('follows the path, needs tracking to ship, and tells the customer', async () => {
    const [c, a] = [await customer(), await admin('STAFF')];
    const { variant } = await product();
    const o = await checkout(c, variant.id);
    const move = (status: string, extra: object = {}, code = 200) => a.call('post', `/admin/orders/${o.id}/status`, { status, ...extra }, code);
    await move('SHIPPED', {}, 409);
    expect((await pdf(c.token, `/orders/${o.id}/invoice`)).status).toBe(409);
    await move('CONFIRMED');
    await move('CONFIRMED', {}, 409);
    await move('PACKED');
    await move('SHIPPED', {}, 400);
    await move('SHIPPED', { courierName: 'DTDC', trackingNumber: 'D1', trackingUrl: 'javascript:alert(1)' }, 422);
    await move('SHIPPED', { courierName: 'DTDC', trackingNumber: 'D1', trackingUrl: 'https://track.example/D1' });
    await c.call('post', `/orders/${o.id}/cancel`, { reason: 'late' }, 409);
    await move('OUT_FOR_DELIVERY');
    await move('DELIVERED');
    const view = await c.call('get', `/orders/${o.id}`);
    expect(steps(view)).toEqual(['PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED']);
    expect(view).toMatchObject({ courierName: 'DTDC', trackingNumber: 'D1', canCancel: false });
    expect(await soon(async () => (await c.call('get', '/me/notifications')).unread === 6)).toBe(true);
    const invoice = await pdf(c.token, `/orders/${o.id}/invoice`);
    expect((invoice.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    expect((await pdf(a.token, `/admin/orders/${o.id}/packing-slip`)).status).toBe(200);
  });
  it('restocks and refunds when a paid order is cancelled', async () => {
    const c = await customer();
    const { variant } = await product({ stock: 3 });
    const o = await checkout(c, variant.id, { method: 'ONLINE', quantity: 2 });
    await pay(c, o.id);
    const after = await c.call('post', `/orders/${o.id}/cancel`, { reason: 'Ordered by mistake' });
    expect(after).toMatchObject({ status: 'REFUNDED', paymentStatus: 'REFUNDED' });
    expect(steps(after)).toEqual(['PLACED', 'CANCELLED', 'REFUNDED']);
    expect(await stockOf(variant.id)).toBe(3);
    expect(await historyMatches(variant.id, 3)).toBe(true);
    await c.call('post', `/orders/${o.id}/cancel`, { reason: 'again' }, 409);
  });
  it('collects cash only after delivery', async () => {
    const [c, a] = [await customer(), await admin('STAFF')];
    const { variant } = await product();
    const o = await checkout(c, variant.id);
    const p = await db.payment.findFirstOrThrow({ where: { orderId: o.id } });
    await a.call('post', `/admin/payments/${p.id}/collected`, undefined, 409);
    await deliver(a, o.id);
    await a.call('post', `/admin/payments/${p.id}/collected`);
    expect((await a.call('get', '/admin/payments')).collectedPaise).toBe(o.totalPaise);
  });
});

describe('returns', () => {
  const delivered = async (method: 'ONLINE' | 'COD' = 'ONLINE') => {
    const [c, a] = [await customer(), await admin('STAFF')];
    const { variants } = await product({ variants: [{ colour: 'Red', stock: 5 }, { colour: 'Blue', stock: 1 }] });
    const o = await checkout(c, variants[0]!.id, { method, quantity: 2 });
    if (method === 'ONLINE') await pay(c, o.id);
    await deliver(a, o.id);
    return { c, a, variants, o, itemId: o.items[0].id as string };
  };
  it('returns one of two pieces: approve, receive, restock, refund', async () => {
    const { c, a, o, itemId, variants } = await delivered();
    const asked = await c.call('post', `/orders/${o.id}/return`, { type: 'RETURN', reason: 'Colour is different', items: [{ orderItemId: itemId, quantity: 1 }] });
    expect(asked.status).toBe('RETURN_REQUESTED');
    const [req] = (await a.call('get', '/admin/returns')).items;
    expect(req.suggestedRefundPaise).toBe(5000_00);
    await a.call('post', `/admin/returns/${req.id}/refund`, { amountPaise: 100 }, 409);
    await a.call('post', `/admin/returns/${req.id}/decide`, { approve: true });
    await a.call('post', `/admin/returns/${req.id}/receive`, { restockItemIds: [req.items[0].id] });
    expect(await stockOf(variants[0]!.id)).toBe(4);
    await a.call('post', `/admin/returns/${req.id}/refund`, { amountPaise: req.suggestedRefundPaise });
    expect(await c.call('get', `/orders/${o.id}`)).toMatchObject({ status: 'REFUNDED', paymentStatus: 'PARTIALLY_REFUNDED' });
  });
  it('exchanges for another colour with a replacement order at no cost', async () => {
    const { c, a, o, itemId, variants } = await delivered();
    const ask = (exchangeVariantId: string | null, quantity: number, status = 200) =>
      c.call('post', `/orders/${o.id}/return`, { type: 'EXCHANGE', reason: 'Prefer blue', items: [{ orderItemId: itemId, quantity, exchangeVariantId }] }, status);
    await ask(null, 1, 400);
    await ask(variants[1]!.id, 2, 409);
    await ask(variants[1]!.id, 1);
    const [req] = (await a.call('get', '/admin/returns')).items;
    await a.call('post', `/admin/returns/${req.id}/decide`, { approve: true });
    await a.call('post', `/admin/returns/${req.id}/receive`, { restockItemIds: [] });
    const { orderId } = await a.call('post', `/admin/returns/${req.id}/replace`);
    expect(await c.call('get', `/orders/${orderId}`)).toMatchObject({ totalPaise: 0, status: 'CONFIRMED', exchangeOfId: o.id });
    expect(await stockOf(variants[1]!.id)).toBe(0);
    await a.call('post', `/admin/returns/${req.id}/replace`, undefined, 409);
  });
  it('refuses returns that are too many, late, or before delivery', async () => {
    const { c, o, itemId } = await delivered();
    const ask = (quantity: number, status: number) => c.call('post', `/orders/${o.id}/return`, { type: 'RETURN', reason: 'x', items: [{ orderItemId: itemId, quantity }] }, status);
    await ask(3, 400);
    await db.order.update({ where: { id: o.id }, data: { deliveredAt: new Date(Date.now() - 8 * 86_400_000) } });
    await ask(1, 409);
    const fresh = await checkout(c, (await product()).variant.id);
    await c.call('post', `/orders/${fresh.id}/return`, { type: 'RETURN', reason: 'x', items: [{ orderItemId: fresh.items[0].id, quantity: 1 }] }, 409);
  });
  it('needs a reason to reject, and collected cash plus a reference to refund cash', async () => {
    const { c, a, o, itemId } = await delivered('COD');
    const body = { type: 'RETURN', reason: 'x', items: [{ orderItemId: itemId, quantity: 2 }] };
    await c.call('post', `/orders/${o.id}/return`, body, 400);
    await c.call('post', `/orders/${o.id}/return`, { ...body, refundTo: 'asha@upi' });
    const open = async () => (await a.call('get', '/admin/returns?status=REQUESTED')).items[0].id as string;
    const first = await open();
    await a.call('post', `/admin/returns/${first}/decide`, { approve: false }, 400);
    await a.call('post', `/admin/returns/${first}/decide`, { approve: false, note: 'Tags removed' });
    expect((await c.call('get', `/orders/${o.id}`)).status).toBe('DELIVERED');
    await c.call('post', `/orders/${o.id}/return`, { ...body, refundTo: 'asha@upi' });
    const second = await open();
    await a.call('post', `/admin/returns/${second}/decide`, { approve: true });
    await a.call('post', `/admin/returns/${second}/receive`, { restockItemIds: [] });
    const refund = (reference: string, status = 200) => a.call('post', `/admin/returns/${second}/refund`, { amountPaise: 1000_00, reference }, status);
    await refund('UPI1', 409);
    const p = await db.payment.findFirstOrThrow({ where: { orderId: o.id } });
    await a.call('post', `/admin/payments/${p.id}/collected`);
    await refund('', 400);
    await refund('UPI123');
  });
});

describe('reviews, tracking and alerts', () => {
  it('accepts reviews only from buyers who received the item, after approval', async () => {
    const [c, a] = [await customer(), await admin('STAFF')];
    const { variant, product: p } = await product();
    const o = await checkout(c, variant.id);
    const review = (who: typeof c, status: number) => who.call('post', '/reviews', { orderItemId: o.items[0].id, rating: 5, body: 'Lovely' }, status);
    await review(c, 400);
    await deliver(a, o.id);
    await review(await customer(), 400);
    await review(c, 200);
    await review(c, 409);
    expect((await as()('get', `/products/${p.slug}`)).reviewCount).toBe(0);
    const [r] = (await a.call('get', '/admin/reviews?status=PENDING')).items;
    await a.call('post', `/admin/reviews/${r.id}`, { status: 'APPROVED' });
    expect(await as()('get', `/products/${p.slug}`)).toMatchObject({ reviewCount: 1, rating: 5 });
  });
  it('tracks as a guest with number, mobile and code, without leaking details', async () => {
    const c = await customer({ phone: '+919811111111' });
    const o = await checkout(c, (await product()).variant.id);
    const guest = as();
    expect((await guest('post', '/track/request', { number: o.number, phone: '9822222222' })).testCode).toBeNull();
    const { testCode } = await guest('post', '/track/request', { number: o.number, phone: '9811111111' });
    await guest('post', '/track/verify', { number: o.number, phone: '9811111111', code: testCode === '000000' ? '111111' : '000000' }, 400);
    const t = await guest('post', '/track/verify', { number: o.number, phone: '9811111111', code: testCode });
    expect(t.order).toMatchObject({ number: o.number, status: 'PLACED', city: 'Bengaluru' });
    expect(JSON.stringify(t.order)).not.toMatch(/9811111111|1 Road/);
    await guest('post', '/track/refresh', { token: t.token });
    await as(t.token)('get', '/orders', undefined, 401);
  });
  it('messages people waiting when stock returns', async () => {
    const a = await admin('STAFF');
    const { variant } = await product({ stock: 0 });
    await as()('post', '/stock-alerts', { variantId: variant.id, contact: 'wait@example.com' });
    expect((await a.call('get', '/admin/inventory')).items[0]).toMatchObject({ state: 'out', waiting: 1 });
    await a.call('post', `/admin/inventory/${variant.id}/adjust`, { delta: 2, reason: 'New stock' });
    expect(outbox.all().filter((m) => m.to === 'wait@example.com')).toHaveLength(1);
    await as()('post', '/stock-alerts', { variantId: variant.id, contact: 'wait@example.com' }, 400);
  });
});
