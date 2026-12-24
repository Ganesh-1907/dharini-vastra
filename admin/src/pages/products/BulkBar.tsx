import { useState } from 'react';
import { api, call } from '@/api/client';
import { useAction } from '@/api/query';
import { count } from '@/lib/format';
import { Button } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { FormDialog } from '@/ui/dialog';
import { Field, NumberBox } from '@/ui/fields';

type Body = NonNullable<Parameters<typeof send>[0]>;
const send = (body: { ids: string[]; action: 'publish' | 'unpublish' | 'feature' | 'unfeature' | 'new' | 'not-new' | 'trend' | 'untrend' | 'delete' | 'price-percent'; percent?: number }) => call(api.POST('/admin/products/bulk', { body }));
const ACTIONS: [Exclude<Body['action'], 'delete' | 'price-percent'>, string][] = [['publish', 'Publish'], ['unpublish', 'Unpublish'], ['new', 'Add to new arrivals'], ['not-new', 'Take out of new arrivals'], ['trend', 'Add to trending'], ['untrend', 'Take out of trending'], ['feature', 'Add to collection'], ['unfeature', 'Take out of collection']];

function PriceDialog({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const [percent, setPercent] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const save = useAction(send, { toastErrors: false, done: (r) => r.message, onDone });
  const submit = () => {
    const wrong = !percent ? 'Enter a percentage, such as 10 or -5.' : percent < -9000 || percent > 50_000 ? 'Enter between -90 and 500.' : '';
    setProblem(wrong);
    if (percent && !wrong) save.mutate({ ids, action: 'price-percent', percent: percent / 100 });
  };
  return (
    <FormDialog title={`Change the price of ${count(ids.length, 'product')}`} submit="Change prices" onClose={onClose} onSubmit={submit} busy={save.isPending} error={save.error}>
      <Field label="Change by" error={problem} hint="Use a minus sign to lower prices. New prices are rounded to a whole rupee, and the MRP goes up only if the price passes it.">
        {(a) => <NumberBox {...a} scale={100} negative suffix="%" value={percent} onChange={setPercent} placeholder="10 or -10" autoFocus />}
      </Field>
    </FormDialog>
  );
}

export function BulkBar({ ids, onDone }: { ids: string[]; onDone: () => void }) {
  const confirm = useConfirm();
  const [pricing, setPricing] = useState(false);
  const run = useAction(send, { done: (r) => r.message, onDone });
  const remove = async () => {
    if (await confirm({ title: `Delete ${count(ids.length, 'product')}?`, body: <p>Products that customers have ordered are archived instead, so old orders stay readable. The rest are deleted for good.</p>, action: `Delete ${count(ids.length, 'product')}`, danger: true })) run.mutate({ ids, action: 'delete' });
  };
  return (
    <div role="group" aria-label="Change the selected products" className="sticky top-14 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-gold bg-surface p-2.5 md:top-0">
      <p role="status" className="mr-2 font-bold">{count(ids.length, 'product')} selected</p>
      {ACTIONS.map(([action, label]) => <Button key={action} busy={run.isPending && run.variables.action === action} disabled={run.isPending} onClick={() => run.mutate({ ids, action })}>{label}</Button>)}
      <Button disabled={run.isPending} onClick={() => setPricing(true)}>Change price</Button>
      <Button look="danger-outline" busy={run.isPending && run.variables.action === 'delete'} disabled={run.isPending} onClick={() => void remove()}>Delete</Button>
      <Button look="quiet" onClick={onDone}>Clear selection</Button>
      {pricing && <PriceDialog ids={ids} onClose={() => setPricing(false)} onDone={() => { setPricing(false); onDone(); }} />}
    </div>
  );
}
