import { db, type ReturnType, type Tx } from '../db.js';
import { lockOrder, nextNumber } from '../data/orders.js';
import { returnStock, takeStock } from '../data/stock.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { formatDate, indiaYear } from '../lib/format.js';
import { log } from '../lib/log.js';
import { addHistory } from './orders.js';
import { notifyBackInStock, notifyUser } from './notify.js';
import { refundPayment } from './refunds.js';
import { getSetting } from './settings.js';

const later = (job: Promise<unknown>) => void job.catch((err) => log.error({ err }, 'follow-up failed'));

export async function returnDeadline(order: { status: string; deliveredAt: Date | null }, client: Tx = db) {
  const { windowDays } = await getSetting('returns', client);
  return order.status === 'DELIVERED' && order.deliveredAt && windowDays ? new Date(order.deliveredAt.getTime() + windowDays * 86_400_000) : null;
}

export async function requestReturn(userId: string, orderId: string, input: {
  type: ReturnType; reason: string; comments: string; refundTo: string; items: { orderItemId: string; quantity: number; exchangeVariantId?: string | null }[];
}) {
  const settings = await getSetting('returns');
  if (input.type === 'EXCHANGE' && !settings.exchangeEnabled) throw badRequest('Exchanges are not available at the moment.');
  const created = await db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const order = await tx.order.findFirst({ where: { id: orderId, userId, checkoutState: 'COMPLETE' }, include: { items: true, payments: true, returns: { include: { items: true } } } });
    if (!order) throw notFound('This order');
    const deadline = await returnDeadline(order, tx);
    if (!deadline) throw conflict('Only delivered orders can be returned.', 'not_returnable');
    if (deadline < new Date()) throw conflict(`The return window closed on ${formatDate(deadline)}.`, 'window_closed');
    if (new Set(input.items.map((i) => i.orderItemId)).size !== input.items.length) throw badRequest('Each item can be listed once.');
    const paidByCash = order.payments.some((p) => p.provider === 'cod' && p.status !== 'VOID');
    if (input.type === 'RETURN' && paidByCash && !input.refundTo.trim())
      throw badRequest('Tell us the UPI ID that should receive the refund.', 'refund_to_required', { refundTo: 'Enter your UPI ID.' });
    for (const i of input.items) {
      const item = order.items.find((x) => x.id === i.orderItemId);
      if (!item) throw notFound('This item');
      const already = order.returns.filter((r) => r.status !== 'REJECTED').flatMap((r) => r.items).filter((x) => x.orderItemId === item.id).reduce((a, x) => a + x.quantity, 0);
      if (i.quantity > item.quantity - already) throw badRequest(`You can return up to ${item.quantity - already} of ${item.name}.`);
      if (input.type === 'EXCHANGE') {
        const v = i.exchangeVariantId ? await tx.variant.findUnique({ where: { id: i.exchangeVariantId } }) : null;
        if (!v || v.productId !== item.productId || !v.active) throw badRequest('Choose the colour or size you want instead.', 'variant_required');
        if (v.stock < i.quantity) throw conflict('That colour or size is out of stock. Choose another, or ask for a return.', 'out_of_stock');
      }
    }
    const r = await tx.returnRequest.create({
      data: {
        orderId, userId, type: input.type, reason: input.reason, comments: input.comments, refundTo: input.refundTo,
        items: { create: input.items.map((i) => ({ orderItemId: i.orderItemId, quantity: i.quantity, exchangeVariantId: input.type === 'EXCHANGE' ? i.exchangeVariantId : null })) },
      },
    });
    await tx.order.update({ where: { id: orderId }, data: { status: 'RETURN_REQUESTED' } });
    await addHistory(tx, orderId, 'RETURN_REQUESTED', 'Customer', input.reason);
    return { id: r.id, number: order.number };
  });
  const word = input.type === 'RETURN' ? 'Return' : 'Exchange';
  later(notifyUser(userId, `${word} requested for ${created.number}`, 'We have your request and will reply soon.', orderId));
  return created.id;
}

const load = async (id: string) => {
  const r = await db.returnRequest.findUnique({ where: { id }, include: { order: true } });
  if (!r) throw notFound('This request');
  return r;
};
const word = (t: ReturnType) => (t === 'RETURN' ? 'return' : 'exchange');

export async function decideReturn(id: string, approve: boolean, note: string, actor: string) {
  const r = await load(id);
  if (!approve && !note.trim()) throw badRequest('Tell the customer why the request is rejected.', 'note_required', { note: 'Enter a reason.' });
  await db.$transaction(async (tx) => {
    await lockOrder(tx, r.orderId);
    const done = await tx.returnRequest.updateMany({ where: { id, status: 'REQUESTED' }, data: { status: approve ? 'APPROVED' : 'REJECTED', adminNote: note } });
    if (!done.count) throw conflict('This request has already been answered.');
    if (!approve) {
      await tx.order.update({ where: { id: r.orderId }, data: { status: 'DELIVERED' } });
      await addHistory(tx, r.orderId, 'DELIVERED', actor, `Request declined: ${note}`);
    }
  });
  later(notifyUser(r.userId, `Your ${word(r.type)} request was ${approve ? 'approved' : 'declined'}`,
    note || 'Please keep the item ready with its tags. We will arrange the pickup.', r.orderId));
}

