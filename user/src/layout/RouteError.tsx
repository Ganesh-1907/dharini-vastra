import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { Button, Empty } from '@/components/ui';
import { OfflinePage } from './Offline';

/** After an update, an open tab may ask for page files that no longer exist. One reload fixes that. */
export function RouteError() {
  const error = useRouteError();
  const stale = error instanceof Error && /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(error.message);
  useEffect(() => {
    if (stale && navigator.onLine && !sessionStorage.getItem('dv-reloaded')) { sessionStorage.setItem('dv-reloaded', '1'); location.reload(); }
  }, [stale]);
  if (!navigator.onLine) return <OfflinePage />;
  return <main className="pt-24"><Empty title="This page stopped working" text="Reload the page to continue. Your cart is safe."><Button onClick={() => location.reload()}>Reload the page</Button><Button look="outline" onClick={() => location.assign('/')}>Go to the home page</Button></Empty></main>;
}
