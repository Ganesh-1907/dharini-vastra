import { db, isUniqueViolation, Prisma, type OrderStatus, type Tx } from '../db.js';
import { lockCoupon, lockOrder, nextNumber } from '../data/orders.js';
import { returnStock, takeStock } from '../data/stock.js';
import type { Order, OrderItem } from '../generated/prisma/client.js';
import { AppError, badRequest, conflict, notFound } from '../lib/errors.js';
import { indiaYear, rupees } from '../lib/format.js';
import { log } from '../lib/log.js';
import { canMove, CUSTOMER_CANCELLABLE, STATUS_LABEL } from '../lib/order-status.js';
import { payments } from '../providers/payment.js';
import { checkCoupon } from './coupons.js';
import { cartOf, describeLines, quote } from './cart.js';
import { alertLowStock, alertNewOrder, notifyBackInStock, notifyUser } from './notify.js';
import { refundPayment } from './refunds.js';
import { getSetting } from './settings.js';

export const RESERVATION_MINUTES = 15;
const stockOf = (items: OrderItem[]) => items.flatMap((i) => (i.variantId ? [{ variantId: i.variantId, quantity: i.quantity }] : []));
const later = (job: Promise<unknown>) => void job.catch((err) => log.error({ err }, 'follow-up failed'));

export async function addHistory(tx: Tx, orderId: string, status: OrderStatus, actor: string, note = '') {
  await tx.orderStatusHistory.create({ data: { orderId, status, actor, note } });
}

/** Turns a reservation into a real order: gives it a number and empties the cart. */
async function completeOrder(tx: Tx, order: Order & { items: OrderItem[] }) {
  const number = await nextNumber(tx, 'DV', indiaYear());
  await tx.order.update({ where: { id: order.id }, data: { checkoutState: 'COMPLETE', number, placedAt: new Date(), reservedUntil: null } });
  await addHistory(tx, order.id, 'PLACED', 'Customer');
  const variantIds = stockOf(order.items).map((s) => s.variantId);
  await tx.cartItem.deleteMany({ where: { cart: { userId: order.userId }, saved: false, variantId: { in: variantIds } } });
  await tx.cart.updateMany({ where: { userId: order.userId }, data: { couponCode: null } });
  return number;
}
function announcePlaced(order: Order & { items: OrderItem[] }, number: string) {
  later(notifyUser(order.userId, `Order ${number} placed`, `Thank you. We have received your order for ${rupees(order.totalPaise)}.`, order.id, true));
  later(alertNewOrder(order.id));
  later(alertLowStock(stockOf(order.items).map((s) => s.variantId)));
}

async function redeemCoupon(tx: Tx, code: string, userId: string, orderId: string, subtotalPaise: number) {
  await lockCoupon(tx, code);
  const coupon = await checkCoupon(tx, code, userId, subtotalPaise);
  await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
  await tx.couponRedemption.create({ data: { couponId: coupon.id, userId, orderId } });
}
async function unredeemCoupon(tx: Tx, orderId: string) {
  const r = await tx.couponRedemption.findUnique({ where: { orderId } });
  if (!r) return;
  await tx.couponRedemption.delete({ where: { id: r.id } });
  await tx.coupon.update({ where: { id: r.couponId }, data: { usedCount: { decrement: 1 } } });
}

export interface PlaceOrderInput {
  userId: string; addressId: string; paymentMethod: 'ONLINE' | 'COD'; couponCode?: string | null; idempotencyKey: string; expectedTotalPaise: number;
}

