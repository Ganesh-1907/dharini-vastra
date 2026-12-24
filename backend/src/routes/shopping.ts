import { Router } from 'express';
import { db, isUniqueViolation, ReturnType } from '../db.js';
import { orderDetail } from '../data/orders.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { formLimiter, otpLimiter } from '../lib/limits.js';
import { fileRoute, route, z } from '../lib/route.js';
import { signToken, verifyToken } from '../lib/tokens.js';
import { payments, simulateMockPayment } from '../providers/payment.js';
import { Id, IdParams, Ok, ok, optionalText, otpCode, paged, PageQuery, phone, pincode, slice, text } from '../schemas/common.js';
import { CartItemsInput, CartView, OrderDetail, OrderRow, PaymentSession, Totals, Tracking } from '../schemas/orders.js';
import { cartOf, describeLines, mergeCart, quote, setCartItem, viewCart } from '../services/cart.js';
import { checkCoupon } from '../services/coupons.js';
import { invoicePdf } from '../services/documents.js';
import { cancelOrder, placeOrder, releaseReservation, startPayment } from '../services/orders.js';
import { sendOtp, verifyOtp } from '../services/otp.js';
import { confirmFromBrowser, handleWebhook } from '../services/payments.js';
import { requestReturn } from '../services/returns.js';
import { itemPreview, toOrderDetail, toOrderRow, toTracking } from '../services/views.js';

export const shopping = Router();
const code = z.string().trim().toUpperCase().max(20);

// Cart
const VariantParams = z.object({ variantId: Id });
route(shopping, { method: 'post', path: '/cart/guest', tag: 'Cart', summary: 'Price a cart kept in the browser', auth: 'public', body: z.object({ items: CartItemsInput, couponCode: code.nullable().default(null) }), response: CartView }, async ({ body }) => {
  const lines = await describeLines(db, body.items);
  return { lines, couponCode: body.couponCode, quote: await quote(db, { lines, couponCode: body.couponCode, userId: null }) };
});
route(shopping, { method: 'get', path: '/cart', tag: 'Cart', summary: 'My cart', auth: 'user', response: CartView }, ({ user }) => viewCart(user.id));
route(shopping, { method: 'post', path: '/cart/merge', tag: 'Cart', summary: 'Add a guest cart to my account', auth: 'user', body: z.object({ items: CartItemsInput }), response: CartView }, async ({ user, body }) => {
  await mergeCart(user.id, body.items);
  return viewCart(user.id);
});
route(shopping, { method: 'post', path: '/cart/items', tag: 'Cart', summary: 'Add to cart', auth: 'user', body: z.object({ variantId: Id, quantity: z.number().int().min(1).max(10).default(1) }), response: CartView }, async ({ user, body }) => {
  await setCartItem(user.id, body.variantId, { add: body.quantity });
  return viewCart(user.id);
});
route(shopping, { method: 'patch', path: '/cart/items/:variantId', tag: 'Cart', summary: 'Change quantity or save for later', auth: 'user', params: VariantParams, body: z.object({ quantity: z.number().int().min(1).max(10).optional(), saved: z.boolean().optional() }), response: CartView }, async ({ user, params, body }) => {
  await setCartItem(user.id, params.variantId, body);
  return viewCart(user.id);
});
route(shopping, { method: 'delete', path: '/cart/items/:variantId', tag: 'Cart', summary: 'Remove from cart', auth: 'user', params: VariantParams, response: CartView }, async ({ user, params }) => {
  await db.cartItem.deleteMany({ where: { variantId: params.variantId, cart: { userId: user.id } } });
  return viewCart(user.id);
});
route(shopping, { method: 'put', path: '/cart/coupon', tag: 'Cart', summary: 'Apply or remove a coupon', auth: 'user', body: z.object({ code: code.nullable() }), response: CartView }, async ({ user, body }) => {
  const cart = await cartOf(user.id);
  if (body.code) {
    const { quote: q } = await viewCart(user.id);
    await checkCoupon(db, body.code, user.id, q.subtotalPaise);
  }
  await db.cart.update({ where: { id: cart.id }, data: { couponCode: body.code || null } });
  return viewCart(user.id);
});

