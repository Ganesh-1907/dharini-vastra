import { Link } from 'react-router';
import type { Schemas } from '@/api/client';
import { useWishlist } from '@/hooks/data';
import { Icon, Picture, Price, Skeleton, Stars } from './ui';

export function WishButton({ id, name, className = '' }: { id: string; name: string; className?: string }) {
  const { has, toggle, pending } = useWishlist();
  const on = has(id);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`} disabled={pending === id} onClick={() => toggle(id)} className={`grid size-11 place-items-center rounded-full bg-surface/90 text-accent ${className}`}>
      <Icon name="heart" filled={on} className="size-[22px]" />
    </button>
  );
}
export function ProductCard({ product: p, sizes = '(min-width: 1024px) 25vw, 50vw' }: { product: Schemas['ProductCard']; sizes?: string }) {
  const [front, drape] = p.images;
  const out = p.stock === 0;
  return (
    <article className="group relative h-full overflow-hidden rounded-lg border border-line bg-sunken">
      <Link to={`/product/${p.slug}`} className="block">
        <div className="relative aspect-[3/4] overflow-hidden">
          {front && <Picture url={front.url} alt={front.alt} sizes={sizes} className={`absolute inset-0 size-full ${out ? 'opacity-60' : ''}`} />}
          {drape && !out && <Picture url={drape.url} alt="" sizes={sizes} className="absolute inset-0 size-full opacity-0 [@media(hover:hover)]:group-hover:opacity-100" />}
          {(out || p.isSample) && <span className="absolute bottom-3 left-3 rounded-full bg-surface px-3 py-1 text-[13px] font-semibold">{out ? 'Out of stock' : 'Sample'}</span>}
        </div>
        <div className="p-3 lg:p-4">
          <h3 className="text-[17px] leading-snug tracking-normal lg:text-lg">{p.name}</h3>
          <p className="text-sm text-muted">{p.fabric}</p>
          <div className="mt-1.5"><Price price={p.pricePaise} mrp={p.mrpPaise} /></div>
          {p.rating !== null && p.reviewCount > 0 && <Stars value={p.rating} count={p.reviewCount} />}
        </div>
      </Link>
      <WishButton id={p.id} name={p.name} className="absolute top-2 right-2" />
    </article>
  );
}
export const CardSkeleton = () => <div><Skeleton className="aspect-[3/4]" /><Skeleton className="mt-3 h-4 w-3/4" /><Skeleton className="mt-2 h-4 w-1/3" /></div>;
