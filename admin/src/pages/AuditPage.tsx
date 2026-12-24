import { useQuery } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import { keepOld } from '@/api/query';
import type { AuditRow } from '@/api/types';
import { dateTime } from '@/lib/format';
import { PAGE_SIZE, useListParams } from '@/lib/use-list-params';
import { FilterBar, SearchBox } from '@/ui/filters';
import { PageHeader } from '@/ui/page';
import { QueryView } from '@/ui/states';
import { DataTable, Pager, type Column } from '@/ui/table';
import { NoRows } from './NoRows';

function Details({ row }: { row: AuditRow }) {
  const lines = row.details && typeof row.details === 'object' ? Object.entries(row.details).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}`) : [];
  if (row.entityId) lines.push(`Record: ${row.entityId}`);
  if (row.ip) lines.push(`Internet address: ${row.ip}`);
  if (!lines.length) return <span className="text-muted">None</span>;
  return (
    <details>
      <summary className="flex min-h-11 items-center font-semibold text-link underline underline-offset-4 md:min-h-9">Show details<span className="sr-only"> of {row.action}, {dateTime(row.createdAt)}</span></summary>
      <pre className="max-h-72 max-w-md overflow-y-auto rounded bg-sunken p-2 font-sans text-[0.8125rem] break-all whitespace-pre-wrap" tabIndex={0}>{lines.join('\n')}</pre>
    </details>
  );
}
const COLUMNS: Column<AuditRow>[] = [
  { id: 'action', header: 'What happened', lead: true, cell: (r) => <strong>{r.action}</strong> },
  { id: 'who', header: 'Who', cell: (r) => r.adminName },
  { id: 'when', header: 'When', cell: (r) => dateTime(r.createdAt) },
  { id: 'entity', header: 'Part', cell: (r) => r.entity },
  { id: 'details', header: 'Details', cell: (r) => <Details row={r} /> },
];

export default function AuditPage() {
  const { get, page, set, setPage, filtered, clear } = useListParams();
  const q = get('q');
  const query = useQuery({
    queryKey: ['audit', { q, page }], ...keepOld,
    queryFn: () => call(api.GET('/admin/audit', { params: { query: { page, pageSize: PAGE_SIZE, ...(q && { q }) } } })),
  });
  return (
    <>
      <PageHeader title="Audit log" note="What people have done in this panel, newest first. It cannot be edited." />
      <FilterBar filtered={filtered} onClear={clear}>
        <SearchBox label="Search the log" placeholder="Person, action or part" value={q} onSearch={(v) => set({ q: v })} />
      </FilterBar>
      <QueryView query={query}>
        {(data) => (data.items.length ? (
          <>
            <DataTable caption="Audit log" rows={data.items} columns={COLUMNS} idOf={(r) => r.id} />
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : <NoRows page={page} filtered={filtered} onFirst={() => setPage(1)} onClear={clear} title="Nothing logged yet" />)}
      </QueryView>
    </>
  );
}
