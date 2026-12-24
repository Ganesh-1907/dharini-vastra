import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { call, client, type Schemas } from '@/api/client';
import { arrival } from '@/lib/format';
import { applyErrors, mobileField, required } from '@/lib/forms';
import { useSession } from '@/stores/session';
import { Button, Input, Select } from './ui';

type Address = Schemas['Address'];
const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'] as const satisfies readonly Schemas['AddressInput']['state'][];
const PIN = /^[1-8]\d{5}$/;
const schema = z.object({
  name: required('Enter the full name.', 80), phone: mobileField, pincode: z.string().trim().regex(PIN, 'Enter a valid 6-digit PIN code.'),
  line1: required('Enter the house number and street.'), line2: z.string().trim().max(160, 'Use at most 160 characters.'), landmark: z.string().trim().max(100, 'Use at most 100 characters.'),
  city: required('Enter the city.', 80), state: z.enum(STATES, 'Choose a state.'), isDefault: z.boolean(),
});
type Values = z.infer<typeof schema>;
const NAMES = ['name', 'phone', 'pincode', 'line1', 'line2', 'landmark', 'city', 'state'] as const;

export function DeliveryHint({ pincode }: { pincode: string }) {
  const valid = PIN.test(pincode.trim());
  const q = useQuery({ queryKey: ['delivery', pincode.trim()], enabled: valid, queryFn: () => call(client.GET('/delivery/{pincode}', { params: { path: { pincode: pincode.trim() } } })) });
  if (!valid || !q.data) return null;
  return q.data.serviceable
    ? <span role="status">Delivered between {arrival(q.data.minDays, q.data.maxDays)}. {q.data.codAvailable ? 'Cash on delivery is available.' : 'Online payment only.'}</span>
    : <span role="status" className="font-semibold text-danger">We do not deliver to this PIN code yet.</span>;
}

/** Adds or changes an address. Gives back the whole list and the address that was saved. */
export function AddressForm({ address, onSaved, onCancel, saveLabel = 'Save address' }: { address?: Address; onSaved: (saved: Address, all: Address[]) => void; onCancel?: () => void; saveLabel?: string }) {
  const qc = useQueryClient();
  const user = useSession((s) => s.user);
  const [problem, setProblem] = useState<string | null>(null);
  const { register, handleSubmit, setError, control, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: address ? { ...address, phone: address.phone.replace(/^\+91/, ''), state: address.state as Values['state'] }
      : { name: user?.name ?? '', phone: user?.phone?.replace(/^\+91/, '') ?? '', pincode: '', line1: '', line2: '', landmark: '', city: '', isDefault: false },
  });
  const pincode = useWatch({ control, name: 'pincode' });
  const save = handleSubmit(async (body) => {
    setProblem(null);
    try {
      const before = new Set((qc.getQueryData<Address[]>(['addresses']) ?? []).map((a) => a.id));
      const all = await call(address ? client.PUT('/me/addresses/{id}', { params: { path: { id: address.id } }, body }) : client.POST('/me/addresses', { body }));
      qc.setQueryData(['addresses'], all);
      const saved = address ? all.find((a) => a.id === address.id) : all.find((a) => !before.has(a.id) && a.line1 === body.line1 && a.pincode === body.pincode) ?? all.find((a) => !before.has(a.id));
      onSaved(saved ?? all[0]!, all);
    } catch (e) { setProblem(applyErrors(e, setError, NAMES)); }
  });
  return (
    <form noValidate onSubmit={(e) => void save(e)} className="grid gap-5 sm:grid-cols-2">
      <Input label="Full name" placeholder="Who will receive it" autoComplete="name" error={errors.name?.message} {...register('name')} />
      <Input label="Mobile number" placeholder="98765 43210" type="tel" inputMode="tel" autoComplete="tel-national" hint="The courier calls this number." error={errors.phone?.message} {...register('phone')} />
      <Input label="PIN code" placeholder="560001" inputMode="numeric" maxLength={6} autoComplete="postal-code" error={errors.pincode?.message} hint={<DeliveryHint pincode={pincode} />} {...register('pincode')} />
      <Input label="City or town" placeholder="For example: Bengaluru" autoComplete="address-level2" error={errors.city?.message} {...register('city')} />
      <div className="sm:col-span-2"><Input label="House number and street" placeholder="For example: 12, Temple Street" autoComplete="address-line1" error={errors.line1?.message} {...register('line1')} /></div>
      <Input label="Area (optional)" placeholder="For example: Malleshwaram" autoComplete="address-line2" error={errors.line2?.message} {...register('line2')} />
      <Input label="Landmark (optional)" placeholder="For example: near the park" error={errors.landmark?.message} {...register('landmark')} />
      <div className="sm:col-span-2">
        <Select label="State" autoComplete="address-level1" error={errors.state?.message} defaultValue={address?.state ?? ''} {...register('state')}>
          <option value="" disabled>Choose a state</option>{STATES.map((s) => <option key={s}>{s}</option>)}
        </Select>
      </div>
      {!address?.isDefault && <label className="flex min-h-11 items-center gap-3 sm:col-span-2"><input type="checkbox" className="size-5 accent-primary" {...register('isDefault')} />Use as my default address</label>}
      {problem && <p role="alert" className="font-semibold text-danger sm:col-span-2">{problem}</p>}
      <div className="flex flex-wrap gap-3 sm:col-span-2"><Button type="submit" busy={isSubmitting}>{saveLabel}</Button>{onCancel && <Button look="quiet" onClick={onCancel}>Cancel</Button>}</div>
    </form>
  );
}
export function AddressText({ address: a }: { address: Schemas['AddressSnapshot'] }) {
  return <address className="not-italic"><strong>{a.name}</strong><br />{[a.line1, a.line2, a.landmark].filter(Boolean).join(', ')}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2')}</address>;
}
