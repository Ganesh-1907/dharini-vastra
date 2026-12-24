import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { api, call } from '@/api/client';
import { ApiError } from '@/api/errors';
import { useAction } from '@/api/query';
import type { Coupon, CouponInput } from '@/api/types';
import { date, indiaDay, number, rupees } from '@/lib/format';
import { showServerErrors } from '@/lib/form-errors';
import { MAX_PAISE, maybeNumber, textUpTo, wholeNumber } from '@/lib/form-schema';
import type { Tone } from '@/lib/labels';
import { Badge } from '@/ui/badge';
import { Button, IconButton } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { FormDialog } from '@/ui/dialog';
import { CheckField, MoneyField, NumberField, TextField } from '@/ui/fields';
import { PageHeader } from '@/ui/page';
import { Empty, QueryView } from '@/ui/states';
import { DataTable, type Column } from '@/ui/table';

const MANY = 1_000_000;
const CouponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, 'Use 3 to 20 letters and numbers, with no spaces.'),
  description: textUpTo(200),
  type: z.enum(['PERCENT', 'FLAT']),
  value: wholeNumber(1, MAX_PAISE, 'Enter how much the coupon takes off.'),
  maxDiscountPaise: maybeNumber(1, MAX_PAISE, 'Enter an amount, or leave this empty.'),
  minOrderPaise: maybeNumber(0, MAX_PAISE, 'Enter an amount, or leave this empty.'),
  usageLimit: maybeNumber(1, MANY, 'Enter 1 or more, or leave this empty.'),
  perUserLimit: wholeNumber(1, 100, 'Enter a number from 1 to 100.'),
  startsAt: z.string(), endsAt: z.string(),
  active: z.boolean(),
}).superRefine((c, ctx) => {
  if (c.type === 'PERCENT' && (c.value ?? 0) > 100) ctx.addIssue({ code: 'custom', path: ['value'], message: 'A percentage cannot be more than 100.' });
  if (c.startsAt && c.endsAt && c.startsAt > c.endsAt) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'The end date is before the start date.' });
});
type CouponForm = z.input<typeof CouponSchema>;

const BLANK: CouponForm = { code: '', description: '', type: 'PERCENT', value: null, maxDiscountPaise: null, minOrderPaise: null, usageLimit: null, perUserLimit: 1, startsAt: '', endsAt: '', active: true };
/** Dates come back as moments in time. They are sent as the day in India, or they would move back on every save. */
const toForm = (c: Coupon): CouponForm => ({
  code: c.code, description: c.description, type: c.type, value: c.value, maxDiscountPaise: c.maxDiscountPaise, minOrderPaise: c.minOrderPaise || null, usageLimit: c.usageLimit, perUserLimit: c.perUserLimit,
  startsAt: c.startsAt ? indiaDay(c.startsAt) : '', endsAt: c.endsAt ? indiaDay(c.endsAt) : '', active: c.active,
});
const toInput = (c: CouponForm): CouponInput => ({
  ...c, value: c.value ?? 0, maxDiscountPaise: c.type === 'PERCENT' ? c.maxDiscountPaise : null, minOrderPaise: c.minOrderPaise ?? 0, perUserLimit: c.perUserLimit ?? 1,
  startsAt: c.startsAt || null, endsAt: c.endsAt || null,
});
const update = (id: string, body: CouponInput) => call(api.PUT('/admin/coupons/{id}', { params: { path: { id } }, body }));

function CouponDialog({ coupon, onClose }: { coupon: Coupon | null; onClose: () => void }) {
  const form = useForm({ resolver: zodResolver(CouponSchema), defaultValues: coupon ? toForm(coupon) : BLANK });
  const { control } = form;
  const type = useWatch({ control, name: 'type' });
  const save = useAction((body: CouponInput) => (coupon ? update(coupon.id, body) : call(api.POST('/admin/coupons', { body }))), {
    toastErrors: false, done: (_, b) => `${b.code} is saved`, onDone: onClose,
  });
  const submit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync(toInput(values));
    } catch (e) {
      showServerErrors(form, e);
      if (e instanceof ApiError && e.code === 'code_taken') form.setError('code', { type: 'server', message: e.message }, { shouldFocus: true });
    }
  });
  const pickType = (next: CouponForm['type']) => {
    if (next === type) return;
    form.setValue('type', next, { shouldDirty: true });
    // 10 percent must not turn into 10 paise.
    form.setValue('value', null);
    form.setValue('maxDiscountPaise', null);
    form.clearErrors(['value', 'maxDiscountPaise']);
  };
  return (
    <FormDialog title={coupon ? `Edit ${coupon.code}` : 'Add a coupon'} submit="Save coupon" onClose={onClose} onSubmit={() => void submit()} busy={save.isPending} message={form.formState.errors.root?.server?.message}>
      <TextField control={control} name="code" label="Code" maxLength={20} placeholder="For example: DIWALI10" hint="What customers type at checkout. Capital and small letters count as the same." />
      <TextField control={control} name="description" label="Note" maxLength={200} placeholder="For example: 10% off for Diwali" />
      <fieldset>
        <legend className="font-semibold">Kind of discount</legend>
        <div className="flex flex-wrap gap-x-5">
          {([['PERCENT', 'Percentage'], ['FLAT', 'Fixed amount']] as const).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2"><input type="radio" name="coupon-type" className="size-4.5" checked={type === value} onChange={() => pickType(value)} />{label}</label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {type === 'PERCENT' ? (
          <>
            <NumberField key="percent" control={control} name="value" label="Percentage off" placeholder="10" suffix="%" />
            <MoneyField control={control} name="maxDiscountPaise" label="Most it can take off" placeholder="1,000" hint="Leave empty for no limit." />
          </>
        ) : <MoneyField key="flat" control={control} name="value" label="Amount off" placeholder="500" />}
        <MoneyField control={control} name="minOrderPaise" label="Smallest order" placeholder="2,000" hint="Leave empty for any order." />
        <NumberField control={control} name="perUserLimit" label="Uses for each customer" placeholder="1" />
        <NumberField control={control} name="usageLimit" label="Uses in total" placeholder="100" hint="Leave empty for no limit." />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={control} name="startsAt" type="date" label="First day" hint="Leave empty to start now." />
        <TextField control={control} name="endsAt" type="date" label="Last day" hint="Works until the end of this day." />
      </div>
      <CheckField control={control} name="active" label="Switched on" hint="Customers can use it on the days above." />
    </FormDialog>
  );
}

