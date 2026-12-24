import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { call, client, messageOf, type Schemas } from '@/api/client';
import { Button, Icon, type IconName } from '@/components/ui';
import { Title } from '@/components/ornament';
import { rupees } from '@/lib/format';

const iconFor = (words: string): IconName => (/deliver|ship|dispatch/i.test(words) ? 'truck' : /return|exchange/i.test(words) ? 'back' : /pay|secure|cash|cod/i.test(words) ? 'card' : /help|ask|support|whatsapp/i.test(words) ? 'chat' : 'check');
/** Only what the owner has set: her own promises, the return window and the free delivery amount. */
export function Promises({ site }: { site: Schemas['Site'] | undefined }) {
  if (!site) return null;
  const items = [...site.store.promises];
  const has = (word: RegExp) => items.some((p) => word.test(`${p.title} ${p.text}`));
  if (site.returnsDays > 0 && !has(/return/i)) items.push({ title: `${site.returnsDays} days to return`, text: `Ask for a return${site.exchangeEnabled ? ' or an exchange' : ''} from your order page after delivery.` });
  if (site.freeAbovePaise !== null && !has(/free delivery/i)) items.push({ title: 'Free delivery on larger orders', text: site.freeAbovePaise === 0 ? 'We do not charge for delivery.' : `On orders of ${rupees(site.freeAbovePaise)} or more.` });
  if (!items.length) return null;
  return (
    <ul aria-label="What we promise" className="grid gap-6 border-line md:col-span-2 md:grid-cols-2 lg:col-span-1 lg:grid-cols-1 lg:border-l lg:pl-10">
      {items.map((p) => <li key={p.title} className="flex items-center gap-4"><span className="grid size-14 shrink-0 place-items-center rounded-full bg-sunken text-accent"><Icon name={iconFor(p.title)} className="size-7" /></span><div><h3 className="font-sans text-base leading-snug font-semibold tracking-normal">{p.title}</h3><p className="mt-0.5 text-sm text-muted">{p.text}</p></div></li>)}
    </ul>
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
    <section aria-labelledby="home-news" className="container-page grid items-center gap-6 py-10 md:grid-cols-[1fr_1.3fr] md:gap-12">
      <Title id="home-news" text="An email when new pieces arrive. Nothing else.">Stay in touch</Title>
      <div aria-live="polite">
        {join.isSuccess ? <p className="text-h3 font-display">Thank you. We will write to {email.trim()} when new pieces arrive.</p> : (
          <form onSubmit={submit} noValidate>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input type="email" aria-label="Email address" aria-invalid={!!problem} aria-describedby={problem ? 'news-problem' : undefined} placeholder="Enter your email address" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className="min-h-13 w-full rounded-lg border border-muted/60 bg-surface px-5 placeholder:text-muted" />
              <Button type="submit" busy={join.isPending} className="min-h-13 rounded-lg whitespace-nowrap">Join the list</Button>
            </div>
            {problem && <p id="news-problem" role="alert" className="mt-2 text-sm font-semibold text-danger">{problem}</p>}
          </form>
        )}
      </div>
    </section>
  );
}
