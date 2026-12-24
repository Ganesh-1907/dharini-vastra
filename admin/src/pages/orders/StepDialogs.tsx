import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, call } from '@/api/client';
import { useAction } from '@/api/query';
import type { Order, OrderStatus } from '@/api/types';
import { showServerErrors } from '@/lib/form-errors';
import { ORDER_STATUS } from '@/lib/labels';
import { FormDialog } from '@/ui/dialog';
import { Field, TextField } from '@/ui/fields';

const STEPS = ['CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;
export type Step = (typeof STEPS)[number];
export const isStep = (s: OrderStatus): s is Step => (STEPS as readonly string[]).includes(s);
export const stepLabel = (s: Step) => `Mark as ${ORDER_STATUS[s].label.toLowerCase()}`;

const schema = (shipping: boolean) => z.object({
  note: z.string().trim().max(300),
  courierName: z.string().trim().max(80).refine((v) => !shipping || v, 'Enter the courier name.'),
  trackingNumber: z.string().trim().max(80).refine((v) => !shipping || v, 'Enter the tracking number.'),
  trackingUrl: z.string().trim().refine((v) => !v || (/^https?:\/\//.test(v) && URL.canParse(v)), 'Enter a full link starting with https://'),
});

export function StepDialog({ order, step, onClose }: { order: Order; step: Step; onClose: () => void }) {
  const shipping = step === 'SHIPPED';
  const form = useForm({ resolver: zodResolver(schema(shipping)), defaultValues: { note: '', courierName: order.courierName ?? '', trackingNumber: order.trackingNumber ?? '', trackingUrl: order.trackingUrl ?? '' } });
  const move = useAction(
    (body: z.output<ReturnType<typeof schema>>) => call(api.POST('/admin/orders/{id}/status', { params: { path: { id: order.id } }, body: { ...body, status: step } })),
    { toastErrors: false, done: `${order.number} is now ${ORDER_STATUS[step].label.toLowerCase()}`, onDone: onClose },
  );
  const submit = form.handleSubmit((v) => move.mutate(v, { onError: (e) => showServerErrors(form, e) }));
  return (
    <FormDialog title={stepLabel(step)} submit={stepLabel(step)} onClose={onClose} onSubmit={() => void submit()} busy={move.isPending} error={move.error}>
      <p>{order.customer.name} will be told about this. Steps cannot be taken back.</p>
      {shipping && (
        <>
          <TextField control={form.control} name="courierName" label="Courier" placeholder="For example: India Post" maxLength={80} list="couriers" />
          <datalist id="couriers">{['India Post', 'DTDC', 'Delhivery', 'Blue Dart', 'Professional Couriers', 'Ekart', 'Xpressbees'].map((c) => <option key={c} value={c} />)}</datalist>
          <TextField control={form.control} name="trackingNumber" label="Tracking number" placeholder="The number on the courier receipt" maxLength={80} />
          <TextField control={form.control} name="trackingUrl" label="Tracking link (optional)" type="url" placeholder="https://" />
        </>
      )}
      <TextField control={form.control} name="note" label="Note (optional)" placeholder="For example: packed with care, leaving tomorrow" hint="The customer sees this on the order timeline." maxLength={300} />
    </FormDialog>
  );
}

/** Fixes a mistyped tracking number while the parcel is on its way. */
export function CourierDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const form = useForm({ resolver: zodResolver(schema(true)), defaultValues: { note: '', courierName: order.courierName ?? '', trackingNumber: order.trackingNumber ?? '', trackingUrl: order.trackingUrl ?? '' } });
  const save = useAction(
    ({ courierName, trackingNumber, trackingUrl }: z.output<ReturnType<typeof schema>>) => call(api.PATCH('/admin/orders/{id}/courier', { params: { path: { id: order.id } }, body: { courierName, trackingNumber, trackingUrl } })),
    { toastErrors: false, done: 'Courier details saved', onDone: onClose },
  );
  const submit = form.handleSubmit((v) => save.mutate(v, { onError: (e) => showServerErrors(form, e) }));
  return (
    <FormDialog title="Correct courier details" submit="Save details" onClose={onClose} onSubmit={() => void submit()} busy={save.isPending} error={save.error}>
      <p>The customer sees the new details on the tracking page. No message is sent.</p>
      <TextField control={form.control} name="courierName" label="Courier" placeholder="For example: India Post" maxLength={80} />
      <TextField control={form.control} name="trackingNumber" label="Tracking number" placeholder="The number on the courier receipt" maxLength={80} />
      <TextField control={form.control} name="trackingUrl" label="Tracking link (optional)" type="url" placeholder="https://" />
    </FormDialog>
  );
}

export function CancelDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState('');
  const cancel = useAction(() => call(api.POST('/admin/orders/{id}/cancel', { params: { path: { id: order.id } }, body: { reason } })), { toastErrors: false, done: `${order.number} is cancelled`, onDone: onClose });
  const submit = () => {
    setProblem(reason.trim() ? '' : 'Enter a reason.');
    if (reason.trim()) cancel.mutate();
  };
  const online = order.payments.some((p) => p.provider !== 'cod' && ['CAPTURED', 'PARTIALLY_REFUNDED'].includes(p.status));
  return (
    <FormDialog title={`Cancel ${order.number}?`} submit="Cancel the order" danger onClose={onClose} onSubmit={submit} busy={cancel.isPending} error={cancel.error}>
      <p>The pieces go back into stock and the customer is told. {online && 'What they paid online is refunded in full straight away. '}This cannot be undone.</p>
      <Field label="Reason" error={problem} hint="The customer can see this.">{(a) => <input {...a} placeholder="For example: this piece is no longer available" className="control" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
    </FormDialog>
  );
}
