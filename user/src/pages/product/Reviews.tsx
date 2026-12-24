import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, call, client, messageOf, type Schemas } from '@/api/client';
import { Button, Icon, Input, Textarea } from '@/components/ui';
import { date } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';

type Product = Schemas['ProductDetail'];
export const Stars = ({ value, className = 'size-4' }: { value: number; className?: string }) => (
  <span role="img" aria-label={`${value} out of 5`} className="inline-flex text-accent">{[1, 2, 3, 4, 5].map((n) => <Icon key={n} name="star" filled={n <= Math.round(value)} className={className} />)}</span>
);

/** Finds this product among the customer's delivered orders. Only a received item can be reviewed. */
async function boughtItem(product: Product) {
  const { items } = await call(client.GET('/orders', { params: { query: { pageSize: 50 } } }));
  const got = items.filter((o) => ['DELIVERED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED'].includes(o.status) && o.items.some((i) => i.productId === product.id)).slice(0, 5);
  const orders = await Promise.all(got.map((o) => call(client.GET('/orders/{id}', { params: { path: { id: o.id } } }))));
  const mine = orders.filter((o) => o.deliveredAt).flatMap((o) => o.items).filter((i) => i.productId === product.id);
  return { open: mine.find((i) => !i.review) ?? null, given: mine.find((i) => i.review)?.review ?? null };
}
function ReviewForm({ itemId, onDone }: { itemId: string; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const send = useMutation({
    mutationFn: async () => {
      if (!rating) throw new Error('Choose a rating.');
      return call(client.POST('/reviews', { body: { orderItemId: itemId, rating, title, body } }));
    }, onSuccess: onDone,
  });
  const fields = send.error instanceof ApiError ? send.error.fields : {};
  return (
    <form noValidate className="space-y-4 bg-surface p-5 sm:p-7" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <h3>Review your saree</h3>
      <fieldset>
        <legend className="mb-1 text-[15px] font-semibold">Your rating</legend>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="grid size-11 cursor-pointer place-items-center text-accent has-focus-visible:outline-2 has-focus-visible:outline-accent">
              <input type="radio" name="rating" className="sr-only" checked={rating === n} onChange={() => { setRating(n); send.reset(); }} /><Icon name="star" filled={n <= rating} className="size-7" /><span className="sr-only">{n} out of 5</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Input label="Title (optional)" placeholder="Sum it up in a few words" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} error={fields.title} />
      <Textarea label="What should others know? (optional)" placeholder="The colour, the feel, the drape" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} error={fields.body} />
      {send.isError && <p role="alert" className="font-semibold text-danger">{messageOf(send.error)}</p>}
      <Button type="submit" busy={send.isPending}>Send review</Button>
    </form>
  );
}
export function Reviews({ product: p }: { product: Product }) {
  const user = useSession((s) => s.user);
  const toast = useUi((s) => s.toast);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const key = ['orders', 'review', p.id];
  const bought = useQuery({ queryKey: key, enabled: !!user, queryFn: () => boughtItem(p) });
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mt-20 grid gap-8 lg:grid-cols-[320px_1fr] lg:gap-16">
      <div>
        <h2 id="reviews-title">Reviews</h2>
        {p.rating !== null && p.reviewCount > 0 ? <p className="mt-4 flex items-center gap-3"><strong className="font-display text-4xl">{p.rating.toFixed(1)}</strong><span><Stars value={p.rating} /><span className="block text-sm text-muted">{p.reviewCount} {p.reviewCount === 1 ? 'review' : 'reviews'}</span></span></p>
          : <p className="mt-3 text-muted">No reviews yet.</p>}
        <p className="mt-3 text-sm text-muted">Reviews come only from customers who received this item.</p>
        {bought.data?.open && !open && <Button look="outline" className="mt-5" onClick={() => setOpen(true)}>Write a review</Button>}
        {bought.data?.given?.status === 'PENDING' && <p className="mt-4 text-sm font-semibold">Thank you. Your review will appear once the store has checked it.</p>}
      </div>
      <div className="space-y-8">
        {open && bought.data?.open && <ReviewForm itemId={bought.data.open.id} onDone={() => { setOpen(false); toast('Review sent. It will appear once the store has checked it.'); void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ['order'] }); }} />}
        {p.reviews.length > 0 && <ul>{p.reviews.map((r) => (
          <li key={r.id} className="border-t border-line py-6 last:border-b">
            <div className="flex flex-wrap items-center gap-x-3"><Stars value={r.rating} /><strong>{r.name}</strong><time dateTime={r.createdAt} className="text-sm text-muted">{date(r.createdAt)}</time></div>
            {r.title && <h3 className="mt-2 font-sans text-base tracking-normal">{r.title}</h3>}{r.body && <p className="mt-1 max-w-[70ch] whitespace-pre-line">{r.body}</p>}
          </li>
        ))}</ul>}
      </div>
    </section>
  );
}
