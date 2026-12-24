import { Link } from 'react-router';
import { Lotus, LotusStem } from '@/components/ornament';
import { useSite } from '@/hooks/data';

const column = 'flex min-h-11 w-fit items-center underline-offset-4 hover:underline lg:min-h-9';
export function Footer() {
  const { data } = useSite();
  const pages = data?.pages ?? [];
  const s = data?.store;
  const social = [['Instagram', s?.instagram], ['Facebook', s?.facebook]].filter((x): x is [string, string] => /^https:\/\//.test(x[1] ?? ''));
  return (
    <footer className="relative isolate overflow-hidden bg-deep pb-[var(--tabbar)] text-on-deep lg:pb-0">
      <LotusStem className="absolute right-0 bottom-14 -z-10 w-56 text-gold opacity-60 max-lg:hidden" />
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_160px]">
        <div>
          <Link to="/" className="inline-block text-center text-soft-gold"><Lotus line className="mx-auto w-14" /><span className="mt-1 block font-display text-3xl">{s?.name ?? 'Dharini Vastra'}</span><span className="block text-on-deep">{s?.tagline || 'Wear the Elegance'}</span></Link>
          {s?.address && <p className="mt-2 max-w-xs whitespace-pre-line text-on-deep/75">{s.address}</p>}
        </div>
        <nav aria-label="Shop"><h2 className="text-lg text-soft-gold">Shop</h2><div className="mt-2">
          {data?.categories.map((c) => <Link key={c.slug} className={column} to={`/shop?category=${c.slug}`}>{c.name}</Link>)}
          <Link className={column} to="/shop?newArrival=true">New arrivals</Link>
        </div></nav>
        <nav aria-label="Help"><h2 className="text-lg text-soft-gold">Help</h2><div className="mt-2">
          <Link className={column} to="/track">Track an order</Link><Link className={column} to="/contact">Contact</Link>
          {pages.filter((p) => ['faq', 'saree-care', 'shipping', 'returns'].includes(p.slug)).map((p) => <Link key={p.slug} className={column} to={`/${p.slug}`}>{p.title}</Link>)}
        </div></nav>
        <nav aria-label="About"><h2 className="text-lg text-soft-gold">About</h2><div className="mt-2">
          {pages.filter((p) => ['about', 'privacy', 'terms'].includes(p.slug)).map((p) => <Link key={p.slug} className={column} to={`/${p.slug}`}>{p.title}</Link>)}
          {social.map(([name, url]) => <a key={name} className={column} href={url} target="_blank" rel="noopener noreferrer">{name}</a>)}
        </div></nav>
      </div>
      <p className="container-page border-t border-gold/50 py-5 text-sm text-on-deep/75">© {new Date().getFullYear()} {s?.name ?? 'Dharini Vastra'}. All rights reserved.</p>
    </footer>
  );
}
