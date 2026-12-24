import { useMutation } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { ApiError, call, client, messageOf } from '@/api/client';
import { Button, Input } from '@/components/ui';
import { arrival, rupees } from '@/lib/format';
import { useSession } from '@/stores/session';

const KEY = 'dv-pincode';
const remembered = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };
export function DeliveryCheck({ amountPaise }: { amountPaise: number }) {
  const [pin, setPin] = useState(remembered);
  const id = useId();
  const check = useMutation({
    mutationFn: async (pincode: string) => {
      if (!/^[1-8]\d{5}$/.test(pincode)) throw new Error('Enter a valid 6-digit PIN code.');
      return call(client.GET('/delivery/{pincode}', { params: { path: { pincode } } }));
    },
    onSuccess: (_, pincode) => { try { localStorage.setItem(KEY, pincode); } catch { /* storage is off */ } },
  });
  const d = check.data;
  const free = d ? d.chargePaise === 0 || (d.freeAbovePaise !== null && amountPaise >= d.freeAbovePaise) : false;
  return (
    <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); check.mutate(pin); }} aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-h3">Delivery to you</h2>
      <div className="grid max-w-sm grid-cols-[1fr_auto] items-start gap-2">
        <Input label="PIN code" placeholder="560001" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); check.reset(); }} error={check.isError ? messageOf(check.error) : undefined} />
        <Button type="submit" look="outline" className="mt-[30px] px-5" busy={check.isPending}>Check</Button>
      </div>
      <div role="status" className="mt-3 text-[15px]">
        {d && (d.serviceable ? (
          <ul className="space-y-1">
            <li><strong>Arrives {arrival(d.minDays, d.maxDays)}</strong> if you order today.</li>
            <li>{free ? 'Free delivery.' : `Delivery costs ${rupees(d.chargePaise)}.${d.freeAbovePaise !== null ? ` Free on orders of ${rupees(d.freeAbovePaise)} or more.` : ''}`}</li>
            <li>{!d.codAvailable ? 'Cash on delivery is not available here.' : amountPaise > d.codMaxPaise ? `Cash on delivery is available on orders up to ${rupees(d.codMaxPaise)}.` : `Cash on delivery is available${d.codFeePaise ? ` for a ${rupees(d.codFeePaise)} fee` : ''}.`}</li>
          </ul>
        ) : <p className="font-semibold text-danger">We do not deliver to this PIN code yet.</p>)}
      </div>
    </form>
  );
}
export function NotifyMe({ variantId, choice }: { variantId: string; choice: string }) {
  const user = useSession((s) => s.user);
  const [contact, setContact] = useState(user?.email ?? user?.phone ?? '');
  const ask = useMutation({ mutationFn: () => call(client.POST('/stock-alerts', { body: { variantId, contact } })) });
  if (ask.isSuccess) return <p role="status" className="border-l-2 border-success pl-4 font-semibold">We will tell you at {contact} when {choice || 'this item'} is back in stock.</p>;
  const error = ask.error instanceof ApiError ? ask.error.fields.contact ?? ask.error.message : ask.error ? messageOf(ask.error) : undefined;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); ask.mutate(); }}>
      <p className="mb-3">Leave your email or mobile number and we will tell you when it is back.</p>
      <Input label="Email or mobile number" placeholder="you@example.com or 98765 43210" autoComplete="email" value={contact} onChange={(e) => { setContact(e.target.value); ask.reset(); }} error={error} />
      <Button type="submit" className="mt-3 w-full" busy={ask.isPending}>Notify me</Button>
    </form>
  );
}
