import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api, call } from '@/api/client';
import { keepOld } from '@/api/query';
import type { Customer } from '@/api/types';
import { date, number, oneOf, rupees } from '@/lib/format';
import { PAGE_SIZE, useListParams } from '@/lib/use-list-params';
import { Badge } from '@/ui/badge';
import { textLink } from '@/ui/button';
import { FilterBar, FilterSelect, SearchBox } from '@/ui/filters';
import { PageHeader } from '@/ui/page';
import { QueryView } from '@/ui/states';
import { DataTable, Pager, type Column } from '@/ui/table';
import { NoRows } from './NoRows';

const COLUMNS: Column<Customer>[] = [
  { id: 'name', header: 'Name', lead: true, cell: (c) => <Link to={`/customers/${c.id}`} className={`inline-flex min-h-11 items-center md:min-h-0 ${textLink}`}>{c.name}</Link> },
  { id: 'email', header: 'Email', cell: (c) => c.email ?? 'Not given' },
  { id: 'phone', header: 'Mobile', cell: (c) => c.phone ?? 'Not given' },
  { id: 'joined', header: 'Joined', cell: (c) => date(c.createdAt) },
  { id: 'orders', header: 'Orders', right: true, cell: (c) => number(c.orderCount) },
  { id: 'spent', header: 'Spent', right: true, cell: (c) => rupees(c.spentPaise) },
  { id: 'state', header: 'Account', cell: (c) => (c.blocked ? <Badge label="Blocked" tone="danger" /> : <Badge label="Active" tone="good" />) },
];

export default function CustomersPage() {
  const { get, page, set, setPage, filtered, clear } = useListParams();
  const q = get('q');
  const blocked = oneOf(get('blocked'), ['true', 'false']);
  const query = useQuery({
    queryKey: ['customers', { q, blocked, page }], ...keepOld,
    queryFn: () => call(api.GET('/admin/customers', { params: { query: { page, pageSize: PAGE_SIZE, ...(q && { q }), ...(blocked && { blocked }) } } })),
  });
  return (
    <>
      <PageHeader title="Customers" note="People who have made an account in the store." />
      <FilterBar filtered={filtered} onClear={clear}>
        <SearchBox label="Search customers" placeholder="Name, email or mobile number" value={q} onSearch={(v) => set({ q: v })} />
        <FilterSelect label="Account" all="All customers" value={blocked} options={[{ value: 'false', label: 'Active' }, { value: 'true', label: 'Blocked' }]} onChange={(v) => set({ blocked: v })} />
      </FilterBar>
      <QueryView query={query}>
        {(data) => (data.items.length ? (
          <>
            <DataTable caption="Customers" rows={data.items} columns={COLUMNS} idOf={(c) => c.id} />
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : <NoRows page={page} filtered={filtered} onFirst={() => setPage(1)} onClear={clear} title="No customers yet">People appear here once they make an account in the store.</NoRows>)}
      </QueryView>
    </>
  );
}
