import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, call, client, messageOf, type Schemas } from '@/api/client';
import { Button, Icon, Input, Select, Sheet, Textarea } from '@/components/ui';
import { choiceText } from '@/lib/format';
import { useUi } from '@/stores/ui';
import { Thumb } from './parts';

type Order = Schemas['OrderDetail'];
type Item = Schemas['OrderItem'];
const Problem = ({ error }: { error: unknown }) => (error ? <p role="alert" className="font-semibold text-danger">{messageOf(error)}</p> : null);
function useSaved(orderId: string) {
  const qc = useQueryClient();
  return (o?: Order) => {
    if (o) qc.setQueryData(['order', orderId], o); else void qc.invalidateQueries({ queryKey: ['order', orderId] });
    void qc.invalidateQueries({ queryKey: ['orders'] });
  };
}

const CANCEL = ['I ordered by mistake', 'I want a different colour or size', 'The address is wrong', 'It will arrive too late', 'I found something else', 'Another reason'];
export function CancelSheet({ order, onClose }: { order: Order; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [more, setMore] = useState('');
  const [missing, setMissing] = useState('');
  const saved = useSaved(order.id);
  const toast = useUi((s) => s.toast);
  const m = useMutation({
    mutationFn: (text: string) => call(client.POST('/orders/{id}/cancel', { params: { path: { id: order.id } }, body: { reason: text } })),
    onSuccess: (o) => { saved(o); toast('Your order is cancelled.'); onClose(); },
  });
  const submit = () => {
    const text = [reason === 'Another reason' ? '' : reason, more.trim()].filter(Boolean).join('. ');
    if (!text) return setMissing(reason ? 'Tell us a little more.' : 'Choose a reason.');
    m.mutate(text);
  };
  return (
    <Sheet open onClose={onClose} title="Cancel this order?" footer={<div className="flex flex-wrap gap-3"><Button busy={m.isPending} onClick={submit}>Cancel order</Button><Button look="outline" onClick={onClose}>Keep order</Button></div>}>
      <div className="grid gap-5">
        <p>{order.paymentMethod === 'ONLINE' ? 'We will refund the full amount to the account you paid from.' : 'You have not been charged.'}</p>
        <Select label="Why are you cancelling?" value={reason} error={missing && !reason ? missing : undefined} onChange={(e) => setReason(e.target.value)}><option value="" disabled>Choose a reason</option>{CANCEL.map((r) => <option key={r}>{r}</option>)}</Select>
        <Textarea label={reason === 'Another reason' ? 'Your reason' : 'Anything to add? (optional)'} placeholder="A few words are enough" maxLength={200} value={more} error={missing && reason ? missing : undefined} onChange={(e) => setMore(e.target.value)} />
        <Problem error={m.error} />
      </div>
    </Sheet>
  );
}

const RETURN = ['It arrived damaged', 'I received the wrong item', 'It looks different from the photos', 'The colour does not suit me', 'The size does not fit', 'Another reason'];
interface Pick { quantity: number; variantId: string }
export function ReturnSheet({ order, onClose }: { order: Order; onClose: () => void }) {
  const [type, setType] = useState<'RETURN' | 'EXCHANGE'>('RETURN');
  const [picks, setPicks] = useState<Record<string, Pick>>(() => (order.items.length === 1 ? { [order.items[0]!.id]: { quantity: 1, variantId: '' } } : {}));
  const [reason, setReason] = useState('');
  const [comments, setComments] = useState('');
  const [upi, setUpi] = useState('');
  const [shown, setShown] = useState(false);
  const saved = useSaved(order.id);
  const toast = useUi((s) => s.toast);
  const exchange = type === 'EXCHANGE';
  const cash = order.paymentMethod === 'COD' && !exchange;
  const slugs = [...new Set(order.items.flatMap((i) => (picks[i.id] && i.slug ? [i.slug] : [])))];
  const products = useQueries({ queries: slugs.map((slug) => ({ queryKey: ['product', slug], enabled: exchange, queryFn: () => call(client.GET('/products/{slug}', { params: { path: { slug } } })) })) });
  const optionsFor = (i: Item) => products[slugs.indexOf(i.slug ?? '')];
  const chosen = order.items.filter((i) => picks[i.id]);
  const m = useMutation({
    mutationFn: () => call(client.POST('/orders/{id}/return', { params: { path: { id: order.id } }, body: { type, reason, comments: comments.trim(), refundTo: cash ? upi.trim() : '', items: chosen.map((i) => ({ orderItemId: i.id, quantity: picks[i.id]!.quantity, exchangeVariantId: exchange ? picks[i.id]!.variantId : null })) } })),
    onSuccess: (o) => { saved(o); toast(exchange ? 'Exchange requested. We will reply soon.' : 'Return requested. We will reply soon.'); onClose(); },
  });
  const errors = {
    items: chosen.length ? '' : 'Choose at least one item.', reason: reason ? '' : 'Choose a reason.', more: reason === 'Another reason' && !comments.trim() ? 'Tell us what is wrong.' : '',
    upi: cash && !/^[\w.-]{2,}@[a-z][\w.-]+$/i.test(upi.trim()) ? 'Enter a UPI ID, such as name@bank.' : '', variant: exchange && chosen.some((i) => !picks[i.id]!.variantId),
  };
  const submit = () => { setShown(true); if (!Object.values(errors).some(Boolean)) m.mutate(); };
  const set = (id: string, p: Partial<Pick> | null) => setPicks((old) => { const next = { ...old }; if (p) next[id] = { quantity: 1, variantId: '', ...old[id], ...p }; else delete next[id]; return next; });
  const say = (s: string) => (shown && s ? s : undefined);
  return (
    <Sheet open onClose={onClose} title={order.exchangeEnabled ? 'Return or exchange' : 'Return items'} footer={<Button className="w-full" busy={m.isPending} onClick={submit}>{exchange ? 'Request exchange' : 'Request return'}</Button>}>
      <div className="grid gap-6">
        {order.exchangeEnabled && <fieldset className="grid grid-cols-2 border border-line"><legend className="sr-only">What would you like?</legend>
          {([['RETURN', 'Get a refund'], ['EXCHANGE', 'Exchange']] as const).map(([id, label]) => <label key={id} className="flex min-h-12 cursor-pointer items-center justify-center px-2 text-center font-semibold has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-2"><input type="radio" name="type" className="sr-only" checked={type === id} onChange={() => setType(id)} />{label}</label>)}
        </fieldset>}
        <fieldset><legend className="font-semibold">Which items?</legend>
          {order.items.map((i) => {
            const p = picks[i.id];
            const options = optionsFor(i);
            const others = options?.data?.variants.filter((v) => v.id !== i.variantId) ?? [];
            return (
              <div key={i.id} className="border-b border-line py-4">
                <label className="flex cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 shrink-0 accent-primary" checked={!!p} onChange={(e) => set(i.id, e.target.checked ? {} : null)} /><Thumb image={i.image} className="w-12" /><span>{i.name}<span className="block text-sm text-muted">{choiceText(i)}</span></span></label>
                {p && <div className="mt-3 grid gap-4 pl-8">
                  {i.quantity > 1 && <Select label="How many?" value={p.quantity} onChange={(e) => set(i.id, { quantity: Number(e.target.value) })}>{Array.from({ length: i.quantity }, (_, n) => <option key={n}>{n + 1}</option>)}</Select>}
                  {exchange && (!i.slug || options?.error ? <p className="text-danger">This saree is no longer sold, so it cannot be exchanged. Ask for a refund instead.</p>
                    : options?.isPending ? <p className="text-muted" role="status">Loading colours and sizes</p>
                      : <Select label="Exchange for" value={p.variantId} error={shown && !p.variantId ? 'Choose the colour or size you want instead.' : undefined} onChange={(e) => set(i.id, { variantId: e.target.value })}>
                        <option value="" disabled>{others.some((v) => v.stock >= p.quantity) ? 'Choose a colour or size' : 'Nothing else is in stock'}</option>
                        {others.map((v) => <option key={v.id} value={v.id} disabled={v.stock < p.quantity}>{choiceText(v)}{v.stock < p.quantity ? ' (out of stock)' : ''}</option>)}
                      </Select>)}
                </div>}
              </div>
            );
          })}
          {say(errors.items) && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{errors.items}</p>}
        </fieldset>
        <Select label="What is the reason?" value={reason} error={say(errors.reason)} onChange={(e) => setReason(e.target.value)}><option value="" disabled>Choose a reason</option>{RETURN.map((r) => <option key={r}>{r}</option>)}</Select>
        <Textarea label={reason === 'Another reason' ? 'Tell us more' : 'Tell us more (optional)'} placeholder="What is wrong, and where on the piece" maxLength={1000} value={comments} error={say(errors.more)} onChange={(e) => setComments(e.target.value)} />
        {cash && <Input label="UPI ID for your refund" placeholder="name@bank" autoCapitalize="none" value={upi} hint="You paid in cash, so we send the refund to this UPI ID." error={say(errors.upi) ?? (m.error instanceof ApiError ? m.error.fields.refundTo : undefined)} onChange={(e) => setUpi(e.target.value)} />}
        {!cash && !exchange && <p className="text-muted">The refund goes to the account you paid from, after we receive and check the items.</p>}
        <Problem error={m.error} />
      </div>
    </Sheet>
  );
}

export function ReviewSheet({ item, orderId, onClose }: { item: Item; orderId: string; onClose: () => void }) {
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [missing, setMissing] = useState(false);
  const saved = useSaved(orderId);
  const toast = useUi((s) => s.toast);
  const m = useMutation({
    mutationFn: () => call(client.POST('/reviews', { body: { orderItemId: item.id, rating, title: title.trim(), body: body.trim() } })),
    onSuccess: () => { saved(); toast('Thank you. Your review appears once the store has checked it.'); onClose(); },
  });
  return (
    <Sheet open onClose={onClose} title="Write a review" footer={<Button className="w-full" busy={m.isPending} onClick={() => (rating ? m.mutate() : setMissing(true))}>Send review</Button>}>
      <div className="grid gap-5">
        <p className="font-semibold">{item.name}</p>
        <fieldset><legend className="font-semibold">Your rating</legend>
          <div className="mt-1 flex">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="grid size-12 cursor-pointer place-items-center text-accent has-focus-visible:outline-2"><input type="radio" name="rating" className="sr-only" checked={rating === n} onChange={() => { setRating(n); setMissing(false); }} /><Icon name="star" className="size-8" filled={n <= rating} /><span className="sr-only">{n} out of 5</span></label>)}</div>
          {missing && <p role="alert" className="text-sm font-semibold text-danger">Choose a rating.</p>}
        </fieldset>
        <Input label="Title (optional)" placeholder="Sum it up in a few words" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
        <Textarea label="What did you think of it? (optional)" placeholder="The colour, the feel, the drape" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
        <Problem error={m.error} />
      </div>
    </Sheet>
  );
}
