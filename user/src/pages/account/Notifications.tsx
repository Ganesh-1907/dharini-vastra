import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { call, client, messageOf } from '@/api/client';
import { Button, Empty, Failed, LinkButton, Meta, Skeleton } from '@/components/ui';
import { dateTime } from '@/lib/format';
import { useUi } from '@/stores/ui';

export default function Notifications() {
  const qc = useQueryClient();
  const toast = useUi((s) => s.toast);
  const q = useInfiniteQuery({
    queryKey: ['notifications', 'list'], staleTime: 0, initialPageParam: 1,
    queryFn: ({ pageParam }) => call(client.GET('/me/notifications', { params: { query: { page: pageParam, pageSize: 20 } } })),
    getNextPageParam: (p) => (p.page * p.pageSize < p.total ? p.page + 1 : undefined),
  });
  const read = useMutation({ mutationFn: () => call(client.POST('/me/notifications/read')), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }), onError: (e) => toast(messageOf(e), { tone: 'error' }) });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const unread = q.data?.pages[0]?.unread ?? 0;
  return (
    <div className="container-page max-w-3xl py-12">
      <Meta title="Notifications" />
      <Link to="/account" className="link">My account</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4"><h1>Notifications</h1>{unread > 0 && <Button look="quiet" busy={read.isPending} onClick={() => read.mutate()}>Mark all as read</Button>}</div>
      {q.error && !items.length ? <Failed error={q.error} retry={() => void q.refetch()} /> : q.isPending ? <Skeleton className="mt-8 h-60" /> : !items.length ? <Empty title="Nothing new" text="Updates about your orders appear here."><LinkButton to="/shop">Shop sarees</LinkButton></Empty> : (
        <ul className="mt-8 border-t border-line">{items.map((n) => <li key={n.id} className={`border-b border-line py-5 ${n.readAt ? '' : 'border-l-[3px] border-l-primary pl-4'}`}>
          <p className={n.readAt ? '' : 'font-bold'}>{!n.readAt && <span className="sr-only">New: </span>}{n.title}</p><p className="mt-1 text-muted">{n.body}</p><p className="mt-1 text-sm text-muted">{dateTime(n.createdAt)}</p>
          {n.orderId && <Link className="link inline-block py-2" to={`/account/orders/${n.orderId}`}>View order</Link>}</li>)}</ul>
      )}
      {q.hasNextPage && <Button look="outline" className="mt-6" busy={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Show older</Button>}
    </div>
  );
}
