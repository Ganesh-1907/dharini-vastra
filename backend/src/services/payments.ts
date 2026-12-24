import { db, isUniqueViolation } from '../db.js';
import { badRequest } from '../lib/errors.js';
import { log } from '../lib/log.js';
import { payments } from '../providers/payment.js';
import { capturePayment } from './orders.js';
import { finishRefund } from './refunds.js';

/** Called by the browser after paying. The signature proves it came from the gateway, then we ask the gateway itself. */
export async function confirmFromBrowser(userId: string, input: { providerOrderId: string; paymentId: string; signature: string }) {
  if (!payments.verifyCheckout(input.providerOrderId, input.paymentId, input.signature)) throw badRequest('This payment could not be verified.', 'bad_signature');
  const mine = await db.payment.findFirst({ where: { providerOrderId: input.providerOrderId, order: { userId } } });
  if (!mine) throw badRequest('This payment could not be verified.', 'bad_signature');
  const real = await payments.fetchPayment(input.paymentId);
  if (real.providerOrderId !== input.providerOrderId) throw badRequest('This payment could not be verified.', 'bad_signature');
  if (!real.captured) return { orderId: mine.orderId, confirmed: false };
  await capturePayment({ providerOrderId: input.providerOrderId, providerPaymentId: input.paymentId, amountPaise: real.amountPaise, method: real.method });
  return { orderId: mine.orderId, confirmed: true };
}

export async function handleWebhook(rawBody: Buffer, signature: string, eventId: string | undefined) {
  const event = payments.parseWebhook(rawBody, signature, eventId);
  if (!event) throw badRequest('Bad signature', 'bad_signature');
  if (await db.webhookEvent.findUnique({ where: { id: event.id } })) return;
  switch (event.type) {
    case 'payment.captured': {
      const known = event.providerOrderId && (await db.payment.findUnique({ where: { providerOrderId: event.providerOrderId } }));
      if (known) await capturePayment({ providerOrderId: event.providerOrderId!, providerPaymentId: event.providerPaymentId!, amountPaise: event.amountPaise!, method: event.method ?? '' });
      else log.warn({ event }, 'payment webhook for an unknown order');
      break;
    }
    case 'payment.failed':
      // The customer may try again on the same gateway order, so only the reason is stored.
      await db.payment.updateMany({ where: { providerOrderId: event.providerOrderId, status: 'CREATED' }, data: { failureReason: event.failureReason ?? 'Payment failed' } });
      break;
    case 'refund.processed':
    case 'refund.failed': {
      const refund = event.providerRefundId && (await db.refund.findUnique({ where: { providerRefundId: event.providerRefundId } }));
      if (refund) await finishRefund(refund.id, event.type === 'refund.processed', 'The bank rejected the refund');
      break;
    }
  }
  // Recorded only after the work succeeded, so a failed delivery is processed when the gateway retries it.
  try {
    await db.webhookEvent.create({ data: { id: event.id, provider: payments.name, type: event.type } });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
  }
}
