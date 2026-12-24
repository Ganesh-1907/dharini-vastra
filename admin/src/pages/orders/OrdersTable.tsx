import { Link } from 'react-router';
import type { OrderRow } from '@/api/types';
import { dateTime, number, rupees } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS } from '@/lib/labels';
import { Badge } from '@/ui/badge';
import { textLink } from '@/ui/button';
import { DataTable, type Column } from '@/ui/table';

const COLUMNS: Column<OrderRow>[] = [
  { id: 'number', header: 'Order', lead: true, cell: (o) => <Link to={`/orders/${o.id}`} className={`${textLink} inline-flex min-h-11 items-center whitespace-nowrap md:min-h-0`}>{o.number}</Link> },
  { id: 'placed', header: 'Placed', cell: (o) => dateTime(o.placedAt) },
  { id: 'customer', header: 'Customer', cell: (o) => <>{o.customer}<span className="block text-muted">{o.city}</span></> },
  { id: 'status', header: 'Status', cell: (o) => <Badge {...ORDER_STATUS[o.status]} /> },
  { id: 'payment', header: 'Payment', cell: (o) => (o.paymentMethod !== 'NONE' && o.paymentStatus ? <>{o.paymentMethod === 'COD' ? 'Cash on delivery' : 'Online'}<span className="block text-muted">{PAYMENT_STATUS[o.paymentStatus].label}</span></> : PAYMENT_METHOD[o.paymentMethod]) },
  { id: 'items', header: 'Items', right: true, cell: (o) => number(o.itemCount) },
  { id: 'total', header: 'Total', right: true, cell: (o) => rupees(o.totalPaise) },
];

export const OrdersTable = ({ rows }: { rows: OrderRow[] }) => <DataTable caption="Orders" rows={rows} columns={COLUMNS} idOf={(o) => o.id} />;
