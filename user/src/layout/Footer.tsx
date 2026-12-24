import { Link } from 'react-router';
import { ZariLine } from '@/components/ornament';
import { useSite } from '@/hooks/data';

const column = 'flex min-h-11 w-fit items-center underline-offset-4 hover:underline lg:min-h-9';
export function Footer() {
  const { data } = useSite();
  const pages = data?.pages ?? [];
  const s = data?.store;
  const social = [['Instagram', s?.instagram], ['Facebook', s?.facebook]].filter((x): x is [string, string] => /^https:\/\//.test(x[1] ?? ''));
  return (
    <footer className="mt-24 bg-sunken pb-[var(--tabbar)] lg:pb-0">
      <ZariLine />
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div>
          <img src="/logo.webp" alt="Dharini Vastra" width="120" height="120" loading="lazy" className="size-28 object-contain" />
          <p className="mt-3 font-display text-2xl">{s?.tagline || 'Wear the Elegance'}</p>
          {s?.address && <p className="mt-2 max-w-xs whitespace-pre-line text-muted">{s.address}</p>}
        </div>
        <nav aria-label="Shop"><h2 className="text-xl">Shop</h2><div className="mt-2">
          {data?.categories.map((c) => <Link key={c.slug} className={column} to={`/shop?category=${c.slug}`}>{c.name}</Link>)}
          <Link className={column} to="/shop?newArrival=true">New arrivals</Link>
        </div></nav>
        <nav aria-label="Help"><h2 className="text-xl">Help</h2><div className="mt-2">
          <Link className={column} to="/track">Track an order</Link><Link className={column} to="/contact">Contact</Link>
          {pages.filter((p) => ['faq', 'saree-care', 'shipping', 'returns'].includes(p.slug)).map((p) => <Link key={p.slug} className={column} to={`/${p.slug}`}>{p.title}</Link>)}
        </div></nav>
        <nav aria-label="About"><h2 className="text-xl">About</h2><div className="mt-2">
          {pages.filter((p) => ['about', 'privacy', 'terms', 'photo-credits'].includes(p.slug)).map((p) => <Link key={p.slug} className={column} to={`/${p.slug}`}>{p.title}</Link>)}
          {social.map(([name, url]) => <a key={name} className={column} href={url} target="_blank" rel="noopener noreferrer">{name}</a>)}
        </div></nav>
      </div>
      <p className="container-page border-t border-line py-5 text-sm text-muted">© {new Date().getFullYear()} {s?.name ?? 'Dharini Vastra'}. All rights reserved.</p>
    </footer>
  );
}
