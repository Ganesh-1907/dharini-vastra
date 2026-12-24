import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { api, call } from '@/api/client';
import { useAction, useGroups } from '@/api/query';
import type { Group, GroupKind } from '@/api/types';
import { useSession } from '@/auth/session-context';
import { Badge } from '@/ui/badge';
import { Button, IconButton } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { PageHeader, Tabs } from '@/ui/page';
import { Picture } from '@/ui/picture';
import { Empty, QueryView } from '@/ui/states';
import NotFoundPage from '../NotFoundPage';
import { moved } from './blocks';
import { GroupDialog, KINDS, toGroupInput, updateGroup } from './GroupDialog';
import { MoveButtons } from './MoveButtons';

const NOTES: Record<GroupKind, string> = {
  categories: 'The round pictures under “Shop by category” on the home page, and the category filter in the shop.',
  fabrics: 'The fabric filter in the shop. You can also add one while adding a product.',
  occasions: 'The picture cards under “Our collections” on the home page, and the occasion filter in the shop.',
};
const isKind = (v: string): v is GroupKind => Object.hasOwn(KINDS, v);

function GroupList({ kind, list, canEdit, keep, onEdit }: { kind: GroupKind; list: Group[]; canEdit: boolean; keep: (list: Group[]) => void; onEdit: (g: Group) => void }) {
  const { one } = KINDS[kind];
  const ask = useConfirm();
  const [said, setSaid] = useState('');
  // There is no reorder call, so each entry whose place changed is saved with its new number.
  const move = useAction(async (next: Group[]) => {
    for (const [sortOrder, g] of next.entries()) if (g.sortOrder !== sortOrder) await updateGroup(kind, g.id, { ...toGroupInput(g), sortOrder });
    return next.map((g, sortOrder) => ({ ...g, sortOrder }));
  }, { onDone: keep });
  const toggle = useAction((g: Group) => updateGroup(kind, g.id, { ...toGroupInput(g), active: !g.active }), { onDone: keep, done: (_, g) => (g.active ? `${g.name} is hidden from the store` : `${g.name} is shown in the store`) });
  const remove = useAction((g: Group) => call(api.DELETE('/admin/groups/{kind}/{id}', { params: { path: { kind, id: g.id } } })), { onDone: keep, done: (_, g) => `${g.name} is deleted` });
  const busy = move.isPending || toggle.isPending || remove.isPending;
  const confirmRemove = async (g: Group) => {
    if (await ask({ title: `Delete ${g.name}?`, body: <p>This cannot be undone. If products still use this {one}, it stays, and you can hide it instead.</p>, action: `Delete ${one}`, danger: true })) remove.mutate(g);
  };
  const shift = (from: number, to: number) => {
    const g = list[from];
    if (g) move.mutate(moved(list, from, to), { onSuccess: () => setSaid(`${g.name} is now number ${to + 1}`) });
  };
  return (
    <>
      <p role="status" className="sr-only">{said}</p>
      <ol className="panel divide-y divide-line px-4">
        {list.map((g, i) => (
          <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <Picture src={g.image} className={`size-16 shrink-0 ${kind === 'categories' ? 'rounded-full border border-gold' : 'rounded-md'}`} />
            <div className="min-w-0 flex-1 basis-52">
              <p className="flex flex-wrap items-center gap-2"><strong className="break-words">{g.name}</strong>{!g.active && <Badge label="Hidden" />}</p>
              {g.description && <p className="line-clamp-2 max-w-prose break-words text-muted">{g.description}</p>}
            </div>
            {canEdit && (
              <div className="flex flex-wrap items-center gap-1">
                <MoveButtons name={g.name} index={i} count={list.length} busy={busy} onMove={shift} />
                <Button look="quiet" aria-label={`Edit ${g.name}`} disabled={busy} onClick={() => onEdit(g)}>Edit</Button>
                <Button look="quiet" aria-label={`${g.active ? 'Hide' : 'Show'} ${g.name}`} disabled={busy} onClick={() => toggle.mutate(g)}>{g.active ? 'Hide' : 'Show'}</Button>
                <IconButton label={`Delete ${g.name}`} icon="trash" disabled={busy} onClick={() => void confirmRemove(g)} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

function Groups({ kind }: { kind: GroupKind }) {
  const { title, one } = KINDS[kind];
  const { isOwner } = useSession();
  const query = useGroups(kind);
  const queries = useQueryClient();
  const keep = (list: Group[]) => { queries.setQueryData(['groups', kind], list); };
  const [open, setOpen] = useState<Group | 'new' | null>(null);
  const nextOrder = Math.min(999, Math.max(-1, ...(query.data ?? []).map((g) => g.sortOrder)) + 1);
  return (
    <>
      <PageHeader title={title} note={`${NOTES[kind]} ${isOwner ? 'The store shows them in this order.' : 'Only the owner can change them.'}`}>
        {isOwner && <Button look="primary" icon="plus" disabled={!query.data} onClick={() => setOpen('new')}>Add {one}</Button>}
      </PageHeader>
      <Tabs label="Product groups" items={Object.entries(KINDS).map(([key, k]) => ({ to: `/groups/${key}`, label: k.title, current: key === kind }))} />
      <QueryView query={query}>
        {(list) => (list.length ? <GroupList kind={kind} list={list} canEdit={isOwner} keep={keep} onEdit={setOpen} /> : <Empty title="Nothing here yet">{isOwner ? `Add ${KINDS[kind].article} ${one} to sort products by it.` : 'The owner has not added any.'}</Empty>)}
      </QueryView>
      {open && <GroupDialog kind={kind} group={open === 'new' ? null : open} nextOrder={nextOrder} onClose={() => setOpen(null)} onSaved={keep} />}
    </>
  );
}

export default function GroupsPage() {
  const { kind = '' } = useParams();
  return isKind(kind) ? <Groups key={kind} kind={kind} /> : <NotFoundPage />;
}
