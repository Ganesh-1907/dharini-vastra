import { Link } from 'react-router';
import { LotusStem } from '@/components/ornament';
import { Icon } from '@/components/ui';
import { useSite } from '@/hooks/data';
import { phoneText } from '@/lib/format';
import { socialLinks } from '@/lib/social';

const column = 'flex min-h-11 w-fit items-center underline-offset-4 hover:underline lg:min-h-9';
const contact = 'flex min-h-11 w-fit items-center gap-3 underline-offset-4 hover:underline lg:min-h-9';
const mark = 'size-5 shrink-0 text-soft-gold';
export function Footer() {
  const { data } = useSite();
  const pages = data?.pages ?? [];
  const s = data?.store;
  const social = socialLinks(s);
  return (
    <footer className="relative isolate overflow-hidden bg-deep pb-[var(--tabbar)] text-on-deep lg:pb-0">
      <LotusStem className="absolute right-0 bottom-14 -z-10 w-56 text-gold opacity-60 max-xl:hidden" />
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.9fr_1fr_1fr_1fr] xl:grid-cols-[1.9fr_1fr_1fr_1fr_120px]">
        <div>
          <Link to="/" className="flex w-fit items-center gap-4"><img src="/logo.webp" alt="" width="80" height="80" loading="lazy" className="size-20 shrink-0 object-contain" /><span><span className="block font-display text-2xl leading-tight text-soft-gold xl:text-3xl">{s?.name ?? 'Dharini Vastra'}</span><span className="block text-on-deep">{s?.tagline || 'Wear the Elegance'}</span></span></Link>
          {(s?.email || s?.phone || s?.address) && (
            <address className="mt-5 not-italic">
              {s.email && <a className={contact} href={`mailto:${s.email}`}><Icon name="mail" className={mark} /><span className="[overflow-wrap:anywhere]">{s.email}</span></a>}
              {s.phone && <a className={contact} href={`tel:${s.phone.replace(/\s/g, '')}`}><Icon name="phone" className={mark} />{phoneText(s.phone)}</a>}
              {s.address && <p className="flex max-w-xs gap-3 py-2"><Icon name="pin" className={mark} /><span className="whitespace-pre-line">{s.address}</span></p>}
            </address>
          )}
          {social.length > 0 && (
            <ul aria-label="Social media" className="mt-4 flex flex-wrap gap-3">
              {social.map((l) => <li key={l.name}><a href={l.url} target="_blank" rel="noopener noreferrer" aria-label={l.name} title={l.name} className="grid size-11 place-items-center rounded-full border border-soft-gold/60 text-soft-gold hover:bg-soft-gold hover:text-deep"><Icon name={l.icon} className="size-5" /></a></li>)}
            </ul>
          )}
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
        </div></nav>
      </div>
      <p className="container-page border-t border-gold/50 py-5 text-sm text-on-deep/75">© {new Date().getFullYear()} {s?.name ?? 'Dharini Vastra'}. All rights reserved.</p>
    </footer>
  );
}