function stateOf(c: Coupon, now: number): { label: string; tone: Tone } {
  if (!c.active) return { label: 'Off', tone: 'plain' };
  if (c.endsAt && Date.parse(c.endsAt) < now) return { label: 'Ended', tone: 'plain' };
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return { label: 'Used up', tone: 'plain' };
  if (c.startsAt && Date.parse(c.startsAt) > now) return { label: 'Not started', tone: 'info' };
  return { label: 'On', tone: 'good' };
}
function days(c: Coupon) {
  if (c.startsAt && c.endsAt) return `${date(c.startsAt)} to ${date(c.endsAt)}`;
  if (c.startsAt) return `From ${date(c.startsAt)}`;
  return c.endsAt ? `Until ${date(c.endsAt)}` : 'Any day';
}

export default function CouponsPage() {
  const query = useQuery({ queryKey: ['coupons'], queryFn: () => call(api.GET('/admin/coupons')) });
  const [open, setOpen] = useState<Coupon | 'new' | null>(null);
  const [now] = useState(() => Date.now());
  const ask = useConfirm();
  const toggle = useAction((c: Coupon) => update(c.id, toInput({ ...toForm(c), active: !c.active })), { done: (_, c) => (c.active ? `${c.code} is switched off` : `${c.code} is switched on`) });
  const remove = useAction((c: Coupon) => call(api.DELETE('/admin/coupons/{id}', { params: { path: { id: c.id } } })), { done: (_, c) => `${c.code} is deleted` });
  const confirmRemove = async (c: Coupon) => {
    if (await ask({ title: `Delete ${c.code}?`, body: <p>This cannot be undone. A coupon that customers have used cannot be deleted, only switched off.</p>, action: 'Delete coupon', danger: true })) remove.mutate(c);
  };
  const columns: Column<Coupon>[] = [
    { id: 'code', header: 'Code', lead: true, cell: (c) => <><strong>{c.code}</strong>{c.description && <span className="block text-muted">{c.description}</span>}</> },
    { id: 'state', header: 'State', cell: (c) => <Badge {...stateOf(c, now)} /> },
    { id: 'discount', header: 'Discount', cell: (c) => <>{c.type === 'FLAT' ? `${rupees(c.value)} off` : `${c.value}% off`}{c.type === 'PERCENT' && c.maxDiscountPaise !== null && <span className="block text-muted">up to {rupees(c.maxDiscountPaise)}</span>}</> },
    { id: 'min', header: 'Smallest order', cell: (c) => (c.minOrderPaise ? rupees(c.minOrderPaise) : 'Any') },
    { id: 'days', header: 'Days', cell: days },
    { id: 'used', header: 'Used', right: true, cell: (c) => (c.usageLimit === null ? number(c.usedCount) : `${number(c.usedCount)} of ${number(c.usageLimit)}`) },
    { id: 'actions', header: 'Actions', lead: true, cell: (c) => (
      <div className="flex flex-wrap items-center gap-1 md:justify-end">
        <Button look="quiet" aria-label={`Edit ${c.code}`} onClick={() => setOpen(c)}>Edit</Button>
        <Button look="quiet" aria-label={`Switch ${c.active ? 'off' : 'on'} ${c.code}`} disabled={toggle.isPending} onClick={() => toggle.mutate(c)}>{c.active ? 'Switch off' : 'Switch on'}</Button>
        <IconButton label={`Delete ${c.code}`} icon="trash" disabled={remove.isPending} onClick={() => void confirmRemove(c)} />
      </div>
    ) },
  ];
  const add = <Button look="primary" icon="plus" onClick={() => setOpen('new')}>Add coupon</Button>;
  return (
    <>
      <PageHeader title="Coupons" note="Codes that customers type in the cart for a discount.">{add}</PageHeader>
      <QueryView query={query}>
        {(list) => (list.length ? <DataTable caption="Coupons" rows={list} columns={columns} idOf={(c) => c.id} /> : <Empty title="No coupons yet">Add one for a festival, or for a customer you want to thank.</Empty>)}
      </QueryView>
      {open && <CouponDialog coupon={open === 'new' ? null : open} onClose={() => setOpen(null)} />}
    </>
  );
}
