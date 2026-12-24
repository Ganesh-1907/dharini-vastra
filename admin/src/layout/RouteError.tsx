import { Button } from '@/ui/button';

/** Shown when a page crashes, or when its file is gone because a new version was put online. */
export function RouteError() {
  return (
    <main className="mx-auto max-w-lg px-5 py-24">
      <title>Page problem | Dharini Vastra admin</title>
      <h1 className="font-display text-4xl font-semibold">This page could not open</h1>
      <p className="mt-2 mb-5 text-muted">The panel may have been updated while you were using it. Loading it again usually fixes this.</p>
      <Button look="primary" onClick={() => location.reload()}>Load the page again</Button>
    </main>
  );
}
