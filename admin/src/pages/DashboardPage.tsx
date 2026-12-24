import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { Link } from 'react-router';
import { api, call } from '@/api/client';
import type { Dashboard } from '@/api/types';
import { useSession } from '@/auth/session-context';
import { count, keysOf, number, rupees } from '@/lib/format';
import { ORDER_STATUS } from '@/lib/labels';
import { textLink } from '@/ui/button';
import { Icon } from '@/ui/icon';
import { PageHeader, Section } from '@/ui/page';
import { QueryView } from '@/ui/states';
import { OrdersTable } from './orders/OrdersTable';

const Charts = lazy(() => import('./DashboardCharts'));

function Setup({ setup }: { setup: Dashboard['setup'] }) {
  const { isOwner } = useSession();
  const steps = [
    { done: setup.storeConfirmed, text: 'Check the store address, phone and email', to: '/settings/store', owner: true },
    { done: setup.taxConfirmed, text: 'Confirm tax rates and GSTIN with your accountant', to: '/settings/tax', owner: true },
    { done: setup.draftPages === 0, text: setup.draftPages ? `Review ${count(setup.draftPages, 'draft page')}, such as shipping and returns` : 'Review the store pages', to: '/content/pages', owner: true },
    { done: setup.sampleProducts === 0, text: setup.sampleProducts ? `Replace ${count(setup.sampleProducts, 'sample product')} with your own. Samples cannot be ordered` : 'Replace the sample products', to: '/products?sample=true', owner: false },
  ].filter((s) => isOwner || !s.owner);
  const left = steps.filter((s) => !s.done).length;
  if (!left) return null;
  return (
    <section aria-labelledby="setup" className="mb-8 border-l-4 border-gold bg-surface px-5 py-4">
      <h2 id="setup" className="text-base font-bold">Before you open the store</h2>
      <p className="text-muted">{count(left, 'thing')} left to do</p>
      <ul className="mt-2">
        {steps.map((s) => (
          <li key={s.to} className="flex min-h-11 items-center gap-3 md:min-h-8">
            <span className={`grid size-5 shrink-0 place-items-center rounded-full border ${s.done ? 'border-good text-good' : 'border-edge'}`}>{s.done && <Icon name="check" size={13} />}</span>
            {s.done ? <span className="text-muted">{s.text}<span className="sr-only"> (done)</span></span> : <Link to={s.to} className={textLink}>{s.text}</Link>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Sales({ label, sales }: { label: string; sales: Dashboard['today'] }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd><span className="font-display text-4xl leading-tight font-semibold tabular-nums">{rupees(sales.salesPaise)}</span><span className="block text-muted">{count(sales.orders, 'order')}</span></dd>
    </div>
  );
}

function Waiting({ d }: { d: Dashboard }) {
  const jobs = [
    { n: d.statuses.find((s) => s.status === 'PLACED')?.count ?? 0, text: 'new orders to confirm', to: '/orders?status=PLACED' },
    { n: d.pendingReturns, text: 'returns in progress', to: '/returns' },
    { n: d.pendingReviews, text: 'reviews to check', to: '/reviews?status=PENDING' },
    { n: d.outCount, text: 'items out of stock', to: '/inventory?state=out' },
    { n: d.lowCount, text: 'items running low', to: '/inventory?state=low' },
  ];
  return (
    <ul>
      {jobs.map((j) => (
        <li key={j.to}>
          <Link to={j.to} className="flex min-h-11 items-center gap-3 hover:underline md:min-h-7">
            <span className={`w-9 text-right text-base font-bold tabular-nums ${j.n ? '' : 'text-muted'}`}>{number(j.n)}</span>
            <span className={j.n ? '' : 'text-muted'}>{j.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function View({ d }: { d: Dashboard }) {
  return (
    <>
      <Setup setup={d.setup} />
      <div className="grid gap-6 pb-8 md:grid-cols-[1fr_1fr_1.2fr] md:gap-10">
        <dl className="contents"><Sales label="Sales today" sales={d.today} /><Sales label="Sales this month" sales={d.month} /></dl>
        <Waiting d={d} />
      </div>
      <Suspense fallback={<div className="skeleton h-72" />}><Charts daily={d.daily} fabrics={d.fabrics} /></Suspense>
      <Section title="Recent orders" actions={<Link to="/orders" className={textLink}>See all orders</Link>}>
        {d.recent.length ? <OrdersTable rows={d.recent} /> : <p className="text-muted">Orders will appear here as soon as customers place them.</p>}
      </Section>
      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section title="Orders by status">
          <ul className="divide-y divide-line">
            {keysOf(ORDER_STATUS).map((status) => {
              const n = d.statuses.find((s) => s.status === status)?.count ?? 0;
              return (
                <li key={status}>
                  <Link to={`/orders?status=${status}`} className={`flex min-h-11 items-center justify-between hover:bg-surface md:min-h-8 ${n ? '' : 'text-muted'}`}>
                    <span>{ORDER_STATUS[status].label}</span><span className="tabular-nums">{number(n)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
        <Section title="Stock to look at" actions={<Link to="/inventory" className={textLink}>Open inventory</Link>}>
          {d.stock.length ? (
            <ul className="divide-y divide-line">
              {d.stock.map((s) => (
                <li key={s.variantId}>
                  <Link to={`/inventory?q=${encodeURIComponent(s.sku)}`} className="flex min-h-11 items-center justify-between gap-4 py-1.5 hover:bg-surface">
                    <span className="min-w-0 break-words">{s.name}<span className="block text-muted">{s.colour}, {s.sku}</span></span>
                    <span className={`shrink-0 font-semibold ${s.stock ? 'text-warn' : 'text-danger'}`}>{s.stock ? `${number(s.stock)} left` : 'Out of stock'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-muted">Everything on sale is well stocked.</p>}
        </Section>
      </div>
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
