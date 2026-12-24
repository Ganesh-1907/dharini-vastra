import { useQuery } from '@tanstack/react-query';
import { api, call, downloadFile } from '@/api/client';
import { useAction } from '@/api/query';
import { count, dateTime } from '@/lib/format';
import { PAGE_SIZE, useListParams } from '@/lib/use-list-params';
import { textLink, Button } from '@/ui/button';
import { FilterBar, SearchBox } from '@/ui/filters';
import { PageHeader } from '@/ui/page';
import { QueryView } from '@/ui/states';
import { DataTable, Pager, type Column } from '@/ui/table';
import { NoRows } from '../NoRows';
import { ContentTabs } from './ContentTabs';

const FILE = '/admin/newsletter.csv';
interface Subscriber { email: string; joined: string }

/** The server only offers this list as a file of "email,joined" lines, so the page reads that file. */
function readCsv(file: string): Subscriber[] {
  return file.replace(/^\uFEFF/, '').split(/\r?\n/).slice(1).filter(Boolean).map((line) => {
    const at = line.lastIndexOf(',');
    // Undo the quotes, and the ' that stops a spreadsheet from reading a value as a formula.
    const email = line.slice(0, at).replace(/^"(.*)"$/, '$1').replaceAll('""', '"').replace(/^'(?=[=+\-@])/, '');
    return { email, joined: line.slice(at + 1).replaceAll('"', '') };
  });
}
const COLUMNS: Column<Subscriber>[] = [
  { id: 'email', header: 'Email', lead: true, cell: (s) => <a href={`mailto:${s.email}`} className={`inline-flex min-h-11 items-center break-all md:min-h-0 ${textLink}`}>{s.email}</a> },
  { id: 'joined', header: 'Joined', cell: (s) => dateTime(s.joined) },
];

export default function NewsletterPage() {
  const { get, page, set, setPage, filtered, clear } = useListParams();
  const q = get('q');
  const query = useQuery({ queryKey: ['newsletter'], queryFn: async () => readCsv(await call(api.GET(FILE, { parseAs: 'text' }))) });
  const download = useAction(() => downloadFile(FILE), { done: 'The list is in your downloads' });
  return (
    <>
      <PageHeader title="Newsletter" note={query.data ? `${count(query.data.length, 'person has', 'people have')} asked for news from the store.` : 'People who asked for news from the store.'}>
        <Button busy={download.isPending} disabled={!query.data?.length} onClick={() => download.mutate()}>Download CSV</Button>
      </PageHeader>
      <ContentTabs current="newsletter" />
      <FilterBar filtered={filtered} onClear={clear}>
        <SearchBox label="Search emails" value={q} onSearch={(v) => set({ q: v })} />
      </FilterBar>
      <QueryView query={query}>
        {(all) => {
          const found = q ? all.filter((s) => s.email.toLowerCase().includes(q.toLowerCase())) : all;
          const rows = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
          return rows.length ? (
            <>
              <DataTable caption="Newsletter subscribers" rows={rows} columns={COLUMNS} idOf={(s) => s.email} />
              <Pager page={page} pageSize={PAGE_SIZE} total={found.length} onPage={setPage} />
            </>
          ) : <NoRows page={page} filtered={filtered} onFirst={() => setPage(1)} onClear={clear} title="No one has signed up yet">Emails appear here when people use the newsletter form in the store.</NoRows>;
        }}
      </QueryView>
    </>
  );
}
