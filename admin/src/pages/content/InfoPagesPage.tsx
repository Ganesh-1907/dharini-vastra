import { useState } from 'react';
import { Link } from 'react-router';
import type { Block } from '@/api/types';
import { Badge } from '@/ui/badge';
import { Button, LinkButton, textLink } from '@/ui/button';
import { PageHeader } from '@/ui/page';
import { Empty, QueryView } from '@/ui/states';
import { moved, useBlockActions, useBlocks } from './blocks';
import { ContentTabs } from './ContentTabs';
import { MoveButtons } from './MoveButtons';

function PageList({ list }: { list: Block[] }) {
  const { move, toggle } = useBlockActions('PAGE');
  const [said, setSaid] = useState('');
  const shift = (from: number, to: number) => {
    const p = list[from];
    if (p) move.mutate(moved(list, from, to).map((x) => x.id), { onSuccess: () => setSaid(`${p.title} is now number ${to + 1}`) });
  };
  return (
    <>
      <p role="status" className="sr-only">{said}</p>
      <ol className="border-t border-line">
        {list.map((p, i) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3">
            <div className="min-w-0 flex-1 basis-60">
              <Link to={`/content/pages/${p.id}`} className={`inline-flex min-h-11 items-center break-words md:min-h-0 ${textLink}`}>{p.title}</Link>
              <p className="flex flex-wrap items-center gap-2 text-muted">
                <span className="break-all">/{p.slug}</span>
                {p.isDraft && <Badge label="Needs your review" tone="warn" />}
                {!p.active && <Badge label="Hidden" />}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <MoveButtons name={p.title} index={i} count={list.length} busy={move.isPending} onMove={shift} />
              <LinkButton look="quiet" to={`/content/pages/${p.id}`} aria-label={`Edit ${p.title}`}>Edit</LinkButton>
              <Button look="quiet" aria-label={`${p.active ? 'Hide' : 'Show'} ${p.title}`} disabled={toggle.isPending} onClick={() => toggle.mutate(p)}>{p.active ? 'Hide' : 'Show'}</Button>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function InfoPagesPage() {
  const query = useBlocks('PAGE');
  return (
    <>
      <PageHeader title="Pages" note="About, policies and help. The store links to them in this order. Check each one against how you really work." />
      <ContentTabs current="pages" />
      <QueryView query={query}>
        {(list) => (list.length ? <PageList list={list} /> : <Empty title="No pages yet">The store's pages are added when it is set up. Ask whoever set up the store to run the content seed.</Empty>)}
      </QueryView>
    </>
  );
}
