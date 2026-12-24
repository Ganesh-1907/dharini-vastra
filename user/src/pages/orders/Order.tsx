import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { call, client, messageOf, type Schemas } from '@/api/client';
import { AddressText } from '@/components/AddressForm';
import { LotusLoader } from '@/components/ornament';
import { Button, Failed, Meta } from '@/components/ui';
import { choiceText, date, rupees } from '@/lib/format';
import { useUi } from '@/stores/ui';
import { CancelSheet, ReturnSheet, ReviewSheet } from './actions';
import { saveInvoice } from './invoice';
import { Courier, Thumb, Timeline } from './parts';
import { useReorder } from './useReorder';

const RETURN_STATUS: Record<string, string> = { REQUESTED: 'We are looking at your request.', APPROVED: 'Approved. Please keep the items ready to send back.', REJECTED: 'We could not accept this request.', RECEIVED: 'We have received the items.', COMPLETED: 'Finished.' };
const REFUND_STATUS: Record<string, string> = { PENDING: 'On its way to you', PROCESSED: 'Paid', FAILED: 'Delayed, the store is looking into it' };
const PAID_BY: Record<string, string> = { ONLINE: 'Paid online', COD: 'Cash on delivery', NONE: 'No payment, this is an exchange' };

export default function Order() {
  const { id = '' } = useParams();
  const [sheet, setSheet] = useState<'cancel' | 'return' | Schemas['OrderItem'] | null>(null);
  const toast = useUi((s) => s.toast);
  const reorder = useReorder();
  const { data: o, error, refetch } = useQuery({ queryKey: ['order', id], queryFn: () => call(client.GET('/orders/{id}', { params: { path: { id } } })), refetchInterval: 30_000, refetchOnWindowFocus: 'always' });
  const invoice = useMutation({ mutationFn: () => saveInvoice(id, o?.number ?? ''), onError: (e) => toast(messageOf(e), { tone: 'error' }) });
  if (error && !o) return <Failed error={error} retry={() => void refetch()} />;
  if (!o) return <LotusLoader />;
  if (o.checkoutState !== 'COMPLETE') return <Navigate replace to="/checkout" />;
  const close = () => setSheet(null);
  const amounts: [string, number][] = [['Items', o.subtotalPaise], ...(o.discountPaise ? [[`Coupon ${o.couponCode ?? ''}`, -o.discountPaise] as [string, number]] : []), ['Delivery', o.shippingPaise], ...(o.codFeePaise ? [['Cash on delivery fee', o.codFeePaise] as [string, number]] : [])];
  return (
    <div className="container-page py-10">
      <Meta title={`Order ${o.number}`} />
      <Link to="/account/orders" className="link">My orders</Link>
      <h1 className="mt-3 text-h2 tabular-nums">Order {o.number}</h1>
      <p className="mt-2 text-muted">Placed on {date(o.placedAt!)}{o.exchangeOfId && <>, exchange for <Link className="link" to={`/account/orders/${o.exchangeOfId}`}>an earlier order</Link></>}</p>
      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_1.2fr] lg:gap-20">
        <section aria-labelledby="o-progress">
          <h2 id="o-progress" className="text-h3">Progress</h2>
          <div className="mt-6" aria-live="polite"><Timeline status={o.status} history={o.history} /></div>
          <div className="mt-8"><Courier order={o} /></div>
          {o.returns.map((r) => <div key={r.id} className="mt-6 border-l-[3px] border-gold bg-surface p-5"><p className="font-semibold">{r.type === 'RETURN' ? 'Return' : 'Exchange'}, asked for on {date(r.createdAt)}</p><p>{RETURN_STATUS[r.status] ?? r.status}</p>{r.adminNote && <p className="mt-1">From the store: {r.adminNote}</p>}{r.replacementOrderId && <Link className="link inline-block py-2" to={`/account/orders/${r.replacementOrderId}`}>See the replacement order</Link>}</div>)}
          {o.refunds.length > 0 && <div className="mt-6"><h3>Refunds</h3><ul className="mt-2 divide-y divide-line border-y border-line">{o.refunds.map((r) => <li key={r.id} className="flex justify-between gap-4 py-3"><span>{REFUND_STATUS[r.status] ?? r.status}<span className="block text-sm text-muted">{date(r.createdAt)}</span></span><strong className="tabular-nums">{rupees(r.amountPaise)}</strong></li>)}</ul><p className="mt-2 text-sm text-muted">Banks usually take a few working days to show a refund.</p></div>}
        </section>
        <div>
          <section aria-labelledby="o-items"><h2 id="o-items" className="text-h3">Items</h2>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {o.items.map((i) => <li key={i.id} className="flex gap-4 py-4"><Thumb image={i.image} className="w-20" />
                <div className="min-w-0 flex-1">{i.slug ? <Link className="font-semibold" to={`/product/${i.slug}`}>{i.name}</Link> : <span className="font-semibold">{i.name}</span>}<p className="text-sm text-muted">{choiceText(i)}</p><p className="text-sm">Quantity {i.quantity}</p>
                  {i.review ? <p className="mt-1 text-sm text-muted">You gave it {i.review.rating} out of 5{i.review.status === 'PENDING' && ', waiting for the store to check'}</p> : o.deliveredAt && i.productId && <button type="button" className="link min-h-11" onClick={() => setSheet(i)}>Write a review</button>}</div>
                <span className="tabular-nums">{rupees(i.unitPricePaise * i.quantity)}</span></li>)}
            </ul>
            <dl className="mt-4 grid gap-2 tabular-nums">{amounts.map(([k, v]) => <div key={k} className="flex justify-between"><dt>{k}</dt><dd>{v < 0 ? `−${rupees(-v)}` : k === 'Delivery' && !v ? 'Free' : rupees(v)}</dd></div>)}
              <div className="flex justify-between border-t border-line pt-3 text-lg font-bold"><dt>Total</dt><dd>{rupees(o.totalPaise)}</dd></div></dl>
            <p className="mt-1 text-sm text-muted">Includes tax of {rupees(o.taxPaise)}. {PAID_BY[o.paymentMethod]}.</p>
          </section>
          <section className="mt-8"><h2 className="text-h3">Delivered to</h2><div className="mt-3"><AddressText address={o.address} /></div></section>
          <div className="mt-8 flex flex-wrap gap-3">
            {o.hasInvoice && <Button look="outline" busy={invoice.isPending} onClick={() => invoice.mutate()}>Download invoice</Button>}
            <Button look="outline" busy={reorder.isPending} onClick={() => reorder.mutate(o.id)}>Order again</Button>
            {o.returnUntil && <Button look="outline" onClick={() => setSheet('return')}>{o.exchangeEnabled ? 'Return or exchange' : 'Return items'}</Button>}
            {o.canCancel && <Button look="quiet" onClick={() => setSheet('cancel')}>Cancel order</Button>}
          </div>
          {!o.hasInvoice && o.status === 'PLACED' && <p className="mt-3 text-sm text-muted">Your invoice is ready once the store confirms the order.</p>}
          {o.returnUntil && <p className="mt-3 text-sm text-muted">You can ask for a return until {date(o.returnUntil)}.</p>}
        </div>
      </div>
      {sheet === 'cancel' && <CancelSheet order={o} onClose={close} />}
      {sheet === 'return' && <ReturnSheet order={o} onClose={close} />}
      {sheet && typeof sheet === 'object' && <ReviewSheet item={sheet} orderId={o.id} onClose={close} />}
    </div>
  );
}
