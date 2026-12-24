import { db } from '../db.js';
import { lockOrder, lockPayment } from '../data/orders.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { rupees } from '../lib/format.js';
import { log } from '../lib/log.js';
import { payments } from '../providers/payment.js';

export interface RefundInput { paymentId: string; amountPaise: number; reason: string; createdBy: string; reference?: string; returnId?: string }

/** Money is set aside on the payment row first, so two refunds can never add up to more than was paid. */
export async function refundPayment(input: RefundInput) {
  const payment = await db.payment.findUnique({ where: { id: input.paymentId } });
  if (!payment) throw notFound('This payment');
  const isCash = payment.provider === 'cod';
  if (input.amountPaise <= 0) throw badRequest('Enter an amount to refund.');
  if (isCash && !input.reference) throw badRequest('Enter the UPI or bank transfer reference for this refund.', 'reference_required', { reference: 'Enter the transfer reference.' });
  const refund = await db.$transaction(async (tx) => {
    await lockOrder(tx, payment.orderId);
    await lockPayment(tx, payment.id);
    const p = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (!['CAPTURED', 'COD_COLLECTED', 'PARTIALLY_REFUNDED'].includes(p.status)) throw conflict('There is no collected money to refund on this payment.', 'not_refundable');
    const left = p.amountPaise - p.refundedPaise;
    if (input.amountPaise > left) throw badRequest(`Only ${rupees(left)} can still be refunded.`, 'refund_too_large', { amountPaise: `Only ${rupees(left)} can still be refunded.` });
    const refundedPaise = p.refundedPaise + input.amountPaise;
    await tx.payment.update({ where: { id: p.id }, data: { refundedPaise, status: refundedPaise === p.amountPaise ? 'REFUNDED' : 'PARTIALLY_REFUNDED' } });
    return tx.refund.create({
      data: { orderId: p.orderId, paymentId: p.id, amountPaise: input.amountPaise, reason: input.reason, createdBy: input.createdBy, reference: input.reference ?? '', returnId: input.returnId },
    });
  });
  if (isCash) await finishRefund(refund.id, true);
  else await sendRefund(refund.id);
  return db.refund.findUniqueOrThrow({ where: { id: refund.id } });
}

async function sendRefund(refundId: string) {
  const refund = await db.refund.findUniqueOrThrow({ where: { id: refundId }, include: { payment: true } });
  try {
    const r = await payments.refund(refund.payment.providerPaymentId!, refund.amountPaise, refund.id);
    await db.refund.update({ where: { id: refundId }, data: { providerRefundId: r.providerRefundId } });
    if (r.processed) await finishRefund(refundId, true);
  } catch (err) {
    log.error({ err, refundId }, 'refund failed');
    await finishRefund(refundId, false, err instanceof Error ? err.message : 'The payment gateway did not respond');
  }
}

export async function finishRefund(refundId: string, ok: boolean, failureReason?: string) {
  await db.$transaction(async (tx) => {
    const { orderId } = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    await lockOrder(tx, orderId);
    const refund = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    if (refund.status !== 'PENDING') return;
    if (!ok) {
      await lockPayment(tx, refund.paymentId);
      const p = await tx.payment.findUniqueOrThrow({ where: { id: refund.paymentId } });
      const refundedPaise = p.refundedPaise - refund.amountPaise;
      const paidStatus = p.provider === 'cod' ? 'COD_COLLECTED' : 'CAPTURED';
      await tx.payment.update({ where: { id: p.id }, data: { refundedPaise, status: refundedPaise ? 'PARTIALLY_REFUNDED' : paidStatus } });
      await tx.refund.update({ where: { id: refundId }, data: { status: 'FAILED', failureReason } });
      return;
    }
    await tx.refund.update({ where: { id: refundId }, data: { status: 'PROCESSED', processedAt: new Date() } });
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } });
    const nothingLeft = order.payments.every((p) => p.refundedPaise === p.amountPaise || ['CREATED', 'FAILED', 'VOID'].includes(p.status));
    if ((order.status === 'CANCELLED' && nothingLeft) || (order.status === 'RETURNED' && (refund.returnId || nothingLeft))) {
      await tx.order.update({ where: { id: orderId }, data: { status: 'REFUNDED' } });
      await tx.orderStatusHistory.create({ data: { orderId, status: 'REFUNDED', actor: refund.createdBy, note: `${rupees(refund.amountPaise)} refunded` } });
    }
  });
}
