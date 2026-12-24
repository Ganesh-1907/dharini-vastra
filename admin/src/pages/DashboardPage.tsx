import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { Link } from 'react-router';
import { api, call } from '@/api/client';
import type { Dashboard } from '@/api/types';
import { count, number, rupees } from '@/lib/format';
import { textLink } from '@/ui/button';
import { PageHeader, Section } from '@/ui/page';
import { QueryView } from '@/ui/states';
import { OrdersTable } from './orders/OrdersTable';

const Charts = lazy(() => import('./DashboardCharts'));

function Tile({ label, value, note, to }: { label: string; value: string; note: string; to: string }) {
  return (
    <li>
      <Link to={to} className="panel block h-full p-4 hover:border-gold">
        <span className="block text-muted">{label}</span>
        <span className="block text-xl leading-snug font-semibold tracking-tight break-words md:text-2xl">{value}</span>
        <span className="block text-muted">{note}</span>
      </Link>
    </li>
  );
}

function Tiles({ d }: { d: Dashboard }) {
  const sold = (label: string, s: Dashboard['today']) => ({ label, value: rupees(s.salesPaise), note: count(s.orders, 'order'), to: '/orders' });
  const { total, published, samples } = d.products;
  const tiles = [
    { label: 'Products', value: number(total), note: `${number(published)} published${samples ? `, ${count(samples, 'sample')}` : ''}`, to: '/products' },
    { label: 'Orders', value: number(d.allTime.orders), note: 'All time', to: '/orders' },
    { label: 'Revenue', value: rupees(d.allTime.salesPaise), note: 'All time, after refunds', to: '/payments' },
    sold('Today', d.today), sold('This week', d.week), sold('This month', d.month),
  ];
  return <ul className="mb-5 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 2xl:grid-cols-6">{tiles.map((t) => <Tile key={t.label} {...t} />)}</ul>;
}

function View({ d }: { d: Dashboard }) {
  return (
    <>
      <Tiles d={d} />
      <Suspense fallback={<div className="skeleton mb-5 h-96" />}><Charts trend={d.trend} products={d.products} fabrics={d.fabrics} /></Suspense>
      <Section title="Recent orders" actions={<Link to="/orders" className={textLink}>See all orders</Link>}>
        {d.recent.length ? <OrdersTable rows={d.recent} /> : <p className="text-muted">Orders will appear here as soon as customers place them.</p>}
      </Section>
    </>
  );
}

export default function DashboardPage() {
  const query = useQuery({ queryKey: ['dashboard'], queryFn: () => call(api.GET('/admin/dashboard')), refetchInterval: 120_000 });
  return (
    <>
      <PageHeader title="Dashboard" />
      <QueryView query={query}>{(d) => <View d={d} />}</QueryView>
    </>
  );
}
