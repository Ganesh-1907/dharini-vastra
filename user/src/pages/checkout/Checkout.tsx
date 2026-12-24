import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, call, client, messageOf } from '@/api/client';
import { AddressForm, AddressText } from '@/components/AddressForm';
import { LotusLoader } from '@/components/ornament';
import { Button, Empty, Failed, LinkButton, Meta, Picture, Skeleton } from '@/components/ui';
import { useCart } from '@/hooks/data';
import { arrival, choiceText, rupees } from '@/lib/format';
import { useSession } from '@/stores/session';
import { attemptFor, readAttempt, writeAttempt } from './attempt';
import { PayOrder } from './PayOrder';

type Method = 'ONLINE' | 'COD';
const STEPS = ['Address', 'Order summary', 'Payment'] as const;

export default function Checkout() {
  const user = useSession((s) => s.user)!;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { cart, lines, error, refetch, coupon } = useCart();
  const [step, setStep] = useState(0);
  const [held, setHeld] = useState(() => ({ id: readAttempt(user.id)?.orderId ?? null, autoOpen: false }));
  const [chosen, setChosen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [method, setMethod] = useState<Method>('ONLINE');
  const [placing, setPlacing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const addresses = useQuery({ queryKey: ['addresses'], queryFn: () => call(client.GET('/me/addresses')) });
  const address = addresses.data?.find((a) => a.id === chosen) ?? addresses.data?.[0];
  const basket = lines.map((l) => `${l.variantId}:${l.quantity}`).sort().join();
  const quote = useQuery({
    queryKey: ['checkout', 'quote', basket, cart?.couponCode, address?.pincode, method], enabled: !!address && lines.length > 0 && !held.id, staleTime: 0, placeholderData: (old) => old,
    queryFn: () => call(client.POST('/checkout/quote', { body: { pincode: address!.pincode, paymentMethod: method } })),
  });
  const done = useCallback((id: string) => {
    writeAttempt(null);
    void qc.invalidateQueries({ queryKey: ['cart'] });
    void qc.invalidateQueries({ queryKey: ['orders'] });
    void navigate(`/order-placed/${id}`, { replace: true });
  }, [navigate, qc]);
  const startAgain = useCallback(() => { writeAttempt(null); setHeld({ id: null, autoOpen: false }); setProblem(null); void refetch(); }, [refetch]);

  const page = (content: React.ReactNode, at = step) => (
    <div className="container-page py-10 lg:py-14">
      <Meta title="Checkout" /><h1>Checkout</h1>
      <ol className="mt-6 mb-10 grid grid-cols-3 gap-2" aria-label="Checkout steps">
        {STEPS.map((s, i) => <li key={s} aria-current={i === at ? 'step' : undefined} className={`border-t-[3px] pt-2 text-[15px] ${i <= at ? 'border-primary font-semibold' : 'border-line text-muted'}`}>
          {i < at && !held.id ? <button type="button" className="min-h-11 text-left underline underline-offset-4" onClick={() => setStep(i)}>{s}</button> : s}</li>)}
      </ol>
      {content}
    </div>
  );
  if (held.id) return page(<PayOrder orderId={held.id} autoOpen={held.autoOpen} onComplete={done} onGone={startAgain} onChange={startAgain} />, 2);
  if (error && !cart) return page(<Failed error={error} retry={() => void refetch()} />);
  if (addresses.error && !addresses.data) return page(<Failed error={addresses.error} retry={() => void addresses.refetch()} />);
  if (!cart || !addresses.data) return <LotusLoader />;
  if (!lines.length) return page(<Empty title="Your cart is empty" text="Add a saree to your cart to check out."><LinkButton to="/shop">Shop sarees</LinkButton></Empty>);
  const bad = lines.filter((l) => l.problem);
  if (bad.length) return page(<Empty title="Your cart needs a change" text={bad.map((l) => (l.problem === 'out_of_stock' ? `${l.name} is out of stock.` : `Only ${l.available} of ${l.name} left.`)).join(' ')}><LinkButton to="/cart">Update cart</LinkButton></Empty>);

  const q = quote.data;
  const d = q?.delivery;
  const serviceable = !!d?.serviceable;
  const codBlock = !q || !d ? null : !d.codAvailable ? 'Not available for this PIN code.' : q.totalPaise - q.codFeePaise + d.codFeePaise > d.codMaxPaise ? `Available for orders up to ${rupees(d.codMaxPaise)}.` : null;
  const blocked = !q || quote.isPlaceholderData || quote.isFetching || !serviceable || !!q.couponError || (method === 'COD' && !!codBlock);

  const place = async () => {
    if (!q || !address) return;
    setPlacing(true); setProblem(null);
    const send = async (again: boolean): Promise<void> => {
      const attempt = attemptFor(user.id, [basket, cart.couponCode, address.id, method, q.totalPaise].join('|'));
      const order = await call(client.POST('/orders', { body: { addressId: address.id, paymentMethod: method, idempotencyKey: attempt.key, expectedTotalPaise: q.totalPaise } }));
      if (order.checkoutState === 'COMPLETE') return done(order.id);
      if (order.checkoutState === 'EXPIRED') {
        // This key belongs to a hold that already ended, so start a new one.
        writeAttempt(null);
        if (!again) return send(true);
        throw new Error('The payment could not be started. Please try again.');
      }
      writeAttempt({ ...attempt, orderId: order.id });
      setHeld({ id: order.id, autoOpen: true });
    };
    try { await send(false); } catch (e) {
      // After a clear refusal the next try is a new attempt. After a lost connection it must stay the same one.
      if (e instanceof ApiError && e.status >= 400) writeAttempt(null);
      if (e instanceof ApiError && ['total_changed', 'out_of_stock', 'coupon_invalid', 'cod_unavailable', 'not_serviceable', 'cart_empty'].includes(e.code)) {
        const fresh = await quote.refetch();
        void refetch();
        setProblem(e.code === 'total_changed' && fresh.data ? `The total has changed from ${rupees(q.totalPaise)} to ${rupees(fresh.data.totalPaise)}. Check it and place the order again.` : e.message);
      } else setProblem(messageOf(e));
    } finally { setPlacing(false); }
  };

  const summary = (
    <aside aria-label="Amounts" className="h-fit border-t-[3px] border-gold bg-surface p-5 sm:p-7 lg:sticky lg:top-28">
      <h2 className="text-h3">Order total</h2>
      {quote.error && !q ? <p role="alert" className="mt-4 text-danger">{messageOf(quote.error)} <button type="button" className="link" onClick={() => void quote.refetch()}>Try again</button></p> : (
        <dl className="mt-4 grid gap-2.5 tabular-nums" aria-busy={quote.isFetching}>
          {([['Items', (q ?? cart.quote).subtotalPaise], ...((q ?? cart.quote).discountPaise ? [[`Coupon ${cart.couponCode ?? ''}`, -(q ?? cart.quote).discountPaise]] : []), ...(q ? [['Delivery', q.shippingPaise]] : []), ...(q?.codFeePaise ? [['Cash on delivery fee', q.codFeePaise]] : [])] as [string, number][])
            .map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt>{k}</dt><dd>{k === 'Delivery' && v === 0 ? 'Free' : v < 0 ? `−${rupees(-v)}` : rupees(v)}</dd></div>)}
          {!q && <div className="flex justify-between text-muted"><dt>Delivery</dt><dd>{address ? <Skeleton className="h-5 w-16" /> : 'Add an address'}</dd></div>}
          {q && <><div className="mt-2 flex justify-between gap-4 border-t border-line pt-4 text-xl font-bold"><dt>Total</dt><dd data-testid="checkout-total">{rupees(q.totalPaise)}</dd></div><div className="text-sm text-muted"><dt className="inline">Includes tax of </dt><dd className="inline">{rupees(q.taxPaise)}</dd></div></>}
        </dl>
      )}
      {q?.couponError && <p role="alert" className="mt-4 text-sm font-semibold text-danger">{q.couponError} <button type="button" className="link" disabled={coupon.isPending} onClick={() => coupon.mutate(null)}>Remove the coupon</button></p>}
    </aside>
  );
  const notServed = d && !d.serviceable && <p role="alert" className="mt-5 font-semibold text-danger">We do not deliver to PIN code {address?.pincode} yet. Choose another address.</p>;

  return page(
    <div className="grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-16">
      <div>
        {step === 0 && <section aria-labelledby="s-address">
          <h2 id="s-address">Where should we send it?</h2>
          {addresses.data.length > 0 && !adding ? <>
            <fieldset className="mt-6 border-t border-line"><legend className="sr-only">Choose an address</legend>
              {addresses.data.map((a) => <label key={a.id} className="flex cursor-pointer gap-4 border-b border-line py-5"><input type="radio" name="address" className="mt-1 size-5 shrink-0 accent-primary" checked={address?.id === a.id} onChange={() => setChosen(a.id)} /><AddressText address={a} /></label>)}
            </fieldset>
            {notServed}
            <div className="mt-6 flex flex-wrap gap-3"><Button disabled={!serviceable || quote.isFetching} onClick={() => setStep(1)}>Deliver here</Button><Button look="outline" onClick={() => setAdding(true)}>Add an address</Button></div>
          </> : <div className="mt-6"><AddressForm saveLabel="Save address" onCancel={adding ? () => setAdding(false) : undefined} onSaved={(a) => { setChosen(a.id); setAdding(false); }} /></div>}
        </section>}

        {step === 1 && address && <section aria-labelledby="s-summary">
          <h2 id="s-summary">Check your order</h2>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {lines.map((l) => <li key={l.variantId} className="flex gap-4 py-4">
              {l.image && <Picture url={l.image} alt="" sizes="80px" className="aspect-[3/4] w-20 bg-sunken" />}
              <div className="flex-1"><Link className="font-semibold" to={`/product/${l.slug}`}>{l.name}</Link><p className="text-sm text-muted">{choiceText(l)}</p><p className="text-sm">Quantity {l.quantity}</p></div>
              <span className="tabular-nums">{rupees(l.unitPricePaise * l.quantity)}</span></li>)}
          </ul>
          <Link className="link mt-3 inline-block py-2" to="/cart">Edit cart</Link>
          <h3 className="mt-7">Delivery</h3><div className="mt-2"><AddressText address={address} /></div>
          {d?.serviceable && <p className="mt-2">Arrives between <strong>{arrival(d.minDays, d.maxDays)}</strong></p>}
          {notServed}
          <div className="mt-7 flex flex-wrap gap-3"><Button disabled={!serviceable || !!q?.couponError} onClick={() => setStep(2)}>Continue to payment</Button><Button look="quiet" onClick={() => setStep(0)}>Change address</Button></div>
        </section>}

        {step === 2 && address && <section aria-labelledby="s-pay">
          <h2 id="s-pay">How would you like to pay?</h2>
          <fieldset className="mt-6 border-t border-line"><legend className="sr-only">Payment method</legend>
            <label className="flex cursor-pointer gap-4 border-b border-line py-5"><input type="radio" name="method" className="mt-1 size-5 shrink-0 accent-primary" checked={method === 'ONLINE'} onChange={() => { setMethod('ONLINE'); setProblem(null); }} /><span><strong>Pay online</strong><br /><span className="text-muted">UPI, card or net banking</span></span></label>
            <label className={`flex gap-4 border-b border-line py-5 ${codBlock ? 'text-muted' : 'cursor-pointer'}`}><input type="radio" name="method" className="mt-1 size-5 shrink-0 accent-primary" disabled={!!codBlock} checked={method === 'COD'} onChange={() => { setMethod('COD'); setProblem(null); }} /><span><strong>Cash on delivery</strong><br /><span className="text-muted">{codBlock ?? (d?.codFeePaise ? `Pay the courier. A fee of ${rupees(d.codFeePaise)} is added.` : 'Pay the courier when it arrives.')}</span></span></label>
          </fieldset>
          {problem && <p role="alert" className="mt-5 font-semibold text-danger">{problem}</p>}
          {method === 'ONLINE' && <p className="mt-5 text-muted">We hold your items for 15 minutes while you pay.</p>}
          <Button className="mt-6 w-full sm:w-auto" busy={placing} disabled={blocked} onClick={() => void place()}>{method === 'COD' ? 'Place order' : `Continue to pay ${q ? rupees(q.totalPaise) : ''}`}</Button>
        </section>}
      </div>
      {summary}
    </div>);
}
