import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { api, call, openForPrint } from '@/api/client';
import { useAction } from '@/api/query';
import type { Order, PaymentRow } from '@/api/types';
import { dateTime, number, rupees } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, REFUND_STATUS, RETURN_STATUS, variantName } from '@/lib/labels';
import { Badge } from '@/ui/badge';
import { Button, OutLink, textLink } from '@/ui/button';
import { Field } from '@/ui/fields';
import { Facts, Notice, PageHeader, Section } from '@/ui/page';
import { Picture } from '@/ui/picture';
import { QueryView } from '@/ui/states';
import { CollectCash } from './CollectCash';
import { canRefund, RefundDialog } from './RefundDialog';
import { CancelDialog, CourierDialog, isStep, StepDialog, stepLabel, type Step } from './StepDialogs';

function PrintButtons({ order }: { order: Order }) {
  const print = useAction((file: 'invoice' | 'packing-slip') => openForPrint(`/admin/orders/${order.id}/${file}`));
  const busy = (file: string) => print.isPending && print.variables === file;
  return (
    <>
      {order.hasInvoice && <Button busy={busy('invoice')} onClick={() => print.mutate('invoice')}>Print invoice</Button>}
      <Button busy={busy('packing-slip')} onClick={() => print.mutate('packing-slip')}>Print packing slip</Button>
    </>
  );
}

function Items({ order }: { order: Order }) {
  const lines: [string, string][] = [
    ['Items', rupees(order.subtotalPaise)],
    ...(order.discountPaise ? [[order.couponCode ? `Coupon ${order.couponCode}` : 'Discount', `−${rupees(order.discountPaise)}`] as [string, string]] : []),
    ['Delivery', order.shippingPaise ? rupees(order.shippingPaise) : 'Free'],
    ...(order.codFeePaise ? [['Cash on delivery fee', rupees(order.codFeePaise)] as [string, string]] : []),
  ];
  return (
    <Section title="Items">
      <ul className="divide-y divide-line">
        {order.items.map((i) => (
          <li key={i.id} className="flex gap-4 py-3 first:pt-0">
            <Picture src={i.image} className="aspect-[4/5] w-14 shrink-0 rounded" />
            <div className="min-w-0 grow">
              {i.productId ? <Link to={`/products/${i.productId}`} className={textLink}>{i.name}</Link> : <span className="font-semibold">{i.name}</span>}
              <p>{variantName(i)}</p>
              <p className="text-muted">SKU {i.sku}</p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p>{rupees(i.totalPaise)}</p>
              <p className="text-muted">{number(i.quantity)} × {rupees(i.unitPricePaise)}</p>
            </div>
          </li>
        ))}
      </ul>
      <dl className="mt-3 ml-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-t border-line pt-3 tabular-nums">
        {lines.map(([label, value]) => <div key={label} className="contents"><dt className="text-muted">{label}</dt><dd className="text-right">{value}</dd></div>)}
        <dt className="text-base font-bold">Total</dt><dd className="text-right text-base font-bold">{rupees(order.totalPaise)}</dd>
        <dt className="text-muted">Tax included</dt><dd className="text-right text-muted">{rupees(order.taxPaise)}</dd>
      </dl>
    </Section>
  );
}

