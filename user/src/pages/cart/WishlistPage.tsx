import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { call, client, messageOf, type Schemas } from '@/api/client';
import { CardSkeleton, ProductCard } from '@/components/ProductCard';
import { Button, Empty, Failed, LinkButton, Meta, Sheet } from '@/components/ui';
import { useCart, useWishlist } from '@/hooks/data';
import { choiceText } from '@/lib/format';
import { useUi } from '@/stores/ui';

const grid = 'mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6';
export default function WishlistPage() {
  const wishlist = useWishlist();
  const { add } = useCart();
  const toast = useUi((s) => s.toast);
  const [choosing, setChoosing] = useState<Schemas['ProductDetail'] | null>(null);

  const put = async (product: { id: string; name: string }, variantId: string) => {
    try { await add.mutateAsync({ variantId }); } catch { return; /* the cart hook has already said why */ }
    setChoosing(null);
    if (wishlist.has(product.id)) wishlist.toggle(product.id);
    toast(`${product.name} moved to your cart.`, { action: { label: 'View cart', to: '/cart' } });
  };
  const open = useMutation({
    mutationFn: (slug: string) => call(client.GET('/products/{slug}', { params: { path: { slug } } })),
    onSuccess: async (p) => {
      const ready = p.variants.filter((v) => v.stock > 0);
      // Never pick a colour or size for someone when there is more than one.
      if (p.variants.length === 1 && ready[0]) await put(p, ready[0].id);
      else if (ready.length) setChoosing(p);
      else toast('This item has just gone out of stock.', { tone: 'error' });
    },
    onError: (e) => toast(messageOf(e), { tone: 'error' }),
  });
  return (
    <div className="container-page py-8 lg:py-14">
      <Meta title="Your wishlist" />
      <h1>Your wishlist</h1>
      {wishlist.isPending ? <div role="status" className={grid}><span className="sr-only">Loading your wishlist</span>{[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}</div>
        : wishlist.isError ? <Failed error={wishlist.error} retry={() => void wishlist.refetch()} />
          : wishlist.items.length === 0 ? <Empty title="No sarees saved yet" text="Tap the heart on any saree to keep it here while you decide."><LinkButton to="/shop">Shop all sarees</LinkButton></Empty>
            : (
              <ul className={grid}>
                {wishlist.items.map((p) => (
                  <li key={p.id} className="flex flex-col">
                    <div className="flex-1"><ProductCard product={p} sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw" /></div>
                    {p.isSample ? null : p.stock === 0 ? <LinkButton look="outline" to={`/product/${p.slug}`} className="mt-3 w-full px-2">Notify me</LinkButton>
                      : <Button look="outline" className="mt-3 w-full px-2" busy={open.isPending && open.variables === p.slug} onClick={() => open.mutate(p.slug)}>Move to cart</Button>}
                  </li>
                ))}
              </ul>
            )}
      <Sheet open={!!choosing} onClose={() => setChoosing(null)} title="Choose one" side="center">
        <p className="mb-4 text-muted">{choosing?.name}</p>
        <ul className="space-y-2">
          {choosing?.variants.map((v) => (
            <li key={v.id}>
              <button type="button" disabled={v.stock === 0 || add.isPending} onClick={() => void put(choosing, v.id)} className="flex min-h-12 w-full items-center gap-3 rounded-sm border border-muted/60 px-4 text-left hover:border-ink disabled:opacity-50">
                <span className="size-6 rounded-full border border-line" style={{ background: v.colourHex }} aria-hidden="true" />
                <span className="flex-1 font-semibold">{choiceText(v)}</span>
                <span className="text-sm text-muted">{v.stock === 0 ? 'Out of stock' : v.lowStock ? `Only ${v.stock} left` : 'In stock'}</span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}
