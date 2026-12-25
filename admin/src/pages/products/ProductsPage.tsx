import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, call, downloadFile } from '@/api/client';
import { keepOld, useAction, useGroups } from '@/api/query';
import type { ProductRow } from '@/api/types';
import { count, keysOf, number, oneOf, rupees } from '@/lib/format';
import { PRODUCT_STATUS } from '@/lib/labels';
import { PAGE_SIZE, useListParams } from '@/lib/use-list-params';
import { Badge } from '@/ui/badge';
import { Button, IconButton, LinkButton, textLink } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { optionsOf } from '@/ui/fields';
import { FilterBar, FilterSelect, SearchBox } from '@/ui/filters';
import { PageHeader } from '@/ui/page';
import { Picture } from '@/ui/picture';
import { Empty, QueryView } from '@/ui/states';
import { DataTable, Pager, type Column } from '@/ui/table';
import { BulkBar } from './BulkBar';
import { ImportDialog } from './ImportDialog';

const STATUSES = optionsOf(PRODUCT_STATUS);
const SAMPLES = [{ value: 'true', label: 'Samples only' }, { value: 'false', label: 'My products only' }];
const COLUMNS: Column<ProductRow>[] = [
  { id: 'name', header: 'Product', lead: true, cell: (p) => (
    <div className="flex items-center gap-3">
      <Picture src={p.image} className="aspect-[4/5] w-11 shrink-0 rounded" />
      <div className="min-w-0">
        <Link to={`/products/${p.id}`} className={`${textLink} inline-block py-1`}>{p.name}</Link>
        <p className="flex flex-wrap gap-1 empty:hidden">{p.isSample && <Badge label="Sample" tone="info" />}{p.newArrival && <Badge label="New arrival" />}{p.trending && <Badge label="Trending" />}{p.featured && <Badge label="Collection" />}</p>
      </div>
    </div>
  ) },
  { id: 'status', header: 'Status', cell: (p) => <Badge {...PRODUCT_STATUS[p.status]} /> },
  { id: 'group', header: 'Category', cell: (p) => <>{p.category}<span className="block text-muted">{p.fabric}</span></> },
  { id: 'price', header: 'Price', right: true, cell: (p) => <>{rupees(p.pricePaise)}{p.mrpPaise > p.pricePaise && <span className="block text-muted">MRP {rupees(p.mrpPaise)}</span>}</> },
  { id: 'stock', header: 'Stock', right: true, cell: (p) => <><span className={p.stock ? '' : 'font-semibold text-danger'}>{p.stock ? number(p.stock) : 'Out of stock'}</span><span className="block text-muted">{count(p.variantCount, 'option')}</span></> },
  { id: 'actions', header: 'Actions', lead: true, right: true, cell: (p) => <RowActions product={p} /> },
];

function RowActions({ product: p }: { product: ProductRow }) {
  const confirm = useConfirm();
  const navigate = useNavigate();
  const path = { params: { path: { id: p.id } } };
  const copy = useAction(() => call(api.POST('/admin/products/{id}/duplicate', path)), { done: 'Copied as a draft with no stock', onDone: (n) => void navigate(`/products/${n.id}`) });
  const remove = useAction(() => call(api.DELETE('/admin/products/{id}', path)), { done: (r) => (r.archived ? `${p.name} has orders, so it was archived instead of deleted` : `${p.name} was deleted`) });
  const ask = async () => {
    if (await confirm({ title: `Delete ${p.name}?`, body: <p>If customers have ordered it, it is archived instead so old orders stay readable. Otherwise it is deleted for good.</p>, action: 'Delete product', danger: true })) remove.mutate();
  };
  return (
    <div className="flex items-center gap-1 md:justify-end">
      <Button look="quiet" busy={copy.isPending} aria-label={`Duplicate ${p.name}`} onClick={() => copy.mutate()}>Duplicate</Button>
      {p.status !== 'ARCHIVED' && <IconButton label={`Delete ${p.name}`} icon="trash" disabled={remove.isPending} onClick={() => void ask()} />}
    </div>
  );
}