// Checkout
route(shopping, { method: 'post', path: '/checkout/quote', tag: 'Checkout', summary: 'Final amounts for an address and payment method', auth: 'user', body: z.object({ pincode, paymentMethod: z.enum(['ONLINE', 'COD']) }), response: Totals }, async ({ user, body }) => {
  const cart = await cartOf(user.id);
  const lines = await describeLines(db, await db.cartItem.findMany({ where: { cartId: cart.id, saved: false } }));
  return quote(db, { lines, couponCode: cart.couponCode, pincode: body.pincode, userId: user.id, cod: body.paymentMethod === 'COD' });
});
const ownOrder = async (userId: string, id: string) => {
  const o = await db.order.findFirst({ where: { id, userId }, include: orderDetail });
  if (!o) throw notFound('This order');
  return o;
};
route(shopping, {
  method: 'post', path: '/orders', tag: 'Checkout', summary: 'Place an order', auth: 'user', before: [formLimiter],
  body: z.object({ addressId: Id, paymentMethod: z.enum(['ONLINE', 'COD']), idempotencyKey: z.uuid(), expectedTotalPaise: z.number().int() }), response: OrderDetail,
}, async ({ user, body }) => {
  const cart = await cartOf(user.id);
  const id = await placeOrder({ ...body, userId: user.id, couponCode: cart.couponCode });
  return toOrderDetail(await ownOrder(user.id, id));
});
route(shopping, { method: 'post', path: '/orders/:id/payment', tag: 'Checkout', summary: 'Open the payment for a held order', auth: 'user', params: IdParams, response: PaymentSession }, async ({ user, params }) => {
  const o = await ownOrder(user.id, params.id);
  const p = await startPayment(o.id);
  return { provider: payments.name, publicKey: payments.publicKey, providerOrderId: p.providerOrderId!, amountPaise: p.amountPaise, reservedUntil: o.reservedUntil, customer: user };
});
route(shopping, { method: 'post', path: '/orders/:id/release', tag: 'Checkout', summary: 'Give up a held order', auth: 'user', params: IdParams, response: Ok }, async ({ user, params }) => {
  await releaseReservation((await ownOrder(user.id, params.id)).id);
  return ok;
});
route(shopping, {
  method: 'post', path: '/payments/verify', tag: 'Checkout', summary: 'Confirm a payment made in the browser', auth: 'user',
  body: z.object({ providerOrderId: z.string().max(100), paymentId: z.string().max(100), signature: z.string().max(200) }), response: z.object({ orderId: Id, confirmed: z.boolean() }),
}, ({ user, body }) => confirmFromBrowser(user.id, body));

if (payments.name === 'mock') {
  route(shopping, {
    method: 'post', path: '/payments/test-pay', tag: 'Checkout', summary: 'Test mode only: act as the payment page', auth: 'user',
    body: z.object({ providerOrderId: z.string(), succeed: z.boolean(), method: z.enum(['upi', 'card', 'netbanking']).default('upi') }), response: z.object({ paymentId: z.string(), signature: z.string() }),
  }, async ({ user, body }) => {
    const p = await db.payment.findFirst({ where: { providerOrderId: body.providerOrderId, order: { userId: user.id } } });
    if (!p) throw notFound('This payment');
    const result = simulateMockPayment(body.providerOrderId, p.amountPaise, body.succeed, body.method);
    await handleWebhook(result.webhook.body, result.webhook.signature, result.webhook.eventId);
    if (!body.succeed) throw badRequest('The test payment was declined. Nothing was charged.', 'payment_failed');
    return { paymentId: result.paymentId, signature: result.signature };
  });
}

