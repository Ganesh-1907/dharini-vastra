import { randomBytes } from 'node:crypto';
import { env, isProduction } from '../env.js';
import { hmac, safeEqual } from '../lib/tokens.js';

export interface PaymentWebhook {
  id: string;
  type: 'payment.captured' | 'payment.failed' | 'refund.processed' | 'refund.failed' | 'other';
  providerOrderId?: string;
  providerPaymentId?: string;
  providerRefundId?: string;
  amountPaise?: number;
  method?: string;
  failureReason?: string;
}
export interface PaymentProvider {
  name: 'mock' | 'razorpay';
  publicKey: string;
  createOrder(amountPaise: number, receipt: string): Promise<string>;
  /** Asks the provider what really happened, after the signature has been checked. */
  fetchPayment(paymentId: string): Promise<{ providerOrderId: string; amountPaise: number; captured: boolean; method: string }>;
  refund(paymentId: string, amountPaise: number, refundId: string): Promise<{ providerRefundId: string; processed: boolean }>;
  verifyCheckout(providerOrderId: string, paymentId: string, signature: string): boolean;
  parseWebhook(rawBody: Buffer, signature: string, eventId: string | undefined): PaymentWebhook | null;
}

interface RazorpayEvent {
  event: string;
  payload: {
    payment?: { entity: { id: string; order_id: string; amount: number; method: string; error_description?: string } };
    refund?: { entity: { id: string; payment_id: string; amount: number } };
  };
}
/** Both gateways use Razorpay's signature scheme and webhook format, so test mode exercises the real path. */
export function signatureChecks(keySecret: string, webhookSecret: string) {
  return {
    verifyCheckout: (orderId: string, paymentId: string, signature: string) =>
      safeEqual(hmac(keySecret, `${orderId}|${paymentId}`), signature),
    parseWebhook(raw: Buffer, signature: string, eventId: string | undefined): PaymentWebhook | null {
      // Without a secret anyone could sign a message, so none is accepted.
      if (!webhookSecret || !safeEqual(hmac(webhookSecret, raw), signature)) return null;
      const e = JSON.parse(raw.toString('utf8')) as RazorpayEvent;
      const pay = e.payload.payment?.entity;
      const refund = e.payload.refund?.entity;
      const known = ['payment.captured', 'payment.failed', 'refund.processed', 'refund.failed'];
      return {
        id: eventId ?? hmac(webhookSecret, raw).slice(0, 40),
        type: (known.includes(e.event) ? e.event : 'other') as PaymentWebhook['type'],
        providerOrderId: pay?.order_id, providerPaymentId: pay?.id ?? refund?.payment_id, providerRefundId: refund?.id,
        amountPaise: refund?.amount ?? pay?.amount, method: pay?.method, failureReason: pay?.error_description,
      };
    },
  };
}

function razorpay(): PaymentProvider {
  const auth = 'Basic ' + Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  async function call<T>(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    const r = await fetch(`https://api.razorpay.com/v1${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: auth, 'content-type': 'application/json', ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
    const j = (await r.json().catch(() => ({}))) as T & { error?: { description?: string } };
    if (!r.ok) throw new Error(j.error?.description ?? `Razorpay returned ${r.status}`);
    return j;
  }
  return {
    name: 'razorpay',
    publicKey: env.RAZORPAY_KEY_ID,
    ...signatureChecks(env.RAZORPAY_KEY_SECRET, env.RAZORPAY_WEBHOOK_SECRET),
    createOrder: async (amount, receipt) =>
      (await call<{ id: string }>('/orders', { amount, currency: 'INR', receipt, payment: { capture: 'automatic', capture_options: { automatic_expiry_period: 15, refund_speed: 'normal' } } })).id,
    async fetchPayment(id) {
      const p = await call<{ order_id: string; amount: number; status: string; method: string }>(`/payments/${encodeURIComponent(id)}`);
      return { providerOrderId: p.order_id, amountPaise: p.amount, captured: p.status === 'captured', method: p.method };
    },
    async refund(paymentId, amount, refundId) {
      const r = await call<{ id: string; status: string }>(`/payments/${encodeURIComponent(paymentId)}/refund`,
        { amount, notes: { refundId } }, { 'X-Refund-Idempotency': refundId });
      return { providerRefundId: r.id, processed: r.status === 'processed' };
    },
  };
}

const MOCK_KEY = `mock-key-${env.USER_JWT_SECRET.slice(0, 16)}`;
const MOCK_WEBHOOK = `mock-webhook-${env.USER_JWT_SECRET.slice(0, 16)}`;
const mockPayments = new Map<string, { providerOrderId: string; amountPaise: number; captured: boolean; method: string }>();
const id = (prefix: string) => `${prefix}_mock_${randomBytes(9).toString('hex')}`;

function mock(): PaymentProvider {
  if (isProduction) throw new Error('The mock payment gateway cannot run in production.');
  return {
    name: 'mock',
    publicKey: 'test-mode',
    ...signatureChecks(MOCK_KEY, MOCK_WEBHOOK),
    createOrder: async () => id('order'),
    async fetchPayment(paymentId) {
      const p = mockPayments.get(paymentId);
      if (!p) throw new Error('Unknown test payment');
      return p;
    },
    refund: async () => ({ providerRefundId: id('rfnd'), processed: true }),
  };
}

/** Plays the part of Razorpay's payment page: returns what the browser and the webhook would receive. */
export function simulateMockPayment(providerOrderId: string, amountPaise: number, succeed: boolean, method = 'upi') {
  if (isProduction) throw new Error('Test payments are not available in production.');
  const paymentId = id('pay');
  mockPayments.set(paymentId, { providerOrderId, amountPaise, captured: succeed, method });
  const body = Buffer.from(JSON.stringify({
    event: succeed ? 'payment.captured' : 'payment.failed',
    payload: { payment: { entity: { id: paymentId, order_id: providerOrderId, amount: amountPaise, method, ...(!succeed && { error_description: 'Payment declined in test mode' }) } } },
  }));
  return {
    paymentId,
    signature: hmac(MOCK_KEY, `${providerOrderId}|${paymentId}`),
    webhook: { body, signature: hmac(MOCK_WEBHOOK, body), eventId: id('evt') },
  };
}

export const payments: PaymentProvider = env.PAYMENT_PROVIDER === 'razorpay' ? razorpay() : mock();
