import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, call, client, messageOf, type Schemas } from '@/api/client';
import { Button, Empty, Failed, LinkButton, Sheet } from '@/components/ui';
import { LotusLoader } from '@/components/ornament';
import { useNow } from '@/hooks/useNow';
import { choiceText, rupees } from '@/lib/format';
import { payWithRazorpay } from './razorpay';

type Session = Schemas['PaymentSession'];
interface Props { orderId: string; autoOpen: boolean; onComplete: (id: string) => void; onGone: () => void; onChange: () => void }

/** Pays for an order whose items are on hold. The server decides when it is paid; this only asks. */
export function PayOrder({ orderId, autoOpen, onComplete, onGone, onChange }: Props) {
  const qc = useQueryClient();
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState<'open' | 'cancel' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [test, setTest] = useState<Session | null>(null);
  const order = useQuery({
    queryKey: ['order', orderId], staleTime: 0, queryFn: () => call(client.GET('/orders/{id}', { params: { path: { id: orderId } } })),
    // A bank app or another tab may finish the payment while this page only waits.
    refetchInterval: (q) => (q.state.data?.checkoutState === 'COMPLETE' ? false : checking ? 2500 : q.state.data?.checkoutState === 'EXPIRED' ? false : 6000),
  });
  const { refetch } = order;
  const state = order.data?.checkoutState;
  const until = order.data?.reservedUntil;
  const now = useNow(state === 'PENDING');
  const left = until ? Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000)) : null;

  useEffect(() => { if (state === 'COMPLETE') onComplete(orderId); }, [state, orderId, onComplete]);

  const confirm = useCallback(async (paid: { providerOrderId: string; paymentId: string; signature: string }) => {
    setChecking(true); setProblem(null);
    try { await call(client.POST('/payments/verify', { body: paid })); } catch (e) {
      // The gateway also tells the server directly, so a lost answer here is not a lost payment.
      if (!(e instanceof ApiError && (e.status === 0 || e.status >= 500))) { setChecking(false); setProblem(messageOf(e)); }
    }
    await refetch();
  }, [refetch]);

  const open = useCallback(async () => {
    setBusy('open'); setProblem(null);
    try {
      const session = await call(client.POST('/orders/{id}/payment', { params: { path: { id: orderId } } }));
      if (session.provider === 'mock') return setTest(session);
      const result = await payWithRazorpay(session, 'Your saree order');
      if (result.type === 'paid') await confirm(result);
      else { setProblem(result.reason ?? 'You closed the payment page. Your items are still held for you.'); await refetch(); }
    } catch (e) { setProblem(messageOf(e)); await refetch(); } finally { setBusy(null); }
  }, [orderId, confirm, refetch]);

  const opened = useRef(false);
  useEffect(() => {
    if (!autoOpen || opened.current || state !== 'PENDING') return;
    opened.current = true;
    const t = setTimeout(() => void open(), 0);
    return () => clearTimeout(t);
  }, [autoOpen, state, open]);

  const release = async () => {
    setBusy('cancel');
    try {
      await call(client.POST('/orders/{id}/release', { params: { path: { id: orderId } } }));
      const fresh = await refetch();
      if (fresh.data?.checkoutState === 'COMPLETE') return;
      void qc.invalidateQueries({ queryKey: ['cart'] });
      onChange();
    } catch (e) { setProblem(messageOf(e)); } finally { setBusy(null); }
  };

  if (order.error && !order.data) {
    if (order.error instanceof ApiError && order.error.status === 404) return <Empty title="This checkout is no longer open" text="Your cart is still here."><Button onClick={onGone}>Check out again</Button></Empty>;
    return <Failed error={order.error} retry={() => void refetch()} />;
  }
  if (!order.data || state === 'COMPLETE') return <LotusLoader label="Checking your payment" />;
  const o = order.data;
  if (state === 'EXPIRED' || (left === 0 && !checking)) {
    const paid = ['CAPTURED', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(o.paymentStatus ?? '');
    return paid
      ? <Empty title="Your payment is being refunded" text={`An item sold out before your payment of ${rupees(o.totalPaise)} reached us. The full amount goes back to the account you paid from.`}><LinkButton to="/shop">See other sarees</LinkButton></Empty>
      : <Empty title="The time to pay has ended" text="We held your items for 15 minutes and have now released them. If money left your account, we will confirm the order or refund you automatically."><Button onClick={() => { void qc.invalidateQueries({ queryKey: ['cart'] }); onGone(); }}>Check out again</Button><Button look="outline" onClick={() => void refetch()}>Check again</Button></Empty>;
  }
  return (
    <section aria-labelledby="pay-title" className="max-w-2xl">
      <h2 id="pay-title">Pay {rupees(o.totalPaise)}</h2>
      {left !== null && <p className="mt-3 text-lg">Your items are held for <strong className="tabular-nums" role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</strong></p>}
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {o.items.map((i) => <li key={i.id} className="flex justify-between gap-4 py-3"><span>{i.name}<br /><span className="text-sm text-muted">{choiceText(i)}, quantity {i.quantity}</span></span><span className="tabular-nums">{rupees(i.unitPricePaise * i.quantity)}</span></li>)}
      </ul>
      {checking && <p role="status" className="mt-5 bg-sunken p-4"><strong>Checking your payment.</strong> This can take a minute. You can leave this page; we will keep the order for you if the payment went through.</p>}
      {problem && <p role="alert" className="mt-5 font-semibold text-danger">{problem}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        {!checking && <Button busy={busy === 'open'} disabled={busy !== null} onClick={() => void open()}>{problem ? 'Try the payment again' : 'Pay now'}</Button>}
        {checking && <Button look="outline" onClick={() => { setChecking(false); void refetch(); }}>I did not pay</Button>}
        {!checking && <Button look="quiet" busy={busy === 'cancel'} disabled={busy !== null} onClick={() => void release()}>Change address or payment</Button>}
      </div>
      <TestGateway session={test} onClose={(reason) => { setTest(null); setProblem(reason ?? 'You closed the payment page. Your items are still held for you.'); }} onPaid={(p) => { setTest(null); void confirm(p); }} />
    </section>
  );
}

const METHODS = [['upi', 'UPI'], ['card', 'Card'], ['netbanking', 'Net banking']] as const;
/** Stands in for the payment page when no Razorpay keys are set. The server refuses it in production. */
function TestGateway({ session, onClose, onPaid }: { session: Session | null; onClose: (reason: string | null) => void; onPaid: (p: { providerOrderId: string; paymentId: string; signature: string }) => void }) {
  const [method, setMethod] = useState<(typeof METHODS)[number][0]>('upi');
  const [busy, setBusy] = useState<'pay' | 'fail' | null>(null);
  const act = async (succeed: boolean) => {
    if (!session) return;
    setBusy(succeed ? 'pay' : 'fail');
    try {
      const r = await call(client.POST('/payments/test-pay', { body: { providerOrderId: session.providerOrderId, succeed, method } }));
      onPaid({ providerOrderId: session.providerOrderId, ...r });
    } catch (e) { onClose(messageOf(e)); } finally { setBusy(null); }
  };
  return (
    <Sheet open={!!session} side="center" title="Test payment" onClose={() => { if (!busy) onClose(null); }}>
      {session && <>
        <p className="border border-dashed border-gold bg-sunken p-4"><strong>Test mode.</strong> No real money moves. This page takes the place of Razorpay until the store adds its keys.</p>
        <p className="mt-5 text-3xl font-bold tabular-nums">{rupees(session.amountPaise)}</p>
        <fieldset className="mt-5"><legend className="font-semibold">Pay with</legend>
          {METHODS.map(([id, label]) => <label key={id} className="flex min-h-12 items-center gap-3 border-b border-line"><input type="radio" name="test-method" className="size-5 accent-primary" checked={method === id} onChange={() => setMethod(id)} />{label}</label>)}
        </fieldset>
        <div className="mt-6 flex flex-wrap gap-3"><Button busy={busy === 'pay'} disabled={busy !== null} onClick={() => void act(true)}>Complete test payment</Button><Button look="outline" busy={busy === 'fail'} disabled={busy !== null} onClick={() => void act(false)}>Make it fail</Button></div>
      </>}
    </Sheet>
  );
}
