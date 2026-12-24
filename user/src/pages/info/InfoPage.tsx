import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { ApiError, call, client } from '@/api/client';
import { Failed, Icon, Meta, Skeleton } from '@/components/ui';
import { Markdown } from './Markdown';
import NotFound from './NotFound';

/** Splits the page at its "## question" headings. */
function questions(body: string) {
  const [intro = '', ...rest] = `\n${body}`.split(/\n## /);
  return { intro: intro.trim(), items: rest.map((r) => { const [q = '', ...a] = r.split('\n'); return { q: q.trim(), a: a.join('\n').trim() }; }) };
}
function Questions({ body }: { body: string }) {
  const { intro, items } = questions(body);
  return (
    <div className="max-w-3xl">
      {intro && <div className="mb-8"><Markdown text={intro} /></div>}
      {items.map(({ q, a }) => (
        <details key={q} className="group border-t border-line last:border-b">
          <summary className="flex min-h-16 list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden"><h2 className="text-h3 leading-snug">{q}</h2><Icon name="down" className="size-5 shrink-0 text-accent transition-transform duration-300 group-open:rotate-180" /></summary>
          <div className="pb-6"><Markdown text={a} /></div>
        </details>
      ))}
    </div>
  );
}
export default function InfoPage() {
  const { slug = '' } = useParams();
  const page = useQuery({ queryKey: ['page', slug], queryFn: () => call(client.GET('/pages/{slug}', { params: { path: { slug } } })), staleTime: 5 * 60_000 });
  if (page.error instanceof ApiError && page.error.status === 404) return <NotFound />;
  if (page.isError) return <Failed error={page.error} retry={() => void page.refetch()} />;
  if (!page.data) return <div className="container-page py-14 md:py-20" role="status" aria-label="Loading"><Skeleton className="h-14 w-2/3 max-w-lg" /><Skeleton className="mt-5 h-6 w-1/2 max-w-md" /><Skeleton className="mt-12 h-64 max-w-2xl" /></div>;
  const p = page.data;
  return (
    <article className="container-page py-14 md:py-20">
      <Meta title={p.title} description={p.subtitle || undefined} />
      <h1>{p.title}</h1>{p.subtitle && <p className="mt-4 max-w-xl text-lg text-muted">{p.subtitle}</p>}
      <div className="mt-10 md:mt-14">{p.slug === 'faq' ? <Questions body={p.body} /> : <Markdown text={p.body} />}</div>
    </article>
  );
}
