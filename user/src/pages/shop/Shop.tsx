import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { call, client } from '@/api/client';
import { CardSkeleton, ProductCard } from '@/components/ProductCard';
import { Button, Empty, Failed, Icon, LinkButton, Meta, Picture, Sheet, Skeleton } from '@/components/ui';
import { Title } from '@/components/ornament';
import { useUi } from '@/stores/ui';
import { chipsOf, clearFilters, FilterFields, listOf } from './filters';

const SORTS = [['featured', 'Featured'], ['newest', 'Newest first'], ['price-low', 'Price, low to high'], ['price-high', 'Price, high to low']] as const;
type Sort = (typeof SORTS)[number][0];
const grid = 'grid grid-cols-2 gap-4 md:grid-cols-3 lg:gap-5';
/** After this many pages the next one waits for a tap, so the footer can be reached. */
const AUTO_PAGES = 3;

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const setSearchOpen = useUi((s) => s.setSearchOpen);
  const [draft, setDraft] = useState<URLSearchParams | null>(null);
  const sortId = useId();
  const go = (next: URLSearchParams) => setParams(next, { preventScrollReset: true });

  const q = params.get('q')?.trim() ?? '';
  const sort: Sort = SORTS.find(([v]) => v === params.get('sort'))?.[0] ?? 'featured';
  const number = (k: string) => { const n = Number(params.get(k)); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e7) : undefined; };
  const text = (k: string) => params.get(k) || undefined;
  const query = {
    q: q.slice(0, 100) || undefined, sort, category: text('category'), fabric: text('fabric'), occasion: text('occasion'), minPrice: number('minPrice'), maxPrice: number('maxPrice'),
    inStock: params.get('inStock') === 'true' ? 'true' as const : undefined, newArrival: params.get('newArrival') === 'true' ? 'true' as const : undefined, trending: params.get('trending') === 'true' ? 'true' as const : undefined,
  };
  const facets = useQuery({ queryKey: ['filters'], queryFn: () => call(client.GET('/products/filters')), staleTime: 5 * 60_000 });
  // Pages stay in memory, so Back shows the same list at the same height and the scroll position fits.
  const list = useInfiniteQuery({
    queryKey: ['products', query], initialPageParam: 1, gcTime: 30 * 60_000, staleTime: 5 * 60_000, placeholderData: keepPreviousData,
    queryFn: ({ pageParam }) => call(client.GET('/products', { params: { query: { ...query, page: pageParam, pageSize: 24 } } })),
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage, isPlaceholderData } = list;
  const items = [...new Map(list.data?.pages.flatMap((p) => p.items).map((p) => [p.id, p])).values()];
  const total = list.data?.pages[0]?.total ?? 0;
  const pages = list.data?.pages.length ?? 0;

  const end = useRef<HTMLDivElement>(null);
  const auto = hasNextPage && !isFetchingNextPage && !isFetchNextPageError && !isPlaceholderData && pages < AUTO_PAGES;
  useEffect(() => {
    if (!auto || !end.current) return;
    const seen = new IntersectionObserver(([e]) => { if (e?.isIntersecting) void fetchNextPage(); }, { rootMargin: '600px' });
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [auto, fetchNextPage, pages]);

  const chips = chipsOf(params, facets.data);
  const one = (['category', 'fabric', 'occasion'] as const).flatMap((k) => listOf(params, k).map((slug) => ({ k, slug })));
  const group = one.length === 1 ? facets.data?.[({ category: 'categories', fabric: 'fabrics', occasion: 'occasions' } as const)[one[0]!.k]].find((g) => g.slug === one[0]!.slug) : undefined;
  const title = q ? `Results for “${q}”` : group?.name ?? (query.newArrival && one.length === 0 ? 'New arrivals' : query.trending && one.length === 0 ? 'Trending' : 'All sarees');
  const noSearch = () => { const next = new URLSearchParams(params); next.delete('q'); return next; };
  const panel = (p: URLSearchParams, change: (n: URLSearchParams) => void) => (facets.data ? <FilterFields facets={facets.data} params={p} onChange={change} />
    : facets.isError ? <div role="alert"><p className="mb-3">The filters did not load.</p><Button look="outline" onClick={() => void facets.refetch()}>Try again</Button></div>
      : <div className="space-y-4">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-8" />)}</div>);

  return (
    <>
      <Meta title={title} description={group?.description || 'Browse sarees and half sarees by category, fabric, price and occasion.'} />
      <header className="relative isolate overflow-hidden bg-deep text-on-deep">
        <Picture url="/images/satin-{w}.webp" alt="" sizes="100vw" className="absolute inset-0 -z-10 size-full opacity-60" />
        <div className="container-page py-8 lg:py-12">
          <Title as="h1" text={q ? undefined : group?.description || 'Browse by category, fabric, price and occasion'}>{title}</Title>
          {q && <div className="mt-2 flex flex-wrap justify-center gap-x-5">{[['Search again', () => setSearchOpen(true)], ['Clear search', () => go(noSearch())]].map(([label, act]) => <button key={label as string} type="button" onClick={act as () => void} className="min-h-11 font-semibold underline underline-offset-4">{label as string}</button>)}</div>}
        </div>
      </header>
      <div className="container-page py-8 lg:grid lg:grid-cols-[290px_1fr] lg:gap-8 lg:py-12">
        <aside aria-label="Filters" className="hidden lg:block"><div className="no-scrollbar sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-lg border border-line bg-surface px-5 pb-2">
          <h2 className="flex min-h-16 items-center gap-2.5 text-xl"><Icon name="filter" className="size-5 text-gold" />Filters</h2>{panel(params, go)}</div></aside>
        <section aria-label="Sarees" aria-busy={isPlaceholderData}><h2 className="sr-only">Sarees in this list</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button look="outline" className="px-5 lg:hidden" onClick={() => setDraft(new URLSearchParams(params))}><Icon name="filter" className="size-5" />Filters{chips.length > 0 && ` (${chips.length})`}</Button>
            <p role="status" className="order-last w-full text-muted sm:order-none sm:w-auto">{list.data && !isPlaceholderData ? `${total.toLocaleString('en-IN')} ${total === 1 ? 'item' : 'items'}` : list.isError ? '' : 'Loading'}</p>
            <div className="ml-auto flex items-center gap-2">
              <label htmlFor={sortId} className="sr-only sm:not-sr-only sm:text-sm">Sort by</label>
              <select id={sortId} value={sort} onChange={(e) => { const next = new URLSearchParams(params); if (e.target.value === 'featured') next.delete('sort'); else next.set('sort', e.target.value); go(next); }} className="min-h-12 rounded-md border border-gold bg-surface px-3">
                {SORTS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            </div>
          </div>
          {chips.length > 0 && (
            <ul aria-label="Chosen filters" className="mt-4 flex flex-wrap items-center gap-2">
              {chips.map((c) => <li key={c.id}><button type="button" onClick={() => go(c.next)} className="flex min-h-11 items-center gap-2 rounded-full bg-sunken px-4 text-sm font-semibold"><span className="sr-only">Remove filter </span>{c.label}<Icon name="close" className="size-4" /></button></li>)}
              <li><Button look="quiet" className="min-h-11 text-sm" onClick={() => go(clearFilters(params))}>Clear all</Button></li>
            </ul>
          )}
          <div className={`mt-7 ${isPlaceholderData ? 'opacity-50' : ''}`}>
            {list.isPending ? <div className={grid}>{Array.from({ length: 8 }, (_, i) => <CardSkeleton key={i} />)}</div>
              : list.isError && !items.length ? <Failed error={list.error} retry={() => void list.refetch()} />
                : !items.length ? (
                  <Empty title="Nothing matches yet" text={q ? 'Check the spelling, or try one word such as silk, red or wedding.' : chips.length ? 'Try removing a filter to see more.' : 'New sarees will appear here as soon as they are added.'}>
                    {chips.length > 0 && <Button onClick={() => go(clearFilters(params))}>Clear filters</Button>}
                    {(q || chips.length > 0) && <LinkButton look="outline" to="/shop">See all sarees</LinkButton>}
                  </Empty>
                ) : <ul className={grid}>{items.map((p) => <li key={p.id}><ProductCard product={p} sizes="(min-width: 1024px) 310px, (min-width: 768px) 33vw, 50vw" /></li>)}</ul>}
          </div>
          <div ref={end} className="mt-12 text-center">
            {isFetchNextPageError && <p role="alert" className="mb-3 text-danger">The next items did not load.</p>}
            {hasNextPage && !isPlaceholderData && <><p className="mb-3 text-muted">Showing {items.length} of {total}</p><Button look="outline" busy={isFetchingNextPage} onClick={() => void fetchNextPage()}>Show more</Button></>}
          </div>
        </section>
      </div>
      <Sheet open={draft !== null} onClose={() => setDraft(null)} title="Filters" side="bottom"
        footer={<div className="flex gap-3"><Button look="outline" className="flex-1" onClick={() => setDraft((d) => d && clearFilters(d))}>Clear all</Button><Button className="flex-1" onClick={() => { if (draft) go(draft); setDraft(null); }}>Apply</Button></div>}>
        {draft && panel(draft, setDraft)}
      </Sheet>
    </>
  );
}