function Payments({ order }: { order: Order }) {
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const delivered = ['DELIVERED', 'RETURN_REQUESTED', 'RETURNED'].includes(order.status);
  return (
    <Section title="Payment">
      <p>{PAYMENT_METHOD[order.paymentMethod]}</p>
      <ul className="divide-y divide-line">
        {order.payments.map((p) => (
          <li key={p.id} className="space-y-2 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-base font-semibold tabular-nums">{rupees(p.amountPaise)}</span><Badge {...PAYMENT_STATUS[p.status]} /></div>
            <p className="break-all text-muted">{[p.method, p.providerPaymentId, dateTime(p.capturedAt ?? p.createdAt)].filter(Boolean).join(', ')}</p>
            {p.failureReason && <p className="text-danger">{p.failureReason}</p>}
            {p.refundedPaise > 0 && <p>{rupees(p.refundedPaise)} refunded</p>}
            <div className="flex flex-wrap gap-2">
              {p.status === 'COD_DUE' && delivered && <CollectCash paymentId={p.id} amountPaise={p.amountPaise} orderNumber={order.number} />}
              {canRefund(p) && <Button onClick={() => setRefunding(p)}>Refund</Button>}
            </div>
            {p.status === 'COD_DUE' && !delivered && <p className="text-muted">You can mark the cash as collected once the order is delivered.</p>}
          </li>
        ))}
      </ul>
      {order.refunds.length > 0 && (
        <>
          <h3 className="mt-3 font-semibold">Refunds</h3>
          <ul className="divide-y divide-line">
            {order.refunds.map((r) => (
              <li key={r.id} className="py-2">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold tabular-nums">{rupees(r.amountPaise)}</span><Badge {...REFUND_STATUS[r.status]} /></div>
                <p className="break-words text-muted">{r.reason}. {dateTime(r.createdAt)} by {r.createdBy}.{r.reference && ` Reference ${r.reference}.`}</p>
                {r.failureReason && <p className="text-danger">{r.failureReason}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      {refunding && <RefundDialog payment={refunding} onClose={() => setRefunding(null)} />}
    </Section>
  );
}

function Timeline({ order }: { order: Order }) {
  return (
    <Section title="Timeline">
      <ol className="ml-1.5 border-l-2 border-gold">
        {order.timeline.map((h, i) => (
          <li key={i} className="relative pb-4 pl-5 last:pb-0">
            <span aria-hidden="true" className="absolute top-1.5 -left-[6px] size-2.5 rounded-full bg-gold" />
            <p className="font-semibold">{ORDER_STATUS[h.status].label}</p>
            <p className="text-muted">{dateTime(h.createdAt)}, {h.actor}</p>
            {h.note && <p className="break-words">{h.note}</p>}
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Notes({ order }: { order: Order }) {
  const [body, setBody] = useState('');
  const add = useAction(() => call(api.POST('/admin/orders/{id}/notes', { params: { path: { id: order.id } }, body: { body } })), { done: 'Note added', onDone: () => setBody('') });
  const submit = (e: FormEvent) => { e.preventDefault(); if (body.trim()) add.mutate(); };
  return (
    <Section title="Internal notes" note="Only your team sees these.">
      <form onSubmit={submit} className="space-y-2">
        <Field label="New note" hideLabel>{(a) => <textarea {...a} rows={2} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="For example: called the customer about the address" className="control py-2" />}</Field>
        <Button type="submit" busy={add.isPending} disabled={!body.trim()}>Add note</Button>
      </form>
      <ul className="mt-3 divide-y divide-line">
        {order.notes.map((n) => <li key={n.id} className="py-2"><p className="break-words whitespace-pre-wrap">{n.body}</p><p className="text-muted">{n.adminName}, {dateTime(n.createdAt)}</p></li>)}
      </ul>
    </Section>
  );
}

function View({ order }: { order: Order }) {
  const [step, setStep] = useState<Step | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [courier, setCourier] = useState(false);
  const a = order.address;
  const { customer } = order;
  return (
    <>
      <PageHeader
        title={order.number} back={{ to: '/orders', label: 'All orders' }}
        note={<span className="flex flex-wrap items-center gap-2"><Badge {...ORDER_STATUS[order.status]} />{order.placedAt && `Placed ${dateTime(order.placedAt)}`}</span>}
      >
        <PrintButtons order={order} />
        {order.nextStatuses.includes('CANCELLED') && <Button look="danger-outline" onClick={() => setCancelling(true)}>Cancel order</Button>}
        {order.nextStatuses.filter(isStep).map((s) => <Button key={s} look="primary" onClick={() => setStep(s)}>{stepLabel(s)}</Button>)}
      </PageHeader>
      <div className="mb-5 space-y-3 empty:hidden">
        {order.status === 'RETURN_REQUESTED' && <Notice>The customer has asked for a return or exchange. <Link to="/returns" className="font-semibold underline underline-offset-4">Answer it on the Returns page</Link>.</Notice>}
        {order.exchangeOfId && <Notice tone="info">This is a replacement, so there is nothing to pay. <Link to={`/orders/${order.exchangeOfId}`} className="font-semibold underline underline-offset-4">Open the first order</Link></Notice>}
        {order.cancelReason && <Notice tone="info">Cancelled: {order.cancelReason}</Notice>}
      </div>
      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Items order={order} />
          {order.returns.length > 0 && (
            <Section title="Returns and exchanges">
              <ul className="divide-y divide-line">
                {order.returns.map((r) => (
                  <li key={r.id} className="py-3 first:pt-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/returns?status=${r.status}#${r.id}`} className={textLink}>{r.type === 'RETURN' ? 'Return' : 'Exchange'}</Link><Badge {...RETURN_STATUS[r.status]} />
                    </div>
                    <p>{r.reason}</p>
                    {r.adminNote && <p className="text-muted">Your reply: {r.adminNote}</p>}
                    {r.replacementOrderId && <Link to={`/orders/${r.replacementOrderId}`} className={textLink}>Open the replacement order</Link>}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Timeline order={order} />
          <Notes order={order} />
        </div>
        <div className="min-w-0">
          <Section title="Customer">
            <p><Link to={`/customers/${customer.id}`} className={textLink}>{customer.name}</Link></p>
            {customer.email && <p className="break-all">{customer.email}</p>}
            {customer.phone && <p>{customer.phone}</p>}
          </Section>
          <Section title="Deliver to">
            <address className="not-italic">
              <strong>{a.name}</strong><br />{a.line1}<br />{a.line2 && <>{a.line2}<br /></>}{a.landmark && <>Near {a.landmark}<br /></>}{a.city}, {a.state} {a.pincode}<br />
              <a href={`tel:${a.phone}`} className={`${textLink} inline-flex min-h-11 items-center md:min-h-8`}>{a.phone}</a>
            </address>
          </Section>
          {order.trackingNumber && (
            <Section title="Courier">
              <Facts items={[['Courier', order.courierName], ['Tracking number', order.trackingNumber]]} />
              {order.trackingUrl && /^https?:\/\//.test(order.trackingUrl) && <OutLink href={order.trackingUrl}>Track the parcel</OutLink>}
              {['SHIPPED', 'OUT_FOR_DELIVERY'].includes(order.status) && <Button onClick={() => setCourier(true)}>Correct details</Button>}
            </Section>
          )}
          <Payments order={order} />
        </div>
      </div>
      {step && <StepDialog order={order} step={step} onClose={() => setStep(null)} />}
      {courier && <CourierDialog order={order} onClose={() => setCourier(false)} />}
      {cancelling && <CancelDialog order={order} onClose={() => setCancelling(false)} />}
    </>
  );
}

export default function OrderPage() {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: ['order', id], queryFn: () => call(api.GET('/admin/orders/{id}', { params: { path: { id } } })) });
  return <QueryView query={query}>{(order) => <View key={order.id} order={order} />}</QueryView>;
}
