import { useState } from 'react';
import { api, call } from '@/api/client';
import { useAction } from '@/api/query';
import { number } from '@/lib/format';
import { FormDialog } from '@/ui/dialog';
import { Field, NumberBox } from '@/ui/fields';

export interface StockItem { id: string; name: string; stock: number }
const MODES = [['add', 'Add'], ['remove', 'Remove'], ['set', 'Set to']] as const;
type Mode = (typeof MODES)[number][0];
const REASONS: Record<Mode, string> = { add: 'New stock arrived', remove: 'Damaged piece', set: 'Counted the shelf' };

/** Adds, removes or sets stock. The server keeps the reason in the item's history. */
export function StockDialog({ item, start = 'add', onClose, onSaved }: { item: StockItem; start?: Mode | 'zero'; onClose: () => void; onSaved?: (stock: number) => void }) {
  const zero = start === 'zero';
  const [mode, setMode] = useState<Mode>(zero ? 'set' : start);
  const [amount, setAmount] = useState<number | null>(zero ? 0 : null);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<{ amount?: string; reason?: string }>({});
  const save = useAction(
    (body: { delta?: number; setTo?: number; reason: string }) => call(api.POST('/admin/inventory/{id}/adjust', { params: { path: { id: item.id } }, body })),
    { toastErrors: false, done: (r) => `${item.name} now has ${number(r.stock)} in stock`, onDone: (r) => { onSaved?.(r.stock); onClose(); } },
  );
  const after = amount === null ? null : mode === 'set' ? amount : item.stock + (mode === 'add' ? amount : -amount);
  const submit = () => {
    const found = {
      ...((amount === null || (mode !== 'set' && !amount)) && { amount: 'Enter how many pieces.' }),
      ...(amount !== null && amount > 100_000 && { amount: 'Enter 1,00,000 or less.' }),
      ...(after !== null && after < 0 && { amount: `Only ${number(item.stock)} in stock.` }),
      ...(!reason.trim() && { reason: 'Enter a reason.' }),
    };
    setProblem(found);
    if (Object.keys(found).length || amount === null) return;
    save.mutate({ reason, ...(mode === 'set' ? { setTo: amount } : { delta: mode === 'add' ? amount : -amount }) });
  };
  return (
    <FormDialog title={zero ? 'Mark out of stock' : 'Adjust stock'} submit={zero ? 'Mark out of stock' : 'Save stock'} onClose={onClose} onSubmit={submit} busy={save.isPending} error={save.error}>
      <p><strong>{item.name}</strong><br />In stock now: {number(item.stock)}</p>
      {!zero && (
        <>
          <fieldset>
            <legend className="mb-1 font-semibold">What changed?</legend>
            <div className="flex flex-wrap gap-x-5">
              {MODES.map(([value, label]) => (
                <label key={value} className="flex min-h-11 items-center gap-2"><input type="radio" name="mode" className="size-4.5" checked={mode === value} onChange={() => setMode(value)} />{label}</label>
              ))}
            </div>
          </fieldset>
          <Field label="Pieces" error={problem.amount} hint={after !== null && after >= 0 ? `Stock will be ${number(after)}.` : undefined}>
            {(a) => <NumberBox {...a} value={amount} onChange={setAmount} placeholder="10" autoFocus />}
          </Field>
        </>
      )}
      <Field label="Reason" error={problem.reason} hint="Kept in the stock history.">
        {(a) => <input {...a} className="control" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={zero ? 'For example: sold in the shop' : `For example: ${REASONS[mode].toLowerCase()}`} />}
      </Field>
    </FormDialog>
  );
}
