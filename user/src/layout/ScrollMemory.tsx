import { useEffect } from 'react';
import { ScrollRestoration, useLocation } from 'react-router';

/** Back returns to the same place, new pages start at the top, and changing filters does not jump. */
export function ScrollMemory() {
  const { pathname, hash } = useLocation();
  useEffect(() => { if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView(); }, [pathname, hash]);
  return <ScrollRestoration getKey={(l) => (l.pathname === '/shop' ? l.pathname + l.search : l.key)} />;
}
