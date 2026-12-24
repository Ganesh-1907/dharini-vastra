import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Icon, Sheet, type IconName } from '@/components/ui';
import { useCart, useSite, useWishlist } from '@/hooks/data';
import { useSession } from '@/stores/session';
import { useUi, type Theme } from '@/stores/ui';

const next: Record<Theme, Theme> = { light: 'dark', dark: 'system', system: 'light' };
const themeName: Record<Theme, string> = { light: 'Light', dark: 'Dark', system: 'Same as device' };
const Count = ({ n }: { n: number }) => (n > 0 ? <span key={n} className="absolute top-1 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-soft-gold px-1 text-[11px] leading-none font-bold text-deep">{n > 99 ? '99+' : n}</span> : null);
const iconButton = 'relative grid size-11 place-items-center rounded-full hover:bg-on-deep/10';

export function ThemeButton({ className = iconButton }: { className?: string }) {
  const { theme, setTheme } = useUi();
  return <button type="button" className={className} onClick={() => setTheme(next[theme])} aria-label={`Theme: ${themeName[theme]}. Change to ${themeName[next[theme]]}`} title={`Theme: ${themeName[theme]}`}><Icon name={theme === 'light' ? 'sun' : theme === 'dark' ? 'moon' : 'auto'} className="size-[22px]" /></button>;
}

export function Header() {
  const { pathname, search } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  // On the home page the photograph runs up behind the menu.
  const over = pathname === '/' && !scrolled;
  const [menu, setMenu] = useState(false);
  const { data: site } = useSite();
  const { count } = useCart();
  const { items } = useWishlist();
  const user = useSession((s) => s.user);
  const { setCartOpen, setSearchOpen } = useUi();
  // Every category is in the phone menu. The bar has room for one, or three on wide screens.
  const links: { to: string; label: string; extra?: number }[] = [
    { to: '/', label: 'Home' }, { to: '/shop', label: 'Shop' }, ...(site?.categories ?? []).map((c, i) => ({ to: `/shop?category=${c.slug}`, label: c.name, extra: i })), { to: '/shop?newArrival=true', label: 'New arrivals' }, { to: '/about', label: 'Our story' },
  ];
  return (
    <header className={`fixed inset-x-0 top-0 z-40 pt-[var(--safe-t)] text-on-deep ${over ? 'header-shade' : 'bg-deep'}`}>
      <div className="container-page flex h-16 items-center gap-2 lg:h-20">
        <button type="button" className={`${iconButton} -ml-3 lg:hidden`} onClick={() => setMenu(true)} aria-label="Open menu"><Icon name="menu" /></button>
        <Link to="/" className="flex min-h-11 items-center gap-2.5" aria-label="Dharini Vastra, home">
          <img src="/logo.webp" alt="" width="48" height="48" className="size-10 object-contain lg:size-13" />
          <span className="hidden text-center min-[360px]:block"><span className="block font-display text-xl leading-tight text-soft-gold lg:text-2xl">Dharini Vastra</span><span className="block text-xs">{site?.store.tagline || 'Wear the Elegance'}</span></span>
        </Link>
        <nav aria-label="Main" className="mx-auto hidden items-center gap-7 lg:flex">
          {links.filter((l) => (l.extra ?? 0) < 3).map((l) => <Link key={l.to} to={l.to} aria-current={pathname + search === l.to ? 'page' : undefined} className={`${l.extra ? 'hidden xl:block ' : ''}border-b-2 border-transparent py-1.5 font-semibold hover:border-soft-gold aria-[current=page]:border-on-deep`}>{l.label}</Link>)}
        </nav>
        <div className="ml-auto flex items-center lg:ml-0">
          <button type="button" className={iconButton} onClick={() => setSearchOpen(true)} aria-label="Search"><Icon name="search" /></button>
          <span className="hidden sm:block"><ThemeButton /></span>
          <Link to={user ? '/account' : '/login'} className={`${iconButton} hidden lg:grid`} aria-label={user ? 'My account' : 'Log in'}><Icon name="user" /></Link>
          <Link to="/wishlist" className={`${iconButton} hidden lg:grid`} aria-label={`Wishlist, ${items.length} saved`}><Icon name="heart" /><Count n={items.length} /></Link>
          <button type="button" className={`${iconButton} -mr-2`} onClick={() => setCartOpen(true)} aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}><Icon name="bag" /><Count n={count} /></button>
        </div>
      </div>
      <Sheet open={menu} onClose={() => setMenu(false)} title="Menu">
        {/* Following any link closes the menu. */}
        <div onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setMenu(false); }}>
          <nav aria-label="Menu" className="flex flex-col">{links.map((l) => <Link key={l.to} to={l.to} className="py-2.5 font-display text-[28px] leading-tight font-semibold">{l.label}</Link>)}</nav>
          <nav aria-label="Help" className="mt-6 grid border-t border-line pt-4">
            {[['/track', 'Track an order'], ['/contact', 'Contact'], ...(site?.pages ?? []).filter((p) => p.slug !== 'about').map((p) => [p.slug === 'contact' ? '/contact' : `/${p.slug}`, p.title])].filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i).map(([to, label]) => <Link key={to} to={to!} className="flex min-h-11 items-center">{label}</Link>)}
          </nav>
          <div className="mt-4 flex items-center justify-between border-t border-line pt-4"><span>Theme</span><ThemeButton /></div>
        </div>
      </Sheet>
    </header>
  );
}

const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Home', icon: 'home' }, { to: '/shop', label: 'Shop', icon: 'grid' }, { to: '/wishlist', label: 'Wishlist', icon: 'heart' }, { to: '/cart', label: 'Cart', icon: 'bag' }, { to: '/account', label: 'Account', icon: 'user' },
];
export function TabBar() {
  const { count } = useCart();
  const { items } = useWishlist();
  return (
    <nav aria-label="Tabs" className="tabbar fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[var(--safe-b)] lg:hidden">
      <ul className="grid h-[60px] grid-cols-5">
        {tabs.map((t) => <li key={t.to}>
          <NavLink to={t.to} end={t.to === '/'} className={({ isActive }) => `relative flex h-full flex-col items-center justify-center gap-0.5 text-xs font-semibold ${isActive ? 'text-accent' : 'text-muted'}`}>
            {({ isActive }) => <><span className="relative grid h-7 w-11 place-items-center"><Icon name={t.icon} filled={isActive && t.icon === 'heart'} /><span className="absolute -top-1.5 right-0 size-6">{t.to === '/cart' ? <Count n={count} /> : t.to === '/wishlist' ? <Count n={items.length} /> : null}</span></span>{t.label}</>}
          </NavLink>
        </li>)}
      </ul>
    </nav>
  );
}
