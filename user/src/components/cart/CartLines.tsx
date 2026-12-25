import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { messageOf, type Schemas } from '@/api/client';
import { Button, Icon, Input, Picture, Price } from '@/components/ui';
import { useCart } from '@/hooks/data';
import { choiceText, rupees } from '@/lib/format';

type Line = Schemas['CartLine'];

/** Minus, number, plus. The largest number comes from real stock. */
export function Stepper({ value, max, onChange, label, busy, small }: { value: number; max: number; onChange: (n: number) => void; label: string; busy?: boolean; small?: boolean }) {
  const side = `grid ${small ? 'size-11' : 'size-12'} place-items-center disabled:opacity-35`;
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded-sm border border-muted/60">
      <button type="button" aria-label="One less" className={side} disabled={busy || value <= 1} onClick={() => onChange(value - 1)}><Icon name="minus" className="size-4" /></button>
      <output aria-live="polite" className="min-w-7 text-center font-semibold tabular-nums">{value}</output>
      <button type="button" aria-label="One more" className={side} disabled={busy || value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" className="size-4" /></button>
    </div>
  );
}

const textButton = 'min-h-11 text-sm font-semibold text-accent underline decoration-1 underline-offset-4 hover:decoration-2 disabled:opacity-50';

function Row({ line, compact, cart }: { line: Line; compact?: boolean; cart: ReturnType<typeof useCart> }) {
  const { update, remove } = cart;
  const busy = (update.isPending && update.variables.variantId === line.variantId) || (remove.isPending && remove.variables === line.variantId);
  const out = line.problem === 'out_of_stock';
  const to = `/product/${line.slug}?v=${line.variantId}`;
  return (
    <li className={`flex gap-4 border-b border-line py-5 transition-opacity ${busy ? 'opacity-60' : ''}`}>
      <Link to={to} className={`block shrink-0 self-start bg-sunken ${compact ? 'w-20' : 'w-24 sm:w-32'}`}>
        {line.image ? <Picture url={line.image} alt={line.name} sizes="130px" className={`aspect-[3/4] w-full ${out ? 'opacity-60' : ''}`} /> : <span className="block aspect-[3/4]" />}
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={to} className="leading-snug font-semibold hover:underline">{line.name}</Link>
        <p className="text-sm text-muted">{choiceText(line)}</p>
        <div className="mt-1"><Price price={line.unitPricePaise} mrp={line.unitMrpPaise} /></div>
        {line.isSample && <p className="mt-1 text-sm font-semibold">Sample item. It will not be delivered.</p>}
        {out && <p className="mt-1 text-sm font-semibold text-danger">Out of stock. {line.saved ? 'Open the item to ask for an alert.' : 'Remove it or save it for later to check out.'}</p>}
        {line.problem === 'not_enough' && !line.saved && (
          <p className="mt-1 text-sm font-semibold text-danger">
            Only {line.available} left.{' '}
            <button type="button" className={textButton} disabled={busy} onClick={() => update.mutate({ variantId: line.variantId, quantity: line.maxQuantity })}>Change to {line.maxQuantity}</button>
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
          {line.saved
            ? <button type="button" className={textButton} disabled={busy || out} onClick={() => update.mutate({ variantId: line.variantId, saved: false, quantity: Math.max(1, Math.min(line.quantity, line.maxQuantity)) })}>Move to cart</button>
            : <>
              {!out && <Stepper small value={line.quantity} max={line.maxQuantity} busy={busy} label={`Quantity of ${line.name}`} onChange={(quantity) => update.mutate({ variantId: line.variantId, quantity })} />}
              <button type="button" className={textButton} disabled={busy} onClick={() => update.mutate({ variantId: line.variantId, saved: true })}>Save for later</button>
            </>}
          <button type="button" className={textButton} disabled={busy} onClick={() => remove.mutate(line.variantId)}>Remove<span className="sr-only"> {line.name}</span></button>
        </div>
      </div>
      {!compact && !line.saved && !out && <p className="hidden font-bold tabular-nums sm:block"><span className="sr-only">Total for this item </span>{rupees(line.unitPricePaise * line.quantity)}</p>}
    </li>
  );
}
/** Items being bought. The full cart page also lists what was saved for later. */
export function CartLines({ compact }: { compact?: boolean }) {
  const cart = useCart();
  return <ul className="border-t border-line">{cart.lines.map((l) => <Row key={l.variantId} line={l} compact={compact} cart={cart} />)}</ul>;
}
export function SavedLines() {
  const cart = useCart();
  if (!cart.saved.length) return null;
  return <section className="mt-14"><h2 className="text-h3">Saved for later</h2><ul className="mt-4 border-t border-line">{cart.saved.map((l) => <Row key={l.variantId} line={l} cart={cart} />)}</ul></section>;
}

function CouponBox({ code, problem }: { code: string | null; problem: string | null }) {
  const { coupon } = useCart();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const change = (value: string | null) => { setError(''); coupon.mutate(value, { onSuccess: () => setText(''), onError: (e) => setError(messageOf(e)) }); };
  if (code) return (
    <div className="border-y border-line py-3">
      <div className="flex items-center justify-between gap-4">
        <p>{problem ? 'Coupon' : 'Coupon applied:'} <strong>{code}</strong></p>
        <button type="button" className={textButton} disabled={coupon.isPending} onClick={() => change(null)}>Remove<span className="sr-only"> coupon</span></button>
      </div>
      {(problem || error) && <p role="alert" className="text-sm font-semibold text-danger">{problem || error}</p>}
    </div>
  );
  const submit = (e: FormEvent) => { e.preventDefault(); if (text.trim()) change(text.trim()); else setError('Enter a coupon code.'); };
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-[1fr_auto] items-start gap-2">
      <Input label="Coupon code" placeholder="Enter your code" value={text} onChange={(e) => { setText(e.target.value); setError(''); }} error={error} autoComplete="off" autoCapitalize="characters" maxLength={20} className="uppercase" />
      <Button type="submit" look="outline" busy={coupon.isPending} className="mt-[30px]">Apply</Button>
    </form>
  );
}
const Amount = ({ label, value, strong, good }: { label: string; value: string; strong?: boolean; good?: boolean }) => (
  <div className={`flex justify-between gap-4 ${strong ? 'border-t border-line pt-3 text-lg font-bold' : ''} ${good ? 'text-success' : ''}`}><dt>{label}</dt><dd className="tabular-nums">{value}</dd></div>
);
/** All amounts come from the server; nothing is worked out here except how far free delivery is. */
export function CartTotals({ compact }: { compact?: boolean }) {
  const { cart } = useCart();
  if (!cart) return null;
  const q = cart.quote;
  const spent = q.subtotalPaise - q.discountPaise;
  const left = q.freeAbovePaise === null ? 0 : q.freeAbovePaise - spent;
  const saved = Math.max(0, q.mrpTotalPaise - q.subtotalPaise) + q.discountPaise;
  return (
    <div className="space-y-4">
      {q.freeAbovePaise !== null && q.freeAbovePaise > 0 && spent > 0 && (
        <div>
          <p className="text-[15px]">{left > 0 ? <>Add <strong>{rupees(left)}</strong> more for free delivery.</> : 'Your order has free delivery.'}</p>
          <div className="mt-2 h-1 overflow-hidden bg-line" aria-hidden="true"><div className="h-full origin-left bg-gold transition-transform duration-500" style={{ transform: `scaleX(${Math.min(1, spent / q.freeAbovePaise)})` }} /></div>
        </div>
      )}
      <CouponBox code={cart.couponCode} problem={q.couponError} />
      <dl className="space-y-2 text-[15px]">
        {!compact && q.mrpTotalPaise > q.subtotalPaise && <><Amount label="Total MRP" value={rupees(q.mrpTotalPaise)} /><Amount good label="Discount on MRP" value={`−${rupees(q.mrpTotalPaise - q.subtotalPaise)}`} /></>}
        <Amount label="Subtotal" value={rupees(q.subtotalPaise)} />
        {q.discountPaise > 0 && <Amount good label="Coupon discount" value={`−${rupees(q.discountPaise)}`} />}
        <Amount label="Delivery" value={q.shippingPaise ? rupees(q.shippingPaise) : 'Free'} />
        <Amount strong label="Total" value={rupees(q.totalPaise)} />
      </dl>
      <p className="text-sm text-muted">Includes {rupees(q.taxPaise)} GST.{q.shippingPaise > 0 && ' Delivery is confirmed when you choose an address.'}</p>
      {saved > 0 && <p className="text-[15px] font-semibold text-success">You save {rupees(saved)} on this order.</p>}
    </div>
  );
}
