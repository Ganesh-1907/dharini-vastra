import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { call, client, messageOf, type Schemas } from '@/api/client';
import { Button, Input, LinkButton } from '@/components/ui';
import { rupees } from '@/lib/format';

const tips = [
  ['Silk', 'Wrap it in cotton or muslin, never plastic, and refold along new lines every few months.'],
  ['Cotton', 'Wash it on its own in cold water the first few times, then dry it in the shade.'],
  ['Georgette and organza', 'Do not wring. Roll the cloth in a towel to take out the water.'],
] as const;
export const Care = () => (
  <section aria-labelledby="home-care" className="container-page grid gap-10 py-16 md:grid-cols-12 md:py-28">
    <div className="md:col-span-5"><h2 id="home-care">Keep it for the next generation</h2><p className="mt-4 max-w-md text-muted">A little care goes a long way. Always check the wash care on the product page first.</p><LinkButton to="/saree-care" look="outline" className="mt-7">Read the care guide</LinkButton></div>
    <dl className="md:col-span-6 md:col-start-7">{tips.map(([name, text]) => <div key={name} className="border-t border-line py-5 last:border-b"><dt className="font-display text-h3 leading-tight font-semibold">{name}</dt><dd className="mt-1.5 text-muted">{text}</dd></div>)}</dl>
  </section>
);

/** Only what the owner has set: her own promises, the return window and the free delivery amount. */
export function Promises({ site }: { site: Schemas['Site'] | undefined }) {
  if (!site) return null;
  const items = [...site.store.promises];
  const has = (word: RegExp) => items.some((p) => word.test(`${p.title} ${p.text}`));
  if (site.returnsDays > 0 && !has(/return/i)) items.push({ title: `${site.returnsDays} days to return`, text: `Ask for a return${site.exchangeEnabled ? ' or an exchange' : ''} from your order page after delivery.` });
  if (site.freeAbovePaise !== null && !has(/free delivery/i)) items.push({ title: 'Free delivery on larger orders', text: site.freeAbovePaise === 0 ? 'We do not charge for delivery.' : `On orders of ${rupees(site.freeAbovePaise)} or more.` });
  if (!items.length) return null;
  return (
    <section aria-label="What we promise" className="bg-sunken"><ul className="container-page grid gap-8 py-12 sm:grid-cols-2 md:py-16 lg:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
      {items.map((p) => <li key={p.title}><h3>{p.title}</h3><p className="mt-1.5 max-w-xs text-[15px] text-muted">{p.text}</p></li>)}
    </ul></section>
  );
}

export function Newsletter() {
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState('');
  const join = useMutation({ mutationFn: () => call(client.POST('/newsletter', { body: { email: email.trim() } })), onError: (e) => setProblem(messageOf(e)) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setProblem('Enter your full email address, like name@example.com.');
    setProblem('');
    join.mutate();
  };
  return (
    <section aria-labelledby="home-news" className="container-page grid items-start gap-8 py-16 md:grid-cols-2 md:gap-16 md:py-24">
      <div><h2 id="home-news">Hear about new sarees first</h2><p className="mt-3 max-w-md text-muted">An email when new pieces arrive. Nothing else.</p></div>
      <div aria-live="polite">
        {join.isSuccess ? <p className="text-h3 font-display">Thank you. We will write to {email.trim()} when new pieces arrive.</p> : (
          <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
            <Input label="Email address" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={problem || undefined} />
            <Button type="submit" busy={join.isPending} className="sm:mt-[30px]">Join the list</Button>
          </form>
        )}
      </div>
    </section>
  );
}
