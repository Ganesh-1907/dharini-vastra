import { useInfiniteQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { call, client } from '@/api/client';
import { Button, Empty, Failed, LinkButton, Meta, Skeleton } from '@/components/ui';
import { date, rupees, STATUS } from '@/lib/format';
import { Thumb } from './parts';
import { useReorder } from './useReorder';

const TABS = [['', 'All'], ['current', 'In progress'], ['past', 'Past']] as const;
export default function Orders() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('show');
  const group = raw === 'current' || raw === 'past' ? raw : undefined;
  const reorder = useReorder();
  const q = useInfiniteQuery({
    queryKey: ['orders', group ?? 'all'], initialPageParam: 1,
    queryFn: ({ pageParam }) => call(client.GET('/orders', { params: { query: { page: pageParam, pageSize: 10, group } } })),
    getNextPageParam: (p) => (p.page * p.pageSize < p.total ? p.page + 1 : undefined),
  });
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <div className="container-page max-w-4xl py-10">
      <Meta title="My orders" />
      <Link to="/account" className="link">My account</Link><h1 className="mt-3">My orders</h1>
      <div role="group" aria-label="Show orders" className="mt-6 flex gap-6 border-b border-line">
        {TABS.map(([id, label]) => <button key={label} type="button" aria-pressed={(group ?? '') === id} onClick={() => setParams(id ? { show: id } : {}, { replace: true })} className="-mb-px min-h-12 border-b-[3px] border-transparent aria-pressed:border-primary aria-pressed:font-bold">{label}</button>)}
      </div>
      {q.error && !rows.length ? <Failed error={q.error} retry={() => void q.refetch()} /> : q.isPending ? <div className="mt-6 grid gap-4">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-32" />)}</div>
        : !rows.length ? <Empty title={group === 'current' ? 'Nothing on its way' : 'No orders yet'} text={group === 'current' ? 'Orders in progress appear here.' : 'When you buy a saree, you can follow it here.'}><LinkButton to="/shop">Shop sarees</LinkButton></Empty> : (
          <ul className="divide-y divide-line">
            {rows.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-6">
                <Link to={`/account/orders/${o.id}`} className="flex min-w-0 flex-1 basis-72 gap-4">
                  <Thumb image={o.items[0]?.image ?? null} className="w-20" />
                  <span className="min-w-0"><strong className="text-lg">{STATUS[o.status]}</strong><span className="block truncate">{o.items[0]?.name}{o.items.length > 1 && ` and ${o.items.length - 1} more`}</span><span className="block text-sm text-muted tabular-nums">{o.number}, {date(o.placedAt)}</span><span className="block tabular-nums">{rupees(o.totalPaise)}</span></span>
                </Link>
                <div className="flex gap-3"><LinkButton look="outline" to={`/account/orders/${o.id}`} className="px-5" aria-label={`View order ${o.number}`}>View</LinkButton><Button look="quiet" aria-label={`Order ${o.number} again`} busy={reorder.isPending && reorder.variables === o.id} onClick={() => reorder.mutate(o.id)}>Order again</Button></div>
              </li>
            ))}
          </ul>
        )}
      {q.hasNextPage && <Button look="outline" className="mt-6" busy={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Show older orders</Button>}
    </div>
  );
}
