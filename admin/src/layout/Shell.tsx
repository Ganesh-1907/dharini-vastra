import { Suspense, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useSession } from '@/auth/session-context';
import { ROLE } from '@/lib/labels';
import { Button, IconButton } from '@/ui/button';
import { Icon } from '@/ui/icon';
import { SkeletonRows } from '@/ui/states';
import { NAV } from './nav';
import { ThemePicker } from './ThemePicker';

function Wordmark() {
  return (
    <Link to="/" className="flex min-h-11 items-center gap-2.5">
      <img src="/logo.webp" alt="" width={44} height={44} className="size-11 object-contain" />
      <span className="font-display text-xl leading-tight text-gold-soft">Dharini Vastra<span className="block font-sans text-xs font-normal text-text">Store admin</span></span>
    </Link>
  );
}

function Menu() {
  const { admin, isOwner, logOut } = useSession();
  return (
    <div className="flex min-h-full flex-col px-3 pb-4">
      <nav aria-label="Main" className="grow space-y-4">
        {NAV.map((group) => {
          const items = group.items.filter((i) => isOwner || !i.owner);
          return items.length > 0 && (
            <div key={group.title}>
              <p className="px-2.5 pb-1 text-xs text-muted">{group.title}</p>
              <ul>
                {items.map((i) => (
                  <li key={i.to}>
                    <NavLink to={i.to} end={i.to === '/'} className={({ isActive }) => `flex min-h-11 items-center gap-2.5 rounded-md px-2.5 md:min-h-9 ${isActive ? 'bg-primary font-bold text-on-primary' : 'hover:bg-sunken'}`}>
                      <Icon name={i.icon} />{i.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="mt-6 space-y-3 border-t border-line pt-4">
        <ThemePicker />
        <div className="px-2.5">
          <p className="font-semibold break-words">{admin.name}</p>
          <p className="text-muted">{ROLE[admin.role]}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Link to="/account" className="inline-flex min-h-11 items-center rounded-md px-2.5 font-semibold text-link hover:bg-sunken md:min-h-9">My password</Link>
          <Button look="quiet" onClick={() => void logOut()}>Log out</Button>
        </div>
      </div>
    </div>
  );
}

export function Shell() {
  const { pathname } = useLocation();
  const drawer = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  // After moving to another page, close the drawer and start keyboard and screen reader users at the content.
  useEffect(() => {
    drawer.current?.close();
    if (first.current) { first.current = false; return; }
    main.current?.focus({ preventScroll: true });
  }, [pathname]);
  return (
    <div className="md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <a href="#main" className="absolute top-2 left-2 z-50 -translate-y-20 rounded bg-primary px-4 py-3 font-semibold text-on-primary focus:translate-y-0">Skip to content</a>
      <aside className="deep sticky top-0 hidden h-dvh overflow-y-auto bg-surface text-text md:block">
        <div className="px-5 py-4"><Wordmark /></div>
        <Menu />
      </aside>
      <header className="deep sticky top-0 z-20 flex items-center justify-between bg-surface text-text px-3 py-1.5 md:hidden">
        <Wordmark />
        <IconButton label="Open menu" icon="menu" onClick={() => drawer.current?.showModal()} />
      </header>
      <dialog ref={drawer} aria-label="Menu" onClick={(e) => { if (e.target === e.currentTarget || (e.target as Element).closest('a')) e.currentTarget.close(); }} className="deep m-0 h-dvh max-h-none w-72 max-w-[85vw] overflow-y-auto border-0 bg-surface p-0 text-text md:hidden">
        <div className="flex items-center justify-between py-1.5 pr-1.5 pl-4"><Wordmark /><IconButton label="Close menu" icon="close" onClick={() => drawer.current?.close()} /></div>
        <Menu />
      </dialog>
      <main id="main" ref={main} tabIndex={-1} className="mx-auto w-full max-w-7xl min-w-0 px-4 pt-5 pb-16 outline-none md:px-8 md:pt-7">
        <Suspense fallback={<SkeletonRows />}><Outlet /></Suspense>
      </main>
      <ScrollRestoration getKey={(l) => l.pathname + l.search} />
    </div>
  );
}