export async function receiveReturn(id: string, restockItemIds: string[], actor: string, adminId: string) {
  const r = await load(id);
  const restocked = await db.$transaction(async (tx) => {
    await lockOrder(tx, r.orderId);
    const done = await tx.returnRequest.updateMany({ where: { id, status: 'APPROVED' }, data: { status: 'RECEIVED' } });
    if (!done.count) throw conflict('Approve the request before marking it received.');
    const items = await tx.returnItem.findMany({ where: { returnId: id, id: { in: restockItemIds } }, include: { orderItem: true } });
    const changes = items.flatMap((i) => (i.orderItem.variantId ? [{ variantId: i.orderItem.variantId, quantity: i.quantity }] : []));
    await returnStock(tx, changes, { reason: 'RETURNED', orderId: r.orderId, adminId });
    await tx.returnItem.updateMany({ where: { id: { in: items.map((i) => i.id) } }, data: { restocked: true } });
    await tx.order.update({ where: { id: r.orderId }, data: { status: 'RETURNED' } });
    await addHistory(tx, r.orderId, 'RETURNED', actor);
    return changes;
  });
  for (const c of restocked) later(notifyBackInStock(c.variantId));
  later(notifyUser(r.userId, `We received your ${word(r.type)}`, r.type === 'RETURN' ? 'Your refund will be started shortly.' : 'We will send your replacement shortly.', r.orderId));
}

/** What the customer paid for the returned pieces, after any coupon. Delivery is not refunded. */
export async function returnValue(id: string): Promise<number> {
  const items = await db.returnItem.findMany({ where: { returnId: id }, include: { orderItem: true } });
  return items.reduce((a, i) => a + Math.round((i.orderItem.totalPaise * i.quantity) / i.orderItem.quantity), 0);
}

export async function refundReturn(id: string, amountPaise: number, reference: string, actor: string) {
  const r = await load(id);
  if (r.status !== 'RECEIVED') throw conflict('Mark the item received before refunding.');
  const paid = await db.payment.findFirst({ where: { orderId: r.orderId, status: { in: ['CAPTURED', 'COD_COLLECTED', 'PARTIALLY_REFUNDED'] } } });
  if (!paid) throw conflict('No collected payment was found. If this was cash on delivery, mark the cash collected first.', 'not_collected');
  const refund = await refundPayment({ paymentId: paid.id, amountPaise, reason: `Return: ${r.reason}`, createdBy: actor, reference, returnId: id });
  if (refund.status === 'FAILED') throw conflict(`The refund did not go through: ${refund.failureReason}`, 'refund_failed');
  await db.returnRequest.updateMany({ where: { id, status: 'RECEIVED' }, data: { status: 'COMPLETED' } });
  later(notifyUser(r.userId, 'Refund started', 'Your refund is on its way. Banks usually take 5 to 7 working days.', r.orderId));
}

/** Ships the chosen colour or size as a new order with nothing to pay. */
export async function sendReplacement(id: string, actor: string, adminId: string): Promise<string> {
  const r = await load(id);
  if (r.type !== 'EXCHANGE') throw badRequest('This request is a return, not an exchange.');
  const created = await db.$transaction(async (tx) => {
    await lockOrder(tx, r.orderId);
    const now = await tx.returnRequest.findUniqueOrThrow({ where: { id }, include: { items: { include: { orderItem: true } } } });
    if (now.status !== 'RECEIVED') throw conflict('Mark the item received before sending the replacement.');
    const variants = await tx.variant.findMany({ where: { id: { in: now.items.map((i) => i.exchangeVariantId!) } } });
    const order = await tx.order.create({
      data: {
        number: await nextNumber(tx, 'DV', indiaYear()), userId: r.userId, idempotencyKey: `exchange-${id}`, checkoutState: 'COMPLETE', status: 'CONFIRMED',
        paymentMethod: 'NONE', subtotalPaise: 0, mrpTotalPaise: 0, totalPaise: 0, address: r.order.address!, contactPhone: r.order.contactPhone,
        taxInfo: r.order.taxInfo!, exchangeOfId: r.orderId, placedAt: new Date(),
        items: {
          create: now.items.map((i) => {
            const v = variants.find((x) => x.id === i.exchangeVariantId)!;
            return {
              productId: v.productId, variantId: v.id, name: i.orderItem.name, sku: v.sku, colour: v.colour, size: v.size, stitching: v.stitching, image: i.orderItem.image,
              hsn: i.orderItem.hsn, unitPricePaise: 0, unitMrpPaise: 0, quantity: i.quantity, taxRateBps: i.orderItem.taxRateBps, taxPaise: 0, totalPaise: 0,
            };
          }),
        },
      },
    });
    const short = await takeStock(tx, now.items.map((i) => ({ variantId: i.exchangeVariantId!, quantity: i.quantity })), { reason: 'EXCHANGE', orderId: order.id, adminId });
    if (short) throw conflict('The replacement is out of stock. Refund the customer instead.', 'out_of_stock');
    await addHistory(tx, order.id, 'PLACED', actor, `Replacement for ${r.order.number}`);
    await addHistory(tx, order.id, 'CONFIRMED', actor);
    await tx.returnRequest.update({ where: { id }, data: { status: 'COMPLETED', replacementOrderId: order.id } });
    return order;
  });
  later(notifyUser(r.userId, `Replacement order ${created.number}`, 'Your exchange is confirmed and will be packed soon.', created.id));
  return created.id;
}
