import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Navigate, useParams } from 'react-router';
import { call, client } from '@/api/client';
import { LotusLoader } from '@/components/ornament';
import { Failed, LinkButton, Meta } from '@/components/ui';
import { choiceText, rupees } from '@/lib/format';

const PETALS = ['M-6 8C-17 9-25 2-27-8C-17-8-9-2-6 8Z', 'M6 8C17 9 25 2 27-8C17-8 9-2 6 8Z', 'M-4 6C-14 1-18-8-16-18C-7-15-3-6-4 6Z', 'M4 6C14 1 18-8 16-18C7-15 3-6 4 6Z', 'M0-24C7-13 7-3 0 6C-7-3-7-13 0-24Z'];
/** The lotus opens from the middle, then a few gold drops rise from it. */
function Bloom() {
  return (
    <svg viewBox="-40 -40 80 64" className="mx-auto w-48 text-gold" fill="currentColor" aria-hidden="true">
      {[...PETALS].reverse().map((d, i) => <motion.path key={d} d={d} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15 + i * 0.13, duration: 0.8 }} style={{ transformBox: 'view-box', transformOrigin: '50% 72%' }} />)}
      <motion.path d="M-9 11C-4 9 4 9 9 11C4 15-4 15-9 11Z" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
      {[-26, -13, 0, 13, 26].map((x, i) => <motion.circle key={x} cx={x} cy={-20 - (i % 2) * 6} r="1.1" initial={{ y: 22, opacity: 0 }} animate={{ y: -8, opacity: [0, 1, 0] }} transition={{ delay: 0.9 + i * 0.12, duration: 1.4 }} />)}
    </svg>
  );
}
export default function OrderPlaced() {
  const { id = '' } = useParams();
  const { data: o, error, refetch } = useQuery({ queryKey: ['order', id], queryFn: () => call(client.GET('/orders/{id}', { params: { path: { id } } })) });
  if (error) return <Failed error={error} retry={() => void refetch()} />;
  if (!o) return <LotusLoader />;
  if (o.checkoutState !== 'COMPLETE') return <Navigate replace to="/checkout" />;
  return (
    <div className="container-page max-w-2xl py-14 text-center">
      <Meta title="Order placed" />
      <Bloom />
      <h1 className="mt-8">Thank you, your order is placed</h1>
      <p className="mt-4 text-lg">Order number <strong className="tabular-nums" data-testid="order-number">{o.number}</strong></p>
      <p className="mt-2 text-muted">{o.paymentMethod === 'COD' ? `Please keep ${rupees(o.totalPaise)} ready for the courier.` : `We have received your payment of ${rupees(o.totalPaise)}.`}</p>
      <ul className="mt-8 divide-y divide-line border-y border-line text-left">{o.items.map((i) => <li key={i.id} className="flex justify-between gap-4 py-3"><span>{i.name}<br /><span className="text-sm text-muted">{choiceText(i)}</span></span><span>× {i.quantity}</span></li>)}</ul>
      <h2 className="mt-10 text-h3">What happens next</h2>
      <p className="mt-2 text-muted">We check and pack your order, then hand it to the courier. You will get a message at every step, and you can cancel until it is dispatched.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3"><LinkButton to={`/account/orders/${o.id}`}>Track this order</LinkButton><LinkButton look="outline" to="/shop">Keep shopping</LinkButton></div>
    </div>
  );
}
