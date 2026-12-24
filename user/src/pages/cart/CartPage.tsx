import { useNavigate } from 'react-router';
import { CartLines, CartTotals, SavedLines } from '@/components/cart/CartLines';
import { Button, Empty, Failed, LinkButton, Meta, Skeleton } from '@/components/ui';
import { useCart } from '@/hooks/data';
import { useSession } from '@/stores/session';

export default function CartPage() {
  const { cart, lines, saved, count, isError, error, refetch } = useCart();
  const user = useSession((s) => s.user);
  const navigate = useNavigate();
  const stopped = lines.some((l) => l.problem || l.isSample);
  return (
    <div className="container-page py-8 lg:py-14">
      <Meta title="Your cart" />
      <h1>Your cart</h1>
      {!cart && isError ? <Failed error={error} retry={() => void refetch()} />
        : !cart ? <Loading />
          : lines.length === 0 ? <><Empty title="Nothing in your cart yet" text={saved.length ? 'Move something back from your saved items, or keep looking.' : 'Find a saree you love and it will wait for you here.'}><LinkButton to="/shop">Shop all sarees</LinkButton>{user && <LinkButton look="outline" to="/wishlist">Open wishlist</LinkButton>}</Empty><SavedLines /></>
            : (
              <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-16">
                <div><p className="mb-3 text-muted">{count} {count === 1 ? 'item' : 'items'}</p><CartLines /><div className="hidden lg:block"><SavedLines /></div></div>
                <section aria-labelledby="summary" className="self-start bg-surface p-5 sm:p-7 lg:sticky lg:top-28">
                  <h2 id="summary" className="mb-5 text-h3">Order summary</h2>
                  <CartTotals />
                  {stopped && <p role="alert" className="mt-4 text-sm font-semibold text-danger">Some items need your attention before you can check out.</p>}
                  <Button className="mt-5 w-full" disabled={stopped} onClick={() => void navigate('/checkout')}>{user ? 'Go to checkout' : 'Log in and check out'}</Button>
                  <LinkButton look="quiet" to="/shop" className="mt-2 w-full">Keep shopping</LinkButton>
                </section>
                <div className="lg:hidden"><SavedLines /></div>
              </div>
            )}
    </div>
  );
}
function Loading() {
  return (
    <div role="status" className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-16">
      <span className="sr-only">Loading your cart</span>
      <div className="space-y-5">{[0, 1].map((i) => <div key={i} className="flex gap-4"><Skeleton className="aspect-[3/4] w-24 sm:w-32" /><div className="flex-1 space-y-3"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-11 w-36" /></div></div>)}</div>
      <Skeleton className="h-80" />
    </div>
  );
}