// My orders
const COMPLETE = { checkoutState: 'COMPLETE' } as const;
const CURRENT = ['PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'RETURN_REQUESTED'] as const;
route(shopping, { method: 'get', path: '/orders', tag: 'Orders', summary: 'My orders', auth: 'user', query: PageQuery.extend({ group: z.enum(['current', 'past']).optional() }), response: paged(OrderRow).openapi('OrderPage') }, async ({ user, query }) => {
  const where = { userId: user.id, ...COMPLETE, ...(query.group && { status: query.group === 'current' ? { in: [...CURRENT] } : { notIn: [...CURRENT] } }) };
  const [rows, total] = await Promise.all([db.order.findMany({ where, include: itemPreview, orderBy: { placedAt: 'desc' }, ...slice(query) }), db.order.count({ where })]);
  return { items: rows.map(toOrderRow), total, page: query.page, pageSize: query.pageSize };
});
route(shopping, { method: 'get', path: '/orders/:id', tag: 'Orders', summary: 'One of my orders', auth: 'user', params: IdParams, response: OrderDetail }, async ({ user, params }) => toOrderDetail(await ownOrder(user.id, params.id)));
fileRoute(shopping, { path: '/orders/:id/invoice', tag: 'Orders', summary: 'Invoice PDF', auth: 'user', contentType: 'application/pdf', params: IdParams }, async ({ user, params }) => invoicePdf((await ownOrder(user.id, params.id)).id));
route(shopping, { method: 'post', path: '/orders/:id/cancel', tag: 'Orders', summary: 'Cancel before dispatch', auth: 'user', params: IdParams, body: z.object({ reason: text(300, 'Tell us why.') }), response: OrderDetail }, async ({ user, params, body }) => {
  await ownOrder(user.id, params.id);
  await cancelOrder(params.id, body.reason, { actor: 'Customer', customer: true });
  return toOrderDetail(await ownOrder(user.id, params.id));
});
route(shopping, { method: 'post', path: '/orders/:id/reorder', tag: 'Orders', summary: 'Put the same items in my cart', auth: 'user', params: IdParams, response: z.object({ added: z.number(), unavailable: z.array(z.string()) }) }, async ({ user, params }) => {
  const o = await ownOrder(user.id, params.id);
  const unavailable: string[] = [];
  let added = 0;
  for (const i of o.items) {
    const [line] = i.variantId ? await describeLines(db, [{ variantId: i.variantId, quantity: 1 }]) : [];
    if (!line?.maxQuantity) { unavailable.push(i.name); continue; }
    await setCartItem(user.id, line.variantId, { quantity: Math.min(i.quantity, line.maxQuantity), saved: false });
    added++;
  }
  return { added, unavailable };
});
route(shopping, {
  method: 'post', path: '/orders/:id/return', tag: 'Orders', summary: 'Ask for a return or exchange', auth: 'user', params: IdParams,
  body: z.object({
    type: z.enum(ReturnType), reason: text(200, 'Choose a reason.'), comments: optionalText(1000), refundTo: optionalText(120),
    items: z.array(z.object({ orderItemId: Id, quantity: z.number().int().min(1).max(10), exchangeVariantId: Id.nullable().default(null) })).min(1, 'Choose at least one item.'),
  }), response: OrderDetail,
}, async ({ user, params, body }) => {
  await requestReturn(user.id, params.id, body);
  return toOrderDetail(await ownOrder(user.id, params.id));
});
route(shopping, {
  method: 'post', path: '/reviews', tag: 'Orders', summary: 'Review an item I received', auth: 'user', before: [formLimiter],
  body: z.object({ orderItemId: Id, rating: z.number().int().min(1, 'Choose a rating.').max(5), title: optionalText(100), body: optionalText(2000) }), response: Ok,
}, async ({ user, body }) => {
  const item = await db.orderItem.findFirst({ where: { id: body.orderItemId, order: { userId: user.id, checkoutState: 'COMPLETE', deliveredAt: { not: null } } } });
  if (!item?.productId) throw badRequest('You can review an item once it has been delivered.', 'not_received');
  try {
    await db.review.create({ data: { ...body, userId: user.id, productId: item.productId } });
  } catch (e) {
    throw isUniqueViolation(e) ? conflict('You have already reviewed this item.') : e;
  }
  return ok;
});

// Guest tracking
const numberInput = z.string().trim().toUpperCase().regex(/^DV-\d{4}-\d{6}$/, 'Order numbers look like DV-2026-000001.');
const trackInclude = { ...itemPreview, history: { orderBy: { createdAt: 'asc' } } } as const;
/** The mobile number on the account or on the delivery address both work. */
const findForTracking = async (number: string, mobile: string) => {
  const o = await db.order.findFirst({ where: { number, ...COMPLETE }, include: trackInclude });
  return o && (o.contactPhone === mobile || (o.address as { phone?: string }).phone === mobile) ? o : null;
};
route(shopping, {
  method: 'post', path: '/track/request', tag: 'Tracking', summary: 'Send a code to track without logging in', auth: 'public', before: [otpLimiter], body: z.object({ number: numberInput, phone }), response: z.object({ testCode: z.string().nullable() }),
}, async ({ body }) => {
  const o = await findForTracking(body.number, body.phone);
  return { testCode: o ? (await sendOtp(body.phone, 'TRACK')).devCode : null };
});
route(shopping, {
  method: 'post', path: '/track/verify', tag: 'Tracking', summary: 'Track with the code', auth: 'public', before: [otpLimiter], body: z.object({ number: numberInput, phone, code: otpCode }), response: z.object({ token: z.string(), order: Tracking }),
}, async ({ body }) => {
  await verifyOtp(body.phone, 'TRACK', body.code);
  const o = await findForTracking(body.number, body.phone);
  if (!o) throw badRequest('This code has expired. Ask for a new one.', 'otp_expired');
  return { token: await signToken('track', o.id, 'user', '30m'), order: toTracking(o) };
});
route(shopping, { method: 'post', path: '/track/refresh', tag: 'Tracking', summary: 'Latest status for a tracked order', auth: 'public', body: z.object({ token: z.string() }), response: Tracking }, async ({ body }) => {
  const o = await db.order.findFirst({ where: { id: await verifyToken(body.token, 'track', 'user'), ...COMPLETE }, include: trackInclude });
  if (!o) throw notFound('This order');
  return toTracking(o);
});
