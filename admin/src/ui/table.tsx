import { rowSelectionFeature, tableFeatures, useTable, type ColumnDef, type RowSelectionState } from '@tanstack/react-table';
import { useMemo, type ReactNode } from 'react';
import { number } from '@/lib/format';
import { Button } from './button';

export interface Column<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Numbers line up on the right. */
  right?: boolean;
  /** Fills the whole width of a stacked row on phones, with no label. */
  lead?: boolean;
}
interface Selection { ids: string[]; onChange: (ids: string[]) => void; nameOf: (id: string) => string }
interface Props<T> { caption: string; rows: T[]; columns: Column<T>[]; idOf: (row: T) => string; selection?: Selection; highlight?: string | undefined }

const features = tableFeatures({ rowSelectionFeature });
type Features = typeof features;

/** A table on wide screens and labelled stacked rows on phones. Roles are written out because display:block drops them. */
export function DataTable<T extends object>({ caption, rows, columns, idOf, selection, highlight }: Props<T>) {
  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);
  const defs = useMemo(() => columns.map((c): ColumnDef<Features, T> => ({ id: c.id, header: c.header, cell: (x) => c.cell(x.row.original) })), [columns]);
  const chosen = useMemo<RowSelectionState>(() => Object.fromEntries((selection?.ids ?? []).map((id) => [id, true as const])), [selection?.ids]);
  const table = useTable({
    features, columns: defs, data: rows, getRowId: idOf, enableRowSelection: Boolean(selection), state: { rowSelection: chosen },
    onRowSelectionChange: (change) => selection?.onChange(Object.keys(typeof change === 'function' ? change(chosen) : change)),
  });
  const some = table.getIsSomePageRowsSelected();
  const all = table.getIsAllPageRowsSelected();
  const selectAll = (
    <input type="checkbox" aria-label="Select all rows on this page" className="size-4.5" checked={all} ref={(el) => { if (el) el.indeterminate = some && !all; }} onChange={(e) => table.toggleAllPageRowsSelected(e.target.checked)} />
  );
  return (
    <div className="panel px-4 md:overflow-x-auto">
      {selection && rows.length > 0 && <label className="flex min-h-11 items-center gap-2.5 md:hidden">{selectAll}<span>Select all on this page</span></label>}
      <table role="table" className="block w-full border-collapse md:table">
        <caption className="sr-only">{caption}</caption>
        <thead role="rowgroup" className="hidden md:table-header-group">
          {table.getHeaderGroups().map((g) => (
            <tr role="row" key={g.id} className="border-b border-edge text-left text-muted">
              {selection && <th role="columnheader" className="w-9 py-2 pr-2">{selectAll}</th>}
              {g.headers.map((h) => <th role="columnheader" scope="col" key={h.id} className={`px-2 py-2 font-semibold first:pl-0 last:pr-0 ${byId.get(h.column.id)?.right ? 'text-right' : ''}`}><table.FlexRender header={h} /></th>)}
            </tr>
          ))}
        </thead>
        <tbody role="rowgroup" className="block md:table-row-group">
          {table.getRowModel().rows.map((row) => (
            <tr role="row" key={row.id} id={row.id} className={`relative block border-b border-line py-3 md:table-row md:py-0 last:border-b-0 md:hover:bg-bg ${row.getIsSelected() || row.id === highlight ? 'bg-sunken' : ''} ${selection ? 'pl-9 md:pl-0' : ''}`}>
              {selection && (
                <td role="cell" className="absolute top-3 left-0 md:static md:w-9 md:py-2 md:pr-2">
                  <input type="checkbox" aria-label={`Select ${selection.nameOf(row.id)}`} className="size-4.5" checked={row.getIsSelected()} onChange={(e) => row.toggleSelected(e.target.checked)} />
                </td>
              )}
              {row.getAllCells().map((cell) => {
                const c = byId.get(cell.column.id);
                return (
                  <td role="cell" key={cell.id} className={`py-1 md:table-cell md:px-2 md:py-2 md:align-middle md:first:pl-0 md:last:pr-0 ${c?.lead ? 'block' : 'grid grid-cols-[8rem_1fr] items-center gap-2'} ${c?.right ? 'tabular-nums md:text-right' : ''}`}>
                    {!c?.lead && <span aria-hidden="true" className="text-muted md:hidden">{c?.header}</span>}
                    <div className="min-w-0 break-words"><table.FlexRender cell={cell} /></div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted tabular-nums">{number(Math.min((page - 1) * pageSize + 1, total))} to {number(Math.min(page * pageSize, total))} of {number(total)}</p>
      {last > 1 && (
        <div className="flex items-center gap-2">
          <Button disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
          <span className="tabular-nums">Page {page} of {last}</span>
          <Button disabled={page >= last} onClick={() => onPage(page + 1)}>Next</Button>
        </div>
      )}
    </nav>
  );
}
