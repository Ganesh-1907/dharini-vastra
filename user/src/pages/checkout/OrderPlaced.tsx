import { useQuery } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router';
import { call, client } from '@/api/client';
import { Lotus, LotusLoader } from '@/components/ornament';
import { Failed, LinkButton, Meta } from '@/components/ui';
import { choiceText, rupees } from '@/lib/format';

export default function OrderPlaced() {
  const { id = '' } = useParams();
  const { data: o, error, refetch } = useQuery({ queryKey: ['order', id], queryFn: () => call(client.GET('/orders/{id}', { params: { path: { id } } })) });
  if (error) return <Failed error={error} retry={() => void refetch()} />;
  if (!o) return <LotusLoader />;
  if (o.checkoutState !== 'COMPLETE') return <Navigate replace to="/checkout" />;
  return (
    <div className="container-page max-w-2xl py-14 text-center">
      <Meta title="Order placed" />
      <Lotus className="mx-auto w-28 text-gold" />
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
