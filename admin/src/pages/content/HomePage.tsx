import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, call } from '@/api/client';
import { keepOld, useAction } from '@/api/query';
import type { ProductRow } from '@/api/types';
import { USER_URL } from '@/env';
import { rupees } from '@/lib/format';
import { PRODUCT_STATUS } from '@/lib/labels';
import { Badge } from '@/ui/badge';
import { Button, OutLink, textLink } from '@/ui/button';
import { Dialog } from '@/ui/dialog';
import { SearchBox } from '@/ui/filters';
import { PageHeader, Tabs } from '@/ui/page';
import { Picture } from '@/ui/picture';
import { Empty, QueryView } from '@/ui/states';
import NotFoundPage from '../NotFoundPage';
import { moved } from './blocks';
import { MoveButtons } from './MoveButtons';

/** The store shows this many in each section. The rest wait their turn below. */
const SHOWN = 8;
const SHELVES = {
  'new-arrivals': { title: 'New arrivals', note: 'The sarees under “New arrivals” on the home page.' },
  trending: { title: 'Trending', note: 'The sarees under “Trending” on the home page. You choose them.' },
  collection: { title: 'More from the collection', note: 'The sarees under “More from the collection”, lower on the home page.' },
} as const;
type Shelf = keyof typeof SHELVES;
const isShelf = (v: string): v is Shelf => Object.hasOwn(SHELVES, v);

function Item({ product: p }: { product: ProductRow }) {
  return (
    <>
      <Picture src={p.image} className="aspect-[3/4] w-14 shrink-0 rounded-md" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold break-words">{p.name}</p>
        <p className="text-muted">{p.category}, {rupees(p.pricePaise)}</p>
      </div>
    </>
  );
}

function Picker({ title, chosen, busy, onAdd, onClose }: { title: string; chosen: string[]; busy: boolean; onAdd: (p: ProductRow) => void; onClose: () => void }) {
  const [q, setQ] = useState<string>();
  const params = { q, status: 'PUBLISHED', pageSize: 50 } as const;
  const query = useQuery({ queryKey: ['products', params], queryFn: () => call(api.GET('/admin/products', { params: { query: params } })), ...keepOld });
  return (
    <Dialog wide title={`Add to ${title}`} onClose={onClose}>
      <SearchBox label="Search products" placeholder="Name, SKU or fabric" value={q} onSearch={setQ} />
      <div className="mt-4">
        <QueryView query={query}>
          {(d) => (d.items.length ? (
            <>
              <ul className="divide-y divide-line">
                {d.items.map((p) => (
                  <li key={p.id} className="flex items-center gap-4 py-2.5">
                    <Item product={p} />
                    {chosen.includes(p.id) ? <span className="px-3 text-good">Added</span> : <Button disabled={busy} aria-label={`Add ${p.name}`} onClick={() => onAdd(p)}>Add</Button>}
                  </li>
                ))}
              </ul>
              {d.total > d.items.length && <p className="pt-3 text-muted">Showing the first {d.items.length}. Search to find others.</p>}
            </>
          ) : <Empty title="No published products match">Only published products can be shown on the home page.</Empty>)}
        </QueryView>
      </div>
    </Dialog>
  );
}

function ShelfPage({ shelf }: { shelf: Shelf }) {
  const { title, note } = SHELVES[shelf];
  const queries = useQueryClient();
  const key = ['home-shelf', shelf];
  // Always asks again when the page opens, because saving sends the whole list.
  const query = useQuery({ queryKey: key, queryFn: () => call(api.GET('/admin/home/{shelf}', { params: { path: { shelf } } })), refetchOnMount: 'always' });
  const [picking, setPicking] = useState(false);
  const [said, setSaid] = useState('');
  const save = useAction(({ ids }: { ids: string[]; done: string }) => call(api.PUT('/admin/home/{shelf}', { params: { path: { shelf } }, body: { ids } })), {
    onDone: (list, { done }) => { queries.setQueryData(key, list); setSaid(done); },
  });
  const list = query.data ?? [];
  const ids = list.map((p) => p.id);
  const busy = save.isPending || query.isFetching;
  const shift = (from: number, to: number) => {
    const p = list[from];
    if (p) save.mutate({ ids: moved(ids, from, to), done: `${p.name} is now number ${to + 1}` });
  };
  return (
    <>
      <PageHeader title={title} note={note}>
        <OutLink href={USER_URL}>View home page</OutLink>
        <Button look="primary" icon="plus" disabled={!query.data} onClick={() => setPicking(true)}>Add products</Button>
      </PageHeader>
      <Tabs label="Home page sections" items={Object.entries(SHELVES).map(([k, s]) => ({ to: `/home/${k}`, label: s.title, current: k === shelf }))} />
      <p role="status" className="sr-only">{said}</p>
      <QueryView query={query}>
        {() => (list.length ? (
          <>
            <ol className="panel divide-y divide-line px-4">
              {list.map((p, i) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <span className={`w-6 text-right tabular-nums ${i < SHOWN ? 'font-bold' : 'text-muted'}`}>{i + 1}</span>
                  <Picture src={p.image} className="aspect-[3/4] w-14 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1 basis-40">
                    <Link to={`/products/${p.id}`} className={`${textLink} inline-block py-1`}>{p.name}</Link>
                    <p className="flex flex-wrap items-center gap-2 text-muted">{p.category}, {rupees(p.pricePaise)}{p.status !== 'PUBLISHED' && <Badge {...PRODUCT_STATUS[p.status]} />}{p.isSample && <Badge label="Sample" tone="info" />}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <MoveButtons name={p.name} index={i} count={list.length} busy={busy} onMove={shift} />
                    <Button look="quiet" aria-label={`Take ${p.name} out`} disabled={busy} onClick={() => save.mutate({ ids: ids.filter((x) => x !== p.id), done: `${p.name} is taken out` })}>Take out</Button>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-muted">The home page shows the first {SHOWN}. Drafts are skipped until you publish them. Taking a saree out does not delete it.</p>
          </>
        ) : <Empty title="No products here yet">The home page leaves this section out until you add some.</Empty>)}
      </QueryView>
      {picking && <Picker title={title} chosen={ids} busy={busy} onAdd={(p) => save.mutate({ ids: [p.id, ...ids], done: `${p.name} is added` })} onClose={() => setPicking(false)} />}
    </>
  );
}

export default function HomePage() {
  const { shelf = '' } = useParams();
  return isShelf(shelf) ? <ShelfPage key={shelf} shelf={shelf} /> : <NotFoundPage />;
}
