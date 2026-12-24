import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { db } from '../src/db.js';
import { payments, simulateMockPayment } from '../src/providers/payment.js';
import { releaseExpired } from '../src/services/orders.js';
import { handleWebhook } from '../src/services/payments.js';
import { refundPayment } from '../src/services/refunds.js';
import { admin, app, as, type Buyer, checkout, customer, historyMatches, pay, place, product, stockOf } from './helpers.js';

const coupon = (o: object = {}) => db.coupon.create({ data: { code: 'SAVE10', type: 'PERCENT', value: 10, ...o } });
const afterHold = () => new Date(Date.now() + 16 * 60_000);
const many = (count: number) => Promise.all(Array.from({ length: count }, () => customer()));
/** Everyone presses "Place order" at the same moment. */
async function rush(buyers: Buyer[]) {
  const q = await buyers[0]!.call('post', '/checkout/quote', { pincode: '560001', paymentMethod: 'COD' });
  const all = await Promise.all(buyers.map((b) => request(app).post('/api/v1/orders').set('Authorization', `Bearer ${b.token}`)
    .send({ addressId: b.address.id, paymentMethod: 'COD', idempotencyKey: randomUUID(), expectedTotalPaise: q.totalPaise })));
  return all.map((r) => r.status);
}

describe('stock', () => {
  it('sells the last piece to exactly one of twelve buyers', async () => {
    const { variant } = await product({ stock: 1 });
    const buyers = await many(12);
    for (const b of buyers) await b.call('post', '/cart/items', { variantId: variant.id });
    const statuses = await rush(buyers);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(11);
    expect(await stockOf(variant.id)).toBe(0);
    expect(await historyMatches(variant.id, 1)).toBe(true);
  });
  it('does not deadlock when buyers hold the same items in opposite order, and numbers orders without gaps', async () => {
    const [a, b] = [await product({ stock: 20 }), await product({ stock: 20 })];
    const buyers = await many(10);
    for (const [i, c] of buyers.entries()) for (const v of i % 2 ? [a, b] : [b, a]) await c.call('post', '/cart/items', { variantId: v.variant.id });
    await Promise.all(buyers.map((c) => place(c)));
    expect([await stockOf(a.variant.id), await stockOf(b.variant.id)]).toEqual([10, 10]);
    const numbers = (await db.order.findMany({ orderBy: { number: 'asc' } })).map((o) => Number(o.number!.slice(-6)));
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
  it('holds stock for 15 minutes and then gives it back', async () => {
    const c = await customer();
    await coupon();
    const { variant } = await product({ stock: 2 });
    await c.call('post', '/cart/items', { variantId: variant.id, quantity: 2 });
    await c.call('put', '/cart/coupon', { code: 'save10' });
    expect(await place(c, 'ONLINE')).toMatchObject({ checkoutState: 'PENDING', number: null });
    expect(await stockOf(variant.id)).toBe(0);
    expect(await releaseExpired(new Date(Date.now() + 14 * 60_000))).toBe(0);
    expect(await releaseExpired(afterHold())).toBe(1);
    expect(await releaseExpired(afterHold())).toBe(0);
    expect(await stockOf(variant.id)).toBe(2);
    expect((await db.coupon.findFirstOrThrow()).usedCount).toBe(0);
    expect((await c.call('get', '/orders')).total).toBe(0);
  });
  it('refuses more than there is, and refuses hidden products', async () => {
    const c = await customer();
    const { variant } = await product({ stock: 2 });
    await c.call('post', '/cart/items', { variantId: variant.id, quantity: 3 }, 409);
    const hidden = await product({ status: 'DRAFT' });
    await c.call('post', '/cart/items', { variantId: hidden.variant.id }, 409);
  });
  it('returns the same order when the button is pressed twice', async () => {
    const c = await customer();
    const { variant } = await product({ stock: 5 });
    const key = randomUUID();
    const first = await checkout(c, variant.id, { key });
    const again = await c.call('post', '/orders', { addressId: c.address.id, paymentMethod: 'COD', idempotencyKey: key, expectedTotalPaise: 1 });
    expect(again.id).toBe(first.id);
    expect(await stockOf(variant.id)).toBe(4);
  });
});

describe('amounts', () => {
  it('never trusts a total from the browser', async () => {
    const c = await customer();
    const { variant } = await product();
    await c.call('post', '/cart/items', { variantId: variant.id });
    await c.call('post', '/orders', { addressId: c.address.id, paymentMethod: 'COD', idempotencyKey: randomUUID(), expectedTotalPaise: 100 }, 409);
  });
  it('keeps the price paid even when the product changes later', async () => {
    const c = await customer();
    const { variant, product: p } = await product({ pricePaise: 4000_00 });
    const o = await checkout(c, variant.id);
    await db.product.update({ where: { id: p.id }, data: { name: 'New name', pricePaise: 100_00 } });
    const after = await c.call('get', `/orders/${o.id}`);
    expect(after.items[0]).toMatchObject({ name: p.name, unitPricePaise: 4000_00 });
    expect(after.number).toMatch(/^DV-\d{4}-000001$/);
  });
  it('uses delivery zones and refuses blocked PIN codes', async () => {
    const a = await admin();
    const s = (await a.call('get', '/admin/settings')).shipping;
    await a.call('patch', '/admin/settings', { shipping: { ...s, freeAbovePaise: null, blockedPrefixes: ['7440'] } });
    expect(await as()('get', '/delivery/560001')).toMatchObject({ serviceable: true, chargePaise: 69_00 });
    expect(await as()('get', '/delivery/110001')).toMatchObject({ chargePaise: 99_00 });
    expect(await as()('get', '/delivery/744001')).toMatchObject({ serviceable: false });
    await as()('get', '/delivery/12', undefined, 422);
  });
  it('merges a guest cart without doubling it, up to the stock', async () => {
    const c = await customer();
    const { variant } = await product({ stock: 3 });
    const items = [{ variantId: variant.id, quantity: 2 }];
    expect((await as()('post', '/cart/guest', { items })).quote.subtotalPaise).toBe(10000_00);
    await c.call('post', '/cart/merge', { items });
    expect((await c.call('post', '/cart/merge', { items })).lines[0].quantity).toBe(2);
    expect((await c.call('post', '/cart/merge', { items: [{ variantId: variant.id, quantity: 9 }] })).lines[0].quantity).toBe(3);
  });
  it('saves for later without charging for it', async () => {
    const c = await customer();
    const { variant } = await product();
    await c.call('post', '/cart/items', { variantId: variant.id });
    expect((await c.call('patch', `/cart/items/${variant.id}`, { saved: true })).quote.totalPaise).toBe(0);
    await place(c, 'COD', 400);
  });
});

describe('coupons', () => {
  it('applies the rules', async () => {
    const c = await customer();
    const { variant } = await product({ pricePaise: 1000_00 });
    await c.call('post', '/cart/items', { variantId: variant.id });
    await coupon({ minOrderPaise: 2000_00 });
    await coupon({ code: 'OLD', endsAt: new Date(Date.now() - 1000) });
    await coupon({ code: 'SOON', startsAt: new Date(Date.now() + 100_000) });
    await coupon({ code: 'OFF', active: false });
    for (const code of ['SAVE10', 'OLD', 'SOON', 'OFF', 'NOPE']) await c.call('put', '/cart/coupon', { code }, 400);
    await coupon({ code: 'FLAT50', type: 'FLAT', value: 50_00 });
    expect((await c.call('put', '/cart/coupon', { code: 'flat50' })).quote.discountPaise).toBe(50_00);
  });
  it('lets only one of eight buyers use the last redemption', async () => {
    await coupon({ usageLimit: 1 });
    const { variant } = await product({ stock: 20 });
    const buyers = await many(8);
    for (const b of buyers) {
      await b.call('post', '/cart/items', { variantId: variant.id });
      await b.call('put', '/cart/coupon', { code: 'SAVE10' });
    }
    expect((await rush(buyers)).filter((s) => s === 200)).toHaveLength(1);
    expect(await stockOf(variant.id)).toBe(19);
  });
  it('allows one use per customer and gives it back on cancel', async () => {
    await coupon();
    const c = await customer();
    const { variant } = await product();
    await c.call('post', '/cart/items', { variantId: variant.id });
    await c.call('put', '/cart/coupon', { code: 'SAVE10' });
    const o = await place(c);
    expect(o.discountPaise).toBe(500_00);
    await c.call('post', '/cart/items', { variantId: variant.id });
    await c.call('put', '/cart/coupon', { code: 'SAVE10' }, 400);
    await c.call('post', `/orders/${o.id}/cancel`, { reason: 'Changed my mind' });
    await c.call('put', '/cart/coupon', { code: 'SAVE10' });
  });
});

describe('online payment', () => {
  const held = async (stock = 3) => {
    const c = await customer();
    const { variant } = await product({ stock });
    const o = await checkout(c, variant.id, { method: 'ONLINE' });
    return { c, variant, o, s: await c.call('post', `/orders/${o.id}/payment`) };
  };
  it('completes once, whether the browser or the webhook arrives first', async () => {
    const { c, o, s, variant } = await held();
    const r = simulateMockPayment(s.providerOrderId, s.amountPaise, true);
    const hook = () => handleWebhook(r.webhook.body, r.webhook.signature, r.webhook.eventId);
    await Promise.all([c.call('post', '/payments/verify', { providerOrderId: s.providerOrderId, paymentId: r.paymentId, signature: r.signature }), hook(), hook()]);
    const after = await c.call('get', `/orders/${o.id}`);
    expect(after).toMatchObject({ checkoutState: 'COMPLETE', paymentStatus: 'CAPTURED' });
    expect(after.history).toHaveLength(1);
    expect(await stockOf(variant.id)).toBe(2);
    expect((await c.call('get', '/cart')).lines).toHaveLength(0);
  });
  it('rejects a false signature, in the browser and in the webhook', async () => {
    const { c, o, s } = await held();
    const r = simulateMockPayment(s.providerOrderId, s.amountPaise, true);
    await c.call('post', '/payments/verify', { providerOrderId: s.providerOrderId, paymentId: r.paymentId, signature: 'a'.repeat(64) }, 400);
    const good = r.webhook.body.toString();
    const post = async (signature: string, body = good) => (await request(app).post('/api/v1/payments/webhook').set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', signature).set('X-Razorpay-Event-Id', 'evt1').send(body)).status;
    expect(await post('bad')).toBe(400);
    expect(await post(r.webhook.signature, `${good} `)).toBe(400);
    expect((await c.call('get', `/orders/${o.id}`)).checkoutState).toBe('PENDING');
    expect(await post(r.webhook.signature)).toBe(200);
    expect((await c.call('get', `/orders/${o.id}`)).checkoutState).toBe('COMPLETE');
  });
  it('rejects a payment for a different amount or by another person', async () => {
    const { s, o, c } = await held();
    const short = simulateMockPayment(s.providerOrderId, 100, true);
    await c.call('post', '/payments/verify', { providerOrderId: s.providerOrderId, paymentId: short.paymentId, signature: short.signature }, 400);
    const good = simulateMockPayment(s.providerOrderId, s.amountPaise, true);
    await (await customer()).call('post', '/payments/verify', { providerOrderId: s.providerOrderId, paymentId: good.paymentId, signature: good.signature }, 400);
    expect((await c.call('get', `/orders/${o.id}`)).checkoutState).toBe('PENDING');
  });
  it('lets the customer try again after a declined payment', async () => {
    const { c, o, s } = await held();
    await c.call('post', '/payments/test-pay', { providerOrderId: s.providerOrderId, succeed: false }, 400);
    expect((await pay(c, o.id)).checkoutState).toBe('COMPLETE');
  });
  it('keeps a late payment when stock remains, and refunds it when sold out', async () => {
    const a = await held(1);
    await releaseExpired(afterHold());
    const late = simulateMockPayment(a.s.providerOrderId, a.s.amountPaise, true);
    await handleWebhook(late.webhook.body, late.webhook.signature, late.webhook.eventId);
    expect((await a.c.call('get', `/orders/${a.o.id}`)).checkoutState).toBe('COMPLETE');
    expect(await stockOf(a.variant.id)).toBe(0);

    const b = await held(1);
    await releaseExpired(afterHold());
    await checkout(await customer(), b.variant.id);
    const tooLate = simulateMockPayment(b.s.providerOrderId, b.s.amountPaise, true);
    await handleWebhook(tooLate.webhook.body, tooLate.webhook.signature, tooLate.webhook.eventId);
    expect(await db.payment.findUnique({ where: { providerOrderId: b.s.providerOrderId } })).toMatchObject({ status: 'REFUNDED' });
    expect((await b.c.call('get', `/orders/${b.o.id}`)).checkoutState).toBe('EXPIRED');
  });
  it('never refunds more than was paid, even when admins click together', async () => {
    const { c, o } = await held();
    await pay(c, o.id);
    const p = await db.payment.findFirstOrThrow({ where: { orderId: o.id } });
    const most = Math.ceil(p.amountPaise * 0.6);
    const r = await Promise.allSettled([1, 2, 3].map(() => refundPayment({ paymentId: p.id, amountPaise: most, reason: 'x', createdBy: 'x' })));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(await db.payment.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ refundedPaise: most, status: 'PARTIALLY_REFUNDED' });
  });
  it('puts the money back on the payment when the gateway refuses a refund', async () => {
    const { c, o } = await held();
    await pay(c, o.id);
    const p = await db.payment.findFirstOrThrow({ where: { orderId: o.id } });
    const real = payments.refund;
    payments.refund = async () => { throw new Error('Bank is down'); };
    try {
      expect(await refundPayment({ paymentId: p.id, amountPaise: 100, reason: 'x', createdBy: 'x' })).toMatchObject({ status: 'FAILED', failureReason: 'Bank is down' });
    } finally {
      payments.refund = real;
    }
    expect(await db.payment.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ refundedPaise: 0, status: 'CAPTURED' });
  });
});

describe('samples', () => {
  it('cannot be added, merged into an order, or bought through the API', async () => {
    const b = await customer();
    const s = await product({ stock: 5 });
    await b.call('post', '/cart/items', { variantId: s.variant.id, quantity: 1 });
    await db.product.update({ where: { id: s.product.id }, data: { isSample: true } });
    await b.call('post', '/cart/items', { variantId: s.variant.id, quantity: 1 }, 409);
    const r = await b.call('post', '/orders', { addressId: b.address.id, paymentMethod: 'COD', idempotencyKey: crypto.randomUUID(), expectedTotalPaise: 5000_00 }, 409);
    expect(r.error.code).toBe('sample');
    expect(await db.order.count()).toBe(0);
  });
});
