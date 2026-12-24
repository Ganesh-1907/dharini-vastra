import { useState } from 'react';
import { api, call } from '@/api/client';
import { ApiError } from '@/api/errors';
import { useAction } from '@/api/query';
import type { PaymentRow } from '@/api/types';
import { rupees } from '@/lib/format';
import { FormDialog } from '@/ui/dialog';
import { Field, MONEY, NumberBox } from '@/ui/fields';

export const canRefund = (p: PaymentRow) => ['CAPTURED', 'COD_COLLECTED', 'PARTIALLY_REFUNDED'].includes(p.status) && p.refundedPaise < p.amountPaise;

/** Refunds all or part of a payment. Cash is sent back by hand, so its transfer reference is recorded. */
export function RefundDialog({ payment, onClose }: { payment: PaymentRow; onClose: () => void }) {
  const left = payment.amountPaise - payment.refundedPaise;
  const cash = payment.provider === 'cod';
  const [amount, setAmount] = useState<number | null>(left);
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [problem, setProblem] = useState<Record<string, string>>({});
  const refund = useAction(
    (body: { amountPaise: number; reason: string; reference: string }) => call(api.POST('/admin/payments/{id}/refund', { params: { path: { id: payment.id } }, body })),
    { toastErrors: false, done: (_r, body) => (cash ? `Refund of ${rupees(body.amountPaise)} recorded` : `Refund of ${rupees(body.amountPaise)} started`), onDone: onClose },
  );
  const submit = () => {
    const found = {
      ...(!amount && { amountPaise: 'Enter an amount.' }),
      ...(amount && amount > left && { amountPaise: `Only ${rupees(left)} can still be refunded.` }),
      ...(!reason.trim() && { reason: 'Enter a reason.' }),
      ...(cash && !reference.trim() && { reference: 'Enter the transfer reference.' }),
    };
    setProblem(found);
    if (!Object.keys(found).length && amount) refund.mutate({ amountPaise: amount, reason, reference });
  };
  const errors: Record<string, string> = { ...(refund.error instanceof ApiError ? refund.error.fields : {}), ...problem };
  return (
    <FormDialog title={`Refund ${payment.orderNumber ?? 'payment'}`} submit={amount ? `Refund ${rupees(amount)}` : 'Refund'} danger onClose={onClose} onSubmit={submit} busy={refund.isPending} error={refund.error}>
      <p>{payment.customer} paid {rupees(payment.amountPaise)}. {payment.refundedPaise > 0 && `${rupees(payment.refundedPaise)} has already been refunded. `}{cash ? 'Send the money by UPI or bank transfer first, then record it here.' : 'The money goes back to the card, bank or UPI account they paid from. This cannot be undone.'}</p>
      <Field label="Amount" error={errors.amountPaise} hint={`Up to ${rupees(left)}. Enter less for a part refund.`}>{(a) => <NumberBox {...a} {...MONEY} placeholder="500" value={amount} onChange={setAmount} />}</Field>
      <Field label="Reason" error={errors.reason}>{(a) => <input {...a} className="control" maxLength={200} placeholder="For example: border was damaged" value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      <Field label={cash ? 'UPI or bank transfer reference' : 'Reference (optional)'} error={errors.reference}>{(a) => <input {...a} className="control" maxLength={100} placeholder="The number on the payment receipt" value={reference} onChange={(e) => setReference(e.target.value)} />}</Field>
    </FormDialog>
  );
}