export async function placeOrder(input: PlaceOrderInput): Promise<string> {
  const repeat = () => db.order.findUnique({ where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } } });
  const earlier = await repeat();
  if (earlier) return earlier.id;

  const user = await db.user.findUniqueOrThrow({ where: { id: input.userId } });
  const address = await db.address.findFirst({ where: { id: input.addressId, userId: input.userId } });
  if (!address) throw notFound('This address');
  const cart = await cartOf(input.userId);
  // Starting checkout again frees whatever this customer had on hold.
  for (const p of await db.order.findMany({ where: { userId: input.userId, checkoutState: 'PENDING' }, select: { id: true } })) await releaseReservation(p.id);

  let placed: { order: Order & { items: OrderItem[] }; number: string | null };
  try {
    placed = await db.$transaction(async (tx) => {
      const cartItems = await tx.cartItem.findMany({ where: { cartId: cart.id, saved: false } });
      if (!cartItems.length) throw badRequest('Your cart is empty.', 'cart_empty');
      const lines = await describeLines(tx, cartItems);
      const bad = lines.find((l) => l.problem);
      if (bad?.isSample) throw new AppError(409, 'sample', `${bad.name} is a sample and is not for sale. Please remove it from your cart.`);
      if (bad) throw soldOut(bad.name, bad.available);
      const cod = input.paymentMethod === 'COD';
      const q = await quote(tx, { lines, couponCode: input.couponCode, pincode: address.pincode, userId: input.userId, cod });
      if (q.couponError) throw badRequest(q.couponError, 'coupon_invalid');
      if (!q.delivery?.serviceable) throw badRequest(`We do not deliver to PIN code ${address.pincode} yet.`, 'not_serviceable');
      if (cod && (!q.delivery.codAvailable || q.totalPaise > q.delivery.codMaxPaise))
        throw badRequest('Cash on delivery is not available for this order.', 'cod_unavailable');
      if (q.totalPaise !== input.expectedTotalPaise)
        throw conflict('A price or delivery charge has changed. Please check the new total and try again.', 'total_changed');
      const tax = await getSetting('tax', tx);
      const { id: _i, userId: _u, isDefault: _d, createdAt: _c, ...addressSnapshot } = address;
      const order = await tx.order.create({
        data: {
          userId: input.userId, idempotencyKey: input.idempotencyKey, paymentMethod: input.paymentMethod,
          reservedUntil: new Date(Date.now() + RESERVATION_MINUTES * 60_000),
          subtotalPaise: q.subtotalPaise, mrpTotalPaise: q.mrpTotalPaise, discountPaise: q.discountPaise, shippingPaise: q.shippingPaise,
          codFeePaise: q.codFeePaise, taxPaise: q.taxPaise, totalPaise: q.totalPaise, couponCode: q.coupon?.code ?? null,
          address: addressSnapshot, contactPhone: user.phone ?? address.phone,
          taxInfo: { legalName: tax.legalName, gstin: tax.gstin, sellerState: tax.sellerState, chargeRateBps: q.chargeRateBps },
          items: {
            create: q.lines.map((priced, i) => {
              const l = lines[i]!;
              return {
                productId: l.productId, variantId: l.variantId, name: l.name, sku: l.sku, colour: l.colour, size: l.size, stitching: l.stitching,
                image: l.image, hsn: tax.hsn, unitPricePaise: l.unitPricePaise, unitMrpPaise: l.unitMrpPaise, quantity: l.quantity,
                discountPaise: priced.discountPaise, taxRateBps: priced.taxRateBps, taxPaise: priced.taxPaise, totalPaise: priced.totalPaise,
              };
            }),
          },
        },
        include: { items: true },
      });
      const short = await takeStock(tx, stockOf(order.items), { reason: 'RESERVED', orderId: order.id });
      if (short) {
        const v = await tx.variant.findUnique({ where: { id: short } });
        throw soldOut(order.items.find((i) => i.variantId === short)?.name ?? 'An item', v?.stock ?? 0);
      }
      if (q.coupon) await redeemCoupon(tx, q.coupon.code, input.userId, order.id, q.subtotalPaise);
      if (!cod && q.totalPaise > 0) return { order, number: null };
      await tx.payment.create({ data: { orderId: order.id, provider: 'cod', amountPaise: q.totalPaise, status: 'COD_DUE', method: 'cash' } });
      return { order, number: await completeOrder(tx, order) };
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      const other = await repeat();
      if (other) return other.id;
    }
    throw e;
  }
  if (placed.number) announcePlaced(placed.order, placed.number);
  else await startPayment(placed.order.id);
  return placed.order.id;
}
const soldOut = (name: string, left: number) =>
  new AppError(409, 'out_of_stock', left > 0 ? `Only ${left} of ${name} left. Please update your cart.` : `${name} has just sold out.`);

