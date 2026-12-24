import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { ApiError, call, client, type Schemas } from '@/api/client';
import { Button, Input, Meta } from '@/components/ui';
import { date } from '@/lib/format';
import { applyErrors, mobileField } from '@/lib/forms';
import { CodeStep } from '@/pages/auth/parts';
import { useSession } from '@/stores/session';
import { Courier, Thumb, Timeline } from './parts';

const schema = z.object({ number: z.string().trim().toUpperCase().regex(/^DV-\d{4}-\d{6}$/, 'Order numbers look like DV-2026-000001.'), phone: mobileField });
type Values = z.infer<typeof schema>;

export default function Track() {
  const [params] = useSearchParams();
  const user = useSession((s) => s.user);
  const [sent, setSent] = useState<(Values & { testCode: string | null }) | null>(null);
  const [found, setFound] = useState<{ token: string; order: Schemas['Tracking'] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { number: params.get('number') ?? '', phone: '' } });
  const request = async (v: Values) => setSent({ ...v, ...(await call(client.POST('/track/request', { body: v }))) });
  const submit = handleSubmit(async (v) => { setProblem(null); try { await request(v); } catch (e) { setProblem(applyErrors(e, setError, ['number', 'phone'])); } });
  const again = () => { setFound(null); setSent(null); };
  return (
    <div className="container-page max-w-3xl py-12">
      <Meta title="Track your order" description="Follow your Dharini Vastra order with its number and your mobile number." />
      <h1>Track your order</h1>
      {found ? <Result {...found} onDone={again} /> : <div className="mt-8 max-w-md">
        {/* Kept in the page so that going back keeps what was typed. */}
        <form noValidate hidden={!!sent} onSubmit={(e) => void submit(e)}><div className="grid gap-5">
          <p className="text-muted">{user ? <>Your orders are also in <Link className="link" to="/account/orders">my orders</Link>.</> : 'You do not need to log in. We send a code to your mobile number.'}</p>
          <Input label="Order number" placeholder="DV-2026-000001" autoCapitalize="characters" error={errors.number?.message} {...register('number')} />
          <Input label="Mobile number on the order" placeholder="98765 43210" type="tel" inputMode="tel" autoComplete="tel-national" error={errors.phone?.message} {...register('phone')} />
          {problem && <p role="alert" className="font-semibold text-danger">{problem}</p>}
          <Button type="submit" busy={isSubmitting}>Send code</Button>
        </div></form>
        {sent && <CodeStep intro="If the order and mobile number match, a code is on its way to your phone." testCode={sent.testCode} action="Show my order" onBack={() => setSent(null)} backLabel="Change the details" onResend={() => request({ number: sent.number, phone: sent.phone })}
          onVerify={async (code) => setFound(await call(client.POST('/track/verify', { body: { number: sent.number, phone: sent.phone, code } })))} />}
      </div>}
    </div>
  );
}
function Result({ token, order, onDone }: { token: string; order: Schemas['Tracking']; onDone: () => void }) {
  const q = useQuery({ queryKey: ['track', order.number, token], initialData: order, staleTime: 20_000, refetchInterval: (s) => (s.state.error ? false : 30_000), queryFn: () => call(client.POST('/track/refresh', { body: { token } })) });
  const o = q.data;
  const ended = q.error instanceof ApiError && q.error.status === 401;
  return (
    <div className="mt-8">
      <p className="text-lg"><strong className="tabular-nums">{o.number}</strong>, placed on {date(o.placedAt)}, going to {o.city}</p>
      {ended && <p role="status" className="mt-3 text-muted">Updates have stopped to keep your order private. Ask for a new code to see the latest.</p>}
      <div className="mt-8 grid gap-10 sm:grid-cols-2">
        <div aria-live="polite"><Timeline status={o.status} history={o.history} /></div>
        <div className="grid h-fit gap-6"><Courier order={o} /><ul className="divide-y divide-line">{o.items.map((i, n) => <li key={n} className="flex items-center gap-4 py-3"><Thumb image={i.image} /><span>{i.name}<span className="block text-sm text-muted">{i.colour}, quantity {i.quantity}</span></span></li>)}</ul></div>
      </div>
      <Button look="outline" className="mt-8" onClick={onDone}>Track another order</Button>
    </div>
  );
}
