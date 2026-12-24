import { useState } from 'react';
import { useParams } from 'react-router';
import { api, call } from '@/api/client';
import { useAction } from '@/api/query';
import type { Block, BlockType } from '@/api/types';
import { USER_URL } from '@/env';
import { Badge } from '@/ui/badge';
import { Button, IconButton, OutLink } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { PageHeader } from '@/ui/page';
import { Picture } from '@/ui/picture';
import { Empty, QueryView } from '@/ui/states';
import NotFoundPage from '../NotFoundPage';
import { BlockDialog } from './BlockDialog';
import { moved, useBlockActions, useBlocks } from './blocks';
import { ContentTabs } from './ContentTabs';
import { MoveButtons } from './MoveButtons';

interface Kind { type: Exclude<BlockType, 'PAGE'>; title: string; one: string; note: string; empty: string; links: boolean }
const KINDS = {
  hero: { type: 'HERO', title: 'Hero slides', one: 'slide', note: 'The large pictures at the top of the home page, in this order.', empty: 'Until you add one, the store shows its built-in opening picture.', links: true },
  banner: { type: 'BANNER', title: 'Banners', one: 'banner', note: 'Full-width pictures further down the home page.', empty: 'The home page leaves this part out until you add one.', links: true },
  lookbook: { type: 'LOOKBOOK', title: 'Lookbook', one: 'look', note: 'Pictures with a few words on drape, craft and styling.', empty: 'The home page leaves this part out until you add one.', links: true },
  story: { type: 'STORY', title: 'Story of the weave', one: 'chapter', note: 'Short, accurate chapters about how sarees are made. The picture changes as people scroll.', empty: 'The home page leaves this part out until you add one.', links: false },
} satisfies Record<string, Kind>;
type KindKey = keyof typeof KINDS;
const isKind = (v: string): v is KindKey => Object.hasOwn(KINDS, v);

function BlockList({ kind, list, onEdit }: { kind: Kind; list: Block[]; onEdit: (b: Block) => void }) {
  const { move, toggle } = useBlockActions(kind.type);
  const ask = useConfirm();
  const [said, setSaid] = useState('');
  const remove = useAction((b: Block) => call(api.DELETE('/admin/content/{id}', { params: { path: { id: b.id } } })), { done: (_, b) => `${b.title} is deleted` });
  const confirmRemove = async (b: Block) => {
    if (await ask({ title: `Delete this ${kind.one}?`, body: <p>“{b.title}” will be removed from the store for good. To keep it for later, hide it instead.</p>, action: `Delete ${kind.one}`, danger: true })) remove.mutate(b);
  };
  const shift = (from: number, to: number) => {
    const b = list[from];
    if (b) move.mutate(moved(list, from, to).map((x) => x.id), { onSuccess: () => setSaid(`${b.title} is now number ${to + 1}`) });
  };
  return (
    <>
      <p role="status" className="sr-only">{said}</p>
      <ol className="border-t border-line">
        {list.map((b, i) => (
          <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3">
            <Picture src={b.image} focusX={b.focusX} className="aspect-[4/5] w-16 shrink-0 rounded" />
            <div className="min-w-0 flex-1 basis-52">
              <p className="flex flex-wrap items-center gap-2"><strong className="break-words">{b.title}</strong>{!b.active && <Badge label="Hidden" />}</p>
              {b.subtitle && <p className="line-clamp-2 max-w-prose break-words text-muted">{b.subtitle}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <MoveButtons name={b.title} index={i} count={list.length} busy={move.isPending} onMove={shift} />
              <Button look="quiet" aria-label={`Edit ${b.title}`} onClick={() => onEdit(b)}>Edit</Button>
              <Button look="quiet" aria-label={`${b.active ? 'Hide' : 'Show'} ${b.title}`} disabled={toggle.isPending} onClick={() => toggle.mutate(b)}>{b.active ? 'Hide' : 'Show'}</Button>
              <IconButton label={`Delete ${b.title}`} icon="trash" disabled={remove.isPending} onClick={() => void confirmRemove(b)} />
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function Blocks({ kindKey }: { kindKey: KindKey }) {
  const kind: Kind = KINDS[kindKey];
  const query = useBlocks(kind.type);
  const { keep } = useBlockActions(kind.type);
  const [open, setOpen] = useState<Block | 'new' | null>(null);
  return (
    <>
      <PageHeader title={kind.title} note={kind.note}>
        <OutLink href={USER_URL}>View home page</OutLink>
        <Button look="primary" icon="plus" onClick={() => setOpen('new')}>Add {kind.one}</Button>
      </PageHeader>
      <ContentTabs current={kindKey} />
      <QueryView query={query}>
        {(list) => (list.length ? <BlockList kind={kind} list={list} onEdit={setOpen} /> : <Empty title="Nothing here yet">{kind.empty}</Empty>)}
      </QueryView>
      {open && <BlockDialog type={kind.type} one={kind.one} links={kind.links} block={open === 'new' ? null : open} onClose={() => setOpen(null)} onSaved={keep} />}
    </>
  );
}

export default function BlocksPage() {
  const { type = '' } = useParams();
  return isKind(type) ? <Blocks key={type} kindKey={type} /> : <NotFoundPage />;
}