/** Opens (or reopens) the payment for a held order. */
export async function startPayment(orderId: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } });
  if (order.checkoutState !== 'PENDING' || (order.reservedUntil && order.reservedUntil < new Date()))
    throw conflict('The time to pay for this order has ended. Please check out again.', 'reservation_expired');
  let payment = order.payments.find((p) => p.status === 'CREATED' && p.provider === payments.name);
  if (!payment) {
    try {
      const providerOrderId = await payments.createOrder(order.totalPaise, order.id);
      payment = await db.payment.create({ data: { orderId, provider: payments.name, providerOrderId, amountPaise: order.totalPaise } });
    } catch (err) {
      log.error({ err }, 'could not open payment');
      await releaseReservation(orderId);
      throw new AppError(502, 'payment_unavailable', 'Online payment is not responding. Nothing was charged. Please try again.');
    }
  }
  return payment;
}

/** Gives held stock and the coupon back. Safe to call twice. */
export async function releaseReservation(orderId: string): Promise<boolean> {
  const variants = await db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (order?.checkoutState !== 'PENDING') return null;
    await tx.order.update({ where: { id: orderId }, data: { checkoutState: 'EXPIRED', reservedUntil: null } });
    await returnStock(tx, stockOf(order.items), { reason: 'RELEASED', orderId, note: 'Payment was not completed' });
    await unredeemCoupon(tx, orderId);
    return stockOf(order.items);
  });
  for (const v of variants ?? []) later(notifyBackInStock(v.variantId));
  return variants !== null;
}
export async function releaseExpired(now = new Date()): Promise<number> {
  const due = await db.order.findMany({ where: { checkoutState: 'PENDING', reservedUntil: { lt: now } }, select: { id: true }, take: 200 });
  let n = 0;
  for (const o of due) if (await releaseReservation(o.id)) n++;
  return n;
}

/** The single place where online money is accepted, called by both the browser check and the webhook. */
export async function capturePayment(input: { providerOrderId: string; providerPaymentId: string; amountPaise: number; method: string }) {
  const found = await db.payment.findUnique({ where: { providerOrderId: input.providerOrderId } });
  if (!found) throw notFound('This payment');
  if (found.amountPaise !== input.amountPaise) {
    log.error({ input }, 'payment amount does not match the order');
    throw badRequest('The payment amount does not match the order.', 'amount_mismatch');
  }
  const result = await db.$transaction(async (tx) => {
    await lockOrder(tx, found.orderId);
    const order = await tx.order.findUniqueOrThrow({ where: { id: found.orderId }, include: { items: true } });
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: found.id } });
    if (payment.status !== 'CREATED' && payment.status !== 'FAILED') return null;
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'CAPTURED', providerPaymentId: input.providerPaymentId, method: input.method, capturedAt: new Date(), failureReason: null },
    });
    if (order.checkoutState === 'PENDING') return { order, number: await completeOrder(tx, order) };
    if (order.checkoutState === 'EXPIRED') {
      // The money arrived after the hold ended. Keep the order if every piece is still there.
      const variants = await tx.variant.findMany({ where: { id: { in: stockOf(order.items).map((s) => s.variantId) } } });
      const enough = order.items.every((i) => (variants.find((v) => v.id === i.variantId && v.active)?.stock ?? 0) >= i.quantity);
      if (enough) {
        const short = await takeStock(tx, stockOf(order.items), { reason: 'RESERVED', orderId: order.id, note: 'Paid after the hold ended' });
        if (short) throw conflict('Stock changed while confirming the payment.', 'retry');
        return { order, number: await completeOrder(tx, order) };
      }
    }
    return { order, number: null };
  });
  if (!result) return found.orderId;
  if (result.number) announcePlaced(result.order, result.number);
  else {
    await refundPayment({ paymentId: found.id, amountPaise: found.amountPaise, reason: 'Paid after the item sold out', createdBy: 'System' });
    later(notifyUser(result.order.userId, 'Your payment is being refunded',
      `The item sold out before your payment of ${rupees(found.amountPaise)} reached us, so we are returning the full amount.`));
  }
  return found.orderId;
}

