import { useState } from 'react';
import { api, call } from '@/api/client';
import { ApiError } from '@/api/errors';
import { useAction } from '@/api/query';
import type { ReturnRow } from '@/api/types';
import { number, rupees } from '@/lib/format';
import { variantName } from '@/lib/labels';
import { FormDialog } from '@/ui/dialog';
import { Check, Field, MONEY, NumberBox } from '@/ui/fields';

interface Props { item: ReturnRow; onClose: () => void }
const word = (r: ReturnRow) => (r.type === 'RETURN' ? 'return' : 'exchange');

export function DecideDialog({ item, approve, onClose }: Props & { approve: boolean }) {
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const save = useAction(() => call(api.POST('/admin/returns/{id}/decide', { params: { path: { id: item.id } }, body: { approve, note } })), { toastErrors: false, done: approve ? `${item.orderNumber}: ${word(item)} approved` : `${item.orderNumber}: ${word(item)} rejected`, onDone: onClose });
  const submit = () => {
    const missing = !approve && !note.trim();
    setProblem(missing ? 'Enter a reason.' : '');
    if (!missing) save.mutate();
  };
  const action = `${approve ? 'Approve' : 'Reject'} ${word(item)}`;
  return (
    <FormDialog title={`${action} for ${item.orderNumber}`} submit={action} danger={!approve} onClose={onClose} onSubmit={submit} busy={save.isPending} error={save.error}>
      <p>{approve ? 'The customer will be asked to keep the item ready with its tags.' : 'The order goes back to delivered and the customer sees your reason.'}</p>
      <Field label={approve ? 'Message to the customer (optional)' : 'Reason'} error={problem} hint={approve ? 'For example, when the courier will collect it.' : undefined}>
        {(a) => <textarea {...a} rows={3} maxLength={500} className="control py-2" placeholder="A short note" value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
    </FormDialog>
  );
}

export function ReceiveDialog({ item, onClose }: Props) {
  const [restock, setRestock] = useState<string[]>([]);
  const save = useAction(() => call(api.POST('/admin/returns/{id}/receive', { params: { path: { id: item.id } }, body: { restockItemIds: restock } })), { toastErrors: false, done: `${item.orderNumber}: marked as received`, onDone: onClose });
  return (
    <FormDialog title={`Item received for ${item.orderNumber}`} submit="Mark as received" onClose={onClose} onSubmit={() => save.mutate()} busy={save.isPending} error={save.error}>
      <fieldset>
        <legend>Look over each piece. Tick the ones that can go back on sale; the rest stay out of stock. This cannot be changed later.</legend>
        <div className="mt-2">
          {item.items.map((i) => (
            <Check key={i.id} label={`Put ${number(i.quantity)} back in stock: ${i.name}`} hint={`${variantName(i)}, SKU ${i.sku}`} checked={restock.includes(i.id)} onChange={(on) => setRestock((l) => (on ? [...l, i.id] : l.filter((x) => x !== i.id)))} />
          ))}
        </div>
      </fieldset>
    </FormDialog>
  );
}

export function RefundReturnDialog({ item, onClose }: Props) {
  const [amount, setAmount] = useState<number | null>(item.suggestedRefundPaise || null);
  const [reference, setReference] = useState('');
  const [problem, setProblem] = useState<Record<string, string>>({});
  const save = useAction((amountPaise: number) => call(api.POST('/admin/returns/{id}/refund', { params: { path: { id: item.id } }, body: { amountPaise, reference } })), { toastErrors: false, done: (_r, paise) => `Refund of ${rupees(paise)} ${item.paidByCash ? 'recorded' : 'started'}`, onDone: onClose });
  const submit = () => {
    const found = { ...(!amount && { amountPaise: 'Enter an amount.' }), ...(item.paidByCash && !reference.trim() && { reference: 'Enter the transfer reference.' }) };
    setProblem(found);
    if (amount && !Object.keys(found).length) save.mutate(amount);
  };
  const errors: Record<string, string> = { ...(save.error instanceof ApiError ? save.error.fields : {}), ...problem };
  return (
    <FormDialog title={`Refund ${item.orderNumber}`} submit={amount ? `Refund ${rupees(amount)}` : 'Refund'} danger onClose={onClose} onSubmit={submit} busy={save.isPending} error={save.error}>
      {item.paidByCash
        ? <p>This order was paid in cash. Send the money{item.refundTo && <> to <strong className="break-all">{item.refundTo}</strong></>} first, then record it here.</p>
        : <p>The money goes back to the account the customer paid from. This cannot be undone.</p>}
      <Field label="Amount" error={errors.amountPaise} hint={`The pieces cost ${rupees(item.suggestedRefundPaise)} after any coupon. Delivery is not included.`}>{(a) => <NumberBox {...a} {...MONEY} placeholder="500" value={amount} onChange={setAmount} />}</Field>
      <Field label={item.paidByCash ? 'UPI or bank transfer reference' : 'Reference (optional)'} error={errors.reference}>{(a) => <input {...a} className="control" maxLength={100} placeholder="The number on the payment receipt" value={reference} onChange={(e) => setReference(e.target.value)} />}</Field>
    </FormDialog>
  );
}
