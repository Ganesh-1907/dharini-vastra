import { useQuery } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import { keepOld, useAction } from '@/api/query';
import type { Review } from '@/api/types';
import { date, keysOf, oneOf } from '@/lib/format';
import { REVIEW_STATUS } from '@/lib/labels';
import { PAGE_SIZE, useListParams } from '@/lib/use-list-params';
import { Badge } from '@/ui/badge';
import { Button } from '@/ui/button';
import { optionsOf } from '@/ui/fields';
import { FilterBar, FilterSelect } from '@/ui/filters';
import { PageHeader } from '@/ui/page';
import { QueryView } from '@/ui/states';
import { Pager } from '@/ui/table';
import { NoRows } from './NoRows';

function Stars({ rating }: { rating: number }) {
  return <span role="img" aria-label={`${rating} out of 5 stars`} className="tracking-wide">{'★'.repeat(rating)}{'☆'.repeat(Math.max(0, 5 - rating))}</span>;
}

function ReviewItem({ review: r }: { review: Review }) {
  const decide = useAction(
    (status: 'APPROVED' | 'REJECTED') => call(api.POST('/admin/reviews/{id}', { params: { path: { id: r.id } }, body: { status } })),
    { done: (_, status) => (status === 'APPROVED' ? 'The review is shown in the store' : 'The review is hidden from the store') },
  );
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 border-b border-line py-4">
      <article className="min-w-0 flex-1 basis-72">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><Stars rating={r.rating} /><Badge {...REVIEW_STATUS[r.status]} /></p>
        <h2 className="mt-1.5 text-base font-bold break-words">{r.title || r.product}</h2>
        {r.body && <p className="mt-1 max-w-prose break-words whitespace-pre-line">{r.body}</p>}
        <p className="mt-1.5 break-words text-muted">{r.customer} on {r.product}, {date(r.createdAt)}</p>
      </article>
      <div className="flex flex-wrap gap-2">
        {r.status !== 'APPROVED' && <Button look={r.status === 'PENDING' ? 'primary' : 'outline'} icon="check" busy={decide.isPending && decide.variables === 'APPROVED'} disabled={decide.isPending} aria-label={`Approve the review from ${r.customer}`} onClick={() => decide.mutate('APPROVED')}>Approve</Button>}
        {r.status !== 'REJECTED' && <Button look="danger-outline" busy={decide.isPending && decide.variables === 'REJECTED'} disabled={decide.isPending} aria-label={`${r.status === 'PENDING' ? 'Reject' : 'Hide'} the review from ${r.customer}`} onClick={() => decide.mutate('REJECTED')}>{r.status === 'PENDING' ? 'Reject' : 'Hide'}</Button>}
      </div>
    </li>
  );
}

export default function ReviewsPage() {
  const { get, page, set, setPage, filtered, clear } = useListParams();
  const status = oneOf(get('status'), keysOf(REVIEW_STATUS));
  const query = useQuery({
    queryKey: ['reviews', { status, page }], ...keepOld,
    queryFn: () => call(api.GET('/admin/reviews', { params: { query: { page, pageSize: PAGE_SIZE, ...(status && { status }) } } })),
  });
  return (
    <>
      <PageHeader title="Reviews" note="Only customers who received the item can review it. Approve a review to show it on the product page. You can change your mind later." />
      <FilterBar filtered={filtered} onClear={clear}>
        <FilterSelect label="Status" all="All reviews" value={status} options={optionsOf(REVIEW_STATUS)} onChange={(v) => set({ status: v })} />
      </FilterBar>
      <QueryView query={query}>
        {(data) => (data.items.length ? (
          <>
            <ul className="border-t border-line">{data.items.map((r) => <ReviewItem key={r.id} review={r} />)}</ul>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : <NoRows page={page} filtered={filtered} onFirst={() => setPage(1)} onClear={clear} title="No reviews yet">Reviews appear here when customers write about something they received.</NoRows>)}
      </QueryView>
    </>
  );
}
