import type { Schemas } from '@/api/client';
import { isNative } from '@/native';

interface Paid { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface Failure { error?: { description?: string } }
interface Instance { open: () => void; on: (event: 'payment.failed', fn: (r: Failure) => void) => void }
type Constructor = new (options: Record<string, unknown>) => Instance;
const SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let loading: Promise<Constructor> | null = null;

/** Loaded only when a customer pays and the store uses Razorpay. A failed load can be tried again. */
function load(): Promise<Constructor> {
  loading ??= new Promise<Constructor>((resolve, reject) => {
    const s = document.createElement('script');
    const fail = () => { loading = null; s.remove(); reject(new Error('The payment page could not be opened. Check your internet connection and try again.')); };
    s.src = SRC;
    s.onload = () => { const R = (window as unknown as { Razorpay?: Constructor }).Razorpay; if (R) resolve(R); else fail(); };
    s.onerror = fail;
    document.head.append(s);
  });
  return loading;
}
export type Outcome = { type: 'paid'; providerOrderId: string; paymentId: string; signature: string } | { type: 'closed'; reason: string | null };

/** Opens Razorpay and waits. Inside the phone app the same page runs in the app's own web view. */
export async function payWithRazorpay(session: Schemas['PaymentSession'], label: string): Promise<Outcome> {
  const Razorpay = await load();
  return new Promise((resolve) => {
    let reason: string | null = null;
    const css = getComputedStyle(document.documentElement);
    const left = session.reservedUntil ? Math.floor((new Date(session.reservedUntil).getTime() - Date.now()) / 1000) : 900;
    const r = new Razorpay({
      key: session.publicKey, order_id: session.providerOrderId, amount: session.amountPaise, currency: 'INR', name: 'Dharini Vastra', description: label,
      prefill: { name: session.customer.name, email: session.customer.email ?? undefined, contact: session.customer.phone ?? undefined },
      theme: { color: css.getPropertyValue('--c-primary').trim() },
      timeout: Math.max(60, left), webview_intent: isNative,
      handler: (p: Paid) => resolve({ type: 'paid', providerOrderId: p.razorpay_order_id, paymentId: p.razorpay_payment_id, signature: p.razorpay_signature }),
      modal: { ondismiss: () => resolve({ type: 'closed', reason }) },
    });
    // The customer can try another method inside the same window, so this only remembers why.
    r.on('payment.failed', (f) => { reason = f.error?.description ?? 'The payment did not go through.'; });
    r.open();
  });
}
