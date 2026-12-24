import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, call } from '@/api/client';
import { keepOld, useAction } from '@/api/query';
import type { InventoryRow } from '@/api/types';
import { dateTime, number } from '@/lib/format';
import { variantName } from '@/lib/labels';
import { textLink } from '@/ui/button';
import { Dialog, FormDialog } from '@/ui/dialog';
import { Field, NumberBox } from '@/ui/fields';
import { QueryView, SkeletonRows } from '@/ui/states';
import { Pager } from '@/ui/table';

interface Props { item: InventoryRow; onClose: () => void }
const REASON = { INITIAL: 'Opening stock', ADJUSTMENT: 'Adjusted', RESERVED: 'Ordered', RELEASED: 'Order released', RETURNED: 'Returned', EXCHANGE: 'Sent as a replacement', IMPORT: 'CSV import' } as const;

export function LevelDialog({ item, onClose }: Props) {
  const [level, setLevel] = useState(item.customThreshold);
  const save = useAction((lowStockThreshold: number | null) => call(api.PATCH('/admin/inventory/{id}', { params: { path: { id: item.variantId } }, body: { lowStockThreshold } })), { toastErrors: false, done: 'Low-stock level saved', onDone: onClose });
  const [problem, setProblem] = useState('');
  const submit = () => {
    const high = level !== null && level > 1000;
    setProblem(high ? 'Enter 1,000 or less.' : '');
    if (!high) save.mutate(level);
  };
  return (
    <FormDialog title="Low-stock level" submit="Save level" onClose={onClose} onSubmit={submit} busy={save.isPending} error={save.error}>
      <p><strong>{item.name}</strong><br />{variantName(item)}</p>
      <Field label="Warn when stock is at or below" error={problem} hint={`Leave empty to use the store's usual level${item.customThreshold === null ? `, which is ${number(item.threshold)}` : ''}.`}>
        {(a) => <NumberBox {...a} suffix="left" value={level} onChange={setLevel} placeholder="3" autoFocus />}
      </Field>
    </FormDialog>
  );
}

export function HistoryDialog({ item, onClose }: Props) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['movements', item.variantId, page],
    queryFn: () => call(api.GET('/admin/inventory/{id}/movements', { params: { path: { id: item.variantId }, query: { page, pageSize: 15 } } })), ...keepOld,
  });
  return (
    <Dialog title="Stock history" wide onClose={onClose}>
      <p className="mb-4"><strong>{item.name}</strong><br />{variantName(item)}, SKU {item.sku}</p>
      <QueryView query={query} loading={<SkeletonRows rows={4} />}>
        {(d) => (d.items.length ? (
          <>
            <ul className="divide-y divide-line border-y border-line">
              {d.items.map((m) => (
                <li key={m.id} className="grid grid-cols-[4rem_1fr_auto] gap-3 py-2.5">
                  <span className={`text-base font-bold tabular-nums ${m.delta > 0 ? 'text-good' : 'text-danger'}`}>{m.delta > 0 ? '+' : '−'}{number(Math.abs(m.delta))}</span>
                  <div className="min-w-0">
                    <p className="break-words">{REASON[m.reason]}{m.note && m.note !== REASON[m.reason] && `: ${m.note}`}</p>
                    <p className="text-muted">{dateTime(m.createdAt)}{m.adminName && `, ${m.adminName}`}{m.orderNumber && <>, <Link to={`/orders?q=${encodeURIComponent(m.orderNumber)}`} className={textLink}>{m.orderNumber}</Link></>}</p>
                  </div>
                  <span className="text-muted tabular-nums">{number(m.balanceAfter)} left</span>
                </li>
              ))}
            </ul>
            <Pager {...d} onPage={setPage} />
          </>
        ) : <p className="text-muted">Nothing has changed yet.</p>)}
      </QueryView>
    </Dialog>
  );
}
