import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { api, call } from '@/api/client';
import { keepOld } from '@/api/query';
import type { InventoryRow } from '@/api/types';
import { count, keysOf, number, oneOf } from '@/lib/format';
import { STOCK_STATE, variantName } from '@/lib/labels';
import { PAGE_SIZE, useListParams } from '@/lib/use-list-params';
import { Badge } from '@/ui/badge';
import { Button, textLink } from '@/ui/button';
import { FilterBar, SearchBox } from '@/ui/filters';
import { PageHeader } from '@/ui/page';
import { Picture } from '@/ui/picture';
import { Empty, QueryView } from '@/ui/states';
import { DataTable, Pager, type Column } from '@/ui/table';
import { HistoryDialog, LevelDialog } from './InventoryDialogs';
import { StockDialog } from './StockDialog';

type Open = { what: 'adjust' | 'zero' | 'level' | 'history'; item: InventoryRow };

export default function InventoryPage() {
  const list = useListParams();
  const [open, setOpen] = useState<Open | null>(null);
  const params = { q: list.get('q'), state: oneOf(list.get('state'), keysOf(STOCK_STATE)), page: list.page, pageSize: PAGE_SIZE };
  const query = useQuery({ queryKey: ['inventory', params], queryFn: () => call(api.GET('/admin/inventory', { params: { query: params } })), ...keepOld });
  const columns = useMemo<Column<InventoryRow>[]>(() => [
    { id: 'item', header: 'Item', lead: true, cell: (v) => (
      <div className="flex items-center gap-3">
        <Picture src={v.image} className="aspect-[4/5] w-11 shrink-0 rounded" />
        <div className="min-w-0"><Link to={`/products/${v.productId}`} className={`${textLink} inline-block py-1`}>{v.name}</Link><p>{variantName(v)}</p><p className="break-all text-muted">{v.sku}</p></div>
      </div>
    ) },
    { id: 'state', header: 'State', cell: (v) => <><Badge {...STOCK_STATE[v.state]} />{v.waiting > 0 && <span className="mt-1 block text-muted">{count(v.waiting, 'customer')} waiting</span>}</> },
    { id: 'stock', header: 'In stock', right: true, cell: (v) => <strong className="text-base">{number(v.stock)}</strong> },
    { id: 'level', header: 'Low-stock level', right: true, cell: (v) => <Button look="quiet" aria-label={`Change the low-stock level of ${v.name}, ${variantName(v)}. Now ${v.threshold}`} onClick={() => setOpen({ what: 'level', item: v })}>{number(v.threshold)}{v.customThreshold === null && ' (usual)'}</Button> },
    { id: 'actions', header: 'Actions', lead: true, right: true, cell: (v) => (
      <div className="flex flex-wrap gap-2 md:justify-end">
        <Button aria-label={`Adjust stock of ${v.name}, ${variantName(v)}`} onClick={() => setOpen({ what: 'adjust', item: v })}>Adjust</Button>
        {v.stock > 0 && <Button aria-label={`Mark ${v.name}, ${variantName(v)} out of stock`} onClick={() => setOpen({ what: 'zero', item: v })}>Mark out of stock</Button>}
        <Button look="quiet" aria-label={`Stock history of ${v.name}, ${variantName(v)}`} onClick={() => setOpen({ what: 'history', item: v })}>History</Button>
      </div>
    ) },
  ], []);
  const counts = query.data?.counts;
  const states = [{ value: undefined, label: 'All', n: counts && counts.in + counts.low + counts.out }, ...keysOf(STOCK_STATE).map((s) => ({ value: s, label: STOCK_STATE[s].label, n: counts?.[s] }))];
  const close = () => setOpen(null);
  const item = open?.item;
  return (
    <>
      <PageHeader title="Inventory" note="Stock for every colour and size. Orders, cancellations and returns change it on their own." />
      <div role="group" aria-label="Show items by stock" className="mb-4 flex flex-wrap gap-2">
        {states.map((s) => (
          <button key={s.label} type="button" aria-pressed={params.state === s.value} onClick={() => list.set({ state: s.value })} className="min-h-11 rounded-md border border-edge bg-surface px-3.5 hover:bg-sunken aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary md:min-h-9">
            {s.label} <strong className="tabular-nums">{s.n === undefined ? '' : number(s.n)}</strong>
          </button>
        ))}
      </div>
      <FilterBar filtered={list.filtered} onClear={list.clear}>
        <SearchBox label="Search inventory" placeholder="Name, SKU or colour" value={params.q} onSearch={(q) => list.set({ q })} />
      </FilterBar>
      <QueryView query={query}>
        {(d) => (d.items.length ? <><DataTable caption="Stock levels" rows={d.items} columns={columns} idOf={(v) => v.variantId} /><Pager {...d} onPage={list.setPage} /></>
          : <Empty title={list.filtered || list.page > 1 ? 'No items match' : 'No stock yet'}>{list.filtered || list.page > 1 ? 'Try another search or clear the filters.' : 'Add a product and its colours will be listed here.'}</Empty>)}
      </QueryView>
      {item && (open.what === 'adjust' || open.what === 'zero') && <StockDialog item={{ id: item.variantId, name: `${item.name}, ${variantName(item)}`, stock: item.stock }} start={open.what === 'zero' ? 'zero' : 'add'} onClose={close} />}
      {item && open.what === 'level' && <LevelDialog item={item} onClose={close} />}
      {item && open.what === 'history' && <HistoryDialog item={item} onClose={close} />}
    </>
  );
}