/** Moves an order one step, refusing anything the rules do not allow. */
export async function changeStatus(orderId: string, to: OrderStatus, actor: string, extra: { note?: string; courierName?: string; trackingNumber?: string; trackingUrl?: string } = {}) {
  const order = await db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const o = await tx.order.findUnique({ where: { id: orderId } });
    if (!o || o.checkoutState !== 'COMPLETE') throw notFound('This order');
    if (!canMove(o.status, to)) throw conflict(`An order that is ${STATUS_LABEL[o.status].toLowerCase()} cannot be marked ${STATUS_LABEL[to].toLowerCase()}.`, 'bad_transition');
    const data: Prisma.OrderUpdateInput = { status: to };
    if (to === 'CONFIRMED' && !o.invoiceNumber) Object.assign(data, { invoiceNumber: await nextNumber(tx, 'INV', indiaYear()), invoicedAt: new Date() });
    if (to === 'SHIPPED') {
      const courierName = extra.courierName || o.courierName;
      const trackingNumber = extra.trackingNumber || o.trackingNumber;
      if (!courierName || !trackingNumber) throw badRequest('Add the courier name and tracking number before marking this order shipped.', 'tracking_required');
      Object.assign(data, { courierName, trackingNumber, trackingUrl: extra.trackingUrl || o.trackingUrl });
    }
    if (to === 'DELIVERED' && !o.deliveredAt) data.deliveredAt = new Date();
    await addHistory(tx, orderId, to, actor, extra.note);
    return tx.order.update({ where: { id: orderId }, data });
  });
  const words: Partial<Record<OrderStatus, string>> = {
    CONFIRMED: 'We have confirmed your order and will pack it soon.',
    PACKED: 'Your order is packed and waiting for the courier.',
    SHIPPED: `Your order is on its way with ${order.courierName}. Tracking number: ${order.trackingNumber}.`,
    OUT_FOR_DELIVERY: 'Your order is out for delivery today.',
    DELIVERED: 'Your order has been delivered. We hope you love it.',
  };
  if (words[to]) later(notifyUser(order.userId, `Order ${order.number}: ${STATUS_LABEL[to]}`, words[to], order.id));
  return order;
}

export async function cancelOrder(orderId: string, reason: string, by: { actor: string; customer: boolean }) {
  const { order, refundable } = await db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const o = await tx.order.findUnique({ where: { id: orderId }, include: { items: true, payments: true } });
    if (!o || o.checkoutState !== 'COMPLETE') throw notFound('This order');
    if (by.customer && !CUSTOMER_CANCELLABLE.includes(o.status)) throw conflict('This order has already been dispatched, so it can no longer be cancelled.', 'too_late');
    if (!canMove(o.status, 'CANCELLED')) throw conflict(`An order that is ${STATUS_LABEL[o.status].toLowerCase()} cannot be cancelled.`, 'bad_transition');
    await tx.order.update({ where: { id: orderId }, data: { status: 'CANCELLED', cancelReason: reason } });
    await addHistory(tx, orderId, 'CANCELLED', by.actor, reason);
    await returnStock(tx, stockOf(o.items), { reason: 'RELEASED', orderId, note: 'Order cancelled' });
    await unredeemCoupon(tx, orderId);
    await tx.payment.updateMany({ where: { orderId, status: 'COD_DUE' }, data: { status: 'VOID' } });
    return { order: o, refundable: o.payments.filter((p) => ['CAPTURED', 'PARTIALLY_REFUNDED'].includes(p.status)) };
  });
  for (const v of stockOf(order.items)) later(notifyBackInStock(v.variantId));
  for (const p of refundable) await refundPayment({ paymentId: p.id, amountPaise: p.amountPaise - p.refundedPaise, reason: `Order cancelled: ${reason}`, createdBy: by.actor });
  later(notifyUser(order.userId, `Order ${order.number} cancelled`,
    refundable.length ? 'Your order is cancelled and the refund has been started.' : 'Your order is cancelled. You have not been charged.', order.id));
}
