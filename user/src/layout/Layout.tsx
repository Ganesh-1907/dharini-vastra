import { Suspense, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { LotusLoader } from '@/components/ornament';
import { Footer } from './Footer';
import { Header, TabBar } from './Header';
import { OfflineBar } from './Offline';
import { CartDrawer, Flights, Toasts } from './Overlays';
import { PullToRefresh } from './PullToRefresh';
import { ScrollMemory } from './ScrollMemory';
import { Search } from './Search';

export function Layout() {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  // Screen reader and keyboard users start at the top of each new page.
  useEffect(() => { if (first.current) { first.current = false; return; } main.current?.focus({ preventScroll: true }); }, [pathname]);
  return (
    <>
      <a href="#main" className="sr-only z-[80] bg-primary px-5 py-3 text-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <Header /><OfflineBar /><PullToRefresh />
      <main id="main" ref={main} tabIndex={-1} className={`min-h-[70vh] outline-none ${pathname === '/' ? '' : 'pt-[calc(4rem+var(--safe-t))] lg:pt-20'}`}>
        <Suspense fallback={<LotusLoader />}><Outlet /></Suspense>
      </main>
      <Footer /><TabBar /><CartDrawer /><Search /><Flights /><Toasts /><ScrollMemory />
    </>
  );
}