function SamplesNotice({ total }: { total: number }) {
  const confirm = useConfirm();
  const remove = useAction(() => call(api.DELETE('/admin/products/samples')), { done: (r) => `${count(r.deleted, 'sample')} deleted${r.archived ? `, ${number(r.archived)} archived because they have orders` : ''}` });
  const ask = async () => {
    if (await confirm({ title: `Delete ${count(total, 'sample product')}?`, body: <p>All sample products and their stock are removed. Your own products are not touched. This cannot be undone.</p>, action: 'Delete all samples', danger: true })) remove.mutate();
  };
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold bg-surface px-4 py-3">
      <p>{count(total, 'sample product')} in the store. Customers can order samples to try the store, but are told they will not be delivered. Delete them before you open.</p>
      <Button look="danger-outline" busy={remove.isPending} onClick={() => void ask()}>Delete all samples ({number(total)})</Button>
    </div>
  );
}

function Rows({ rows }: { rows: ProductRow[] }) {
  const [chosen, setChosen] = useState<string[]>([]);
  // A row can leave the list while it is ticked, for example after being deleted.
  const ids = useMemo(() => chosen.filter((id) => rows.some((r) => r.id === id)), [chosen, rows]);
  return (
    <>
      {ids.length > 0 && <BulkBar ids={ids} onDone={() => setChosen([])} />}
      <DataTable caption="Products" rows={rows} columns={COLUMNS} idOf={(p) => p.id} selection={{ ids, onChange: setChosen, nameOf: (id) => rows.find((r) => r.id === id)?.name ?? 'product' }} />
    </>
  );
}

export default function ProductsPage() {
  const list = useListParams();
  const [importing, setImporting] = useState(false);
  const categories = useGroups('categories');
  const category = list.get('category');
  const filters = { q: list.get('q'), status: oneOf(list.get('status'), keysOf(PRODUCT_STATUS)), category: category && /^[0-9a-f-]{36}$/i.test(category) ? category : undefined, sample: oneOf(list.get('sample'), ['true', 'false'] as const) };
  const params = { ...filters, page: list.page, pageSize: PAGE_SIZE };
  const query = useQuery({ queryKey: ['products', params], queryFn: () => call(api.GET('/admin/products', { params: { query: params } })), ...keepOld });
  const download = useAction(() => downloadFile('/admin/products/export.csv'), { done: 'Products downloaded' });
  return (
    <>
      <PageHeader title="Products" note={query.data && count(query.data.total, 'product')}>
        <Button onClick={() => setImporting(true)}>Import CSV</Button>
        <Button busy={download.isPending} onClick={() => download.mutate()}>Download all as CSV</Button>
        <LinkButton to="/products/new" look="primary" icon="plus">Add product</LinkButton>
      </PageHeader>
      {Boolean(query.data?.sampleCount) && <SamplesNotice total={query.data?.sampleCount ?? 0} />}
      <FilterBar filtered={list.filtered} onClear={list.clear}>
        <SearchBox label="Search products" placeholder="Name, SKU or fabric" value={filters.q} onSearch={(q) => list.set({ q })} />
        <FilterSelect label="Status" all="Published and drafts" value={filters.status} options={STATUSES} onChange={(status) => list.set({ status })} />
        <FilterSelect label="Category" all="Any category" value={filters.category} options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))} onChange={(c) => list.set({ category: c })} />
        <FilterSelect label="Samples" all="Everything" value={filters.sample} options={SAMPLES} onChange={(sample) => list.set({ sample })} />
      </FilterBar>
      <QueryView query={query}>
        {(d) => (d.items.length ? <><Rows key={JSON.stringify(params)} rows={d.items} /><Pager {...d} onPage={list.setPage} /></>
          : list.filtered || list.page > 1 ? <Empty title="No products match">Try another search or clear the filters.</Empty>
            : <Empty title="No products yet"><p className="mb-4">Add your first saree with its photos, price and stock.</p><LinkButton to="/products/new" look="primary" icon="plus">Add product</LinkButton></Empty>)}
      </QueryView>
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </>
  );
}
