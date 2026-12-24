import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { api, call } from '@/api/client';
import { useAction } from '@/api/query';
import type { OrderRow } from '@/api/types';
import { date, dateTime, number, rupees } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS } from '@/lib/labels';
import { Badge } from '@/ui/badge';
import { Button, textLink } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { Facts, PageHeader, Section } from '@/ui/page';
import { Empty, QueryView } from '@/ui/states';
import { DataTable, type Column } from '@/ui/table';

const ORDERS: Column<OrderRow>[] = [
  { id: 'number', header: 'Order', lead: true, cell: (o) => <Link to={`/orders/${o.id}`} className={`inline-flex min-h-11 items-center md:min-h-0 ${textLink}`}>{o.number}</Link> },
  { id: 'placed', header: 'Placed', cell: (o) => dateTime(o.placedAt) },
  { id: 'status', header: 'Status', cell: (o) => <Badge {...ORDER_STATUS[o.status]} /> },
  { id: 'payment', header: 'Payment', cell: (o) => <>{PAYMENT_METHOD[o.paymentMethod]}{o.paymentStatus && <span className="block text-muted">{PAYMENT_STATUS[o.paymentStatus].label}</span>}</> },
  { id: 'items', header: 'Items', right: true, cell: (o) => number(o.itemCount) },
  { id: 'total', header: 'Total', right: true, cell: (o) => rupees(o.totalPaise) },
];

const contact = `inline-flex min-h-11 items-center break-all md:min-h-0 ${textLink}`;
const load = (id: string) => call(api.GET('/admin/customers/{id}', { params: { path: { id } } }));
type Detail = Awaited<ReturnType<typeof load>>;

function CustomerView({ customer: c }: { customer: Detail }) {
  const ask = useConfirm();
  const block = useAction(
    (blocked: boolean) => call(api.POST('/admin/customers/{id}/block', { params: { path: { id: c.id } }, body: { blocked } })),
    { done: (_, blocked) => (blocked ? `${c.name} is blocked` : `${c.name} can use the store again`) },
  );
  const change = async () => {
    const yes = await ask(c.blocked
      ? { title: 'Unblock this customer?', body: <p>{c.name} will be able to log in and order again.</p>, action: 'Unblock customer' }
      : { title: 'Block this customer?', body: <p>{c.name} will be logged out everywhere and will not be able to log in or order. Orders already placed stay as they are.</p>, action: 'Block customer', danger: true });
    if (yes) block.mutate(!c.blocked);
  };
  return (
    <>
      <PageHeader title={c.name} back={{ to: '/customers', label: 'All customers' }} note={c.blocked ? <Badge label="Blocked" tone="danger" /> : <Badge label="Active" tone="good" />}>
        <Button look={c.blocked ? 'outline' : 'danger-outline'} busy={block.isPending} onClick={() => void change()}>{c.blocked ? 'Unblock customer' : 'Block customer'}</Button>
      </PageHeader>
      <Section title="Details">
        <Facts items={[
          ['Email', c.email ? <a href={`mailto:${c.email}`} className={contact}>{c.email}</a> : 'Not given'],
          ['Mobile', c.phone ? <a href={`tel:${c.phone}`} className={contact}>{c.phone}</a> : 'Not given'],
          ['Joined', date(c.createdAt)],
          ['Orders', number(c.orderCount)],
          ['Spent', <>{rupees(c.spentPaise)} <span className="text-muted">without cancelled and refunded orders</span></>],
        ]} />
      </Section>
      <Section title="Order history" note={c.orderCount > c.orders.length ? `The latest ${number(c.orders.length)} of ${number(c.orderCount)} orders. Search on the Orders page to find older ones.` : undefined}>
        {c.orders.length ? <DataTable caption={`Orders from ${c.name}`} rows={c.orders} columns={ORDERS} idOf={(o) => o.id} /> : <Empty title="No orders yet" />}
      </Section>
    </>
  );
}

export default function CustomerPage() {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: ['customer', id], queryFn: () => load(id) });
  return <QueryView query={query}>{(customer) => <CustomerView key={customer.id} customer={customer} />}</QueryView>;
}
