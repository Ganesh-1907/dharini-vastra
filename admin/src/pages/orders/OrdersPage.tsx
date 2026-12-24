import { useQuery } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import { keepOld } from '@/api/query';
import { count, keysOf, oneOf } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_METHOD } from '@/lib/labels';
import { PAGE_SIZE, useListParams } from '@/lib/use-list-params';
import { optionsOf } from '@/ui/fields';
import { DateFilter, FilterBar, FilterSelect, SearchBox } from '@/ui/filters';
import { PageHeader } from '@/ui/page';
import { Empty, QueryView } from '@/ui/states';
import { Pager } from '@/ui/table';
import { OrdersTable } from './OrdersTable';

const STATUSES = optionsOf(ORDER_STATUS);
const METHODS = optionsOf(PAYMENT_METHOD);

export default function OrdersPage() {
  const list = useListParams();
  const filters = {
    q: list.get('q'), status: oneOf(list.get('status'), keysOf(ORDER_STATUS)), payment: oneOf(list.get('payment'), keysOf(PAYMENT_METHOD)), from: list.day('from'), to: list.day('to'),
  };
  const params = { ...filters, page: list.page, pageSize: PAGE_SIZE };
  const query = useQuery({ queryKey: ['orders', params], queryFn: () => call(api.GET('/admin/orders', { params: { query: params } })), ...keepOld });
  return (
    <>
      <PageHeader title="Orders" note={query.data && count(query.data.total, 'order')} />
      <FilterBar filtered={list.filtered} onClear={list.clear}>
        <SearchBox label="Search orders" placeholder="Order number, name, phone or tracking" value={filters.q} onSearch={(q) => list.set({ q })} />
        <FilterSelect label="Status" all="Any status" value={filters.status} options={STATUSES} onChange={(status) => list.set({ status })} />
        <FilterSelect label="Payment" all="Any payment" value={filters.payment} options={METHODS} onChange={(payment) => list.set({ payment })} />
        <DateFilter label="From" value={filters.from} max={filters.to ?? list.today} onChange={(from) => list.set({ from })} />
        <DateFilter label="To" value={filters.to} min={filters.from} max={list.today} onChange={(to) => list.set({ to })} />
      </FilterBar>
      <QueryView query={query}>
        {(d) => (d.items.length ? <><OrdersTable rows={d.items} /><Pager {...d} onPage={list.setPage} /></>
          : list.filtered || list.page > 1 ? <Empty title="No orders match">Try another search or clear the filters.</Empty>
            : <Empty title="No orders yet">New orders appear here the moment a customer places one.</Empty>)}
      </QueryView>
    </>
  );
}
