import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { useParams } from 'react-router';
import { z } from 'zod';
import { api, call } from '@/api/client';
import { ApiError } from '@/api/errors';
import { useAction, useGroups } from '@/api/query';
import type { Group, GroupInput, GroupKind } from '@/api/types';
import { useSession } from '@/auth/session-context';
import { showServerErrors } from '@/lib/form-errors';
import { textUpTo } from '@/lib/form-schema';
import { Badge } from '@/ui/badge';
import { Button, IconButton } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { FormDialog } from '@/ui/dialog';
import { CheckField, TextField } from '@/ui/fields';
import { ImageUpload } from '@/ui/image-upload';
import { PageHeader, Tabs } from '@/ui/page';
import { Picture } from '@/ui/picture';
import { Empty, QueryView } from '@/ui/states';
import NotFoundPage from '../NotFoundPage';
import { moved } from './blocks';
import { MoveButtons } from './MoveButtons';

const KINDS: Record<GroupKind, { title: string; one: string; article: string }> = {
  categories: { title: 'Categories', one: 'category', article: 'a' },
  fabrics: { title: 'Fabrics and weaves', one: 'fabric', article: 'a' },
  occasions: { title: 'Occasions', one: 'occasion', article: 'an' },
};
const isKind = (v: string): v is GroupKind => Object.hasOwn(KINDS, v);

const GroupSchema = z.object({
  name: textUpTo(60).min(1, 'Enter a name.'),
  slug: textUpTo(100).regex(/^$|^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use small letters, numbers and hyphens.'),
  description: textUpTo(600), image: z.string().nullable(), active: z.boolean(),
});
type GroupForm = z.input<typeof GroupSchema>;

/** Saving replaces the whole entry, and a missing sort order would become 0, so every field is sent. */
const toInput = (g: Group): GroupInput => ({ name: g.name, slug: g.slug, description: g.description, image: g.image, sortOrder: g.sortOrder, active: g.active });
const update = (kind: GroupKind, id: string, body: GroupInput) => call(api.PUT('/admin/groups/{kind}/{id}', { params: { path: { kind, id } }, body }));

function GroupDialog({ kind, group, nextOrder, onClose, onSaved }: { kind: GroupKind; group: Group | null; nextOrder: number; onClose: () => void; onSaved: (list: Group[]) => void }) {
  const { one, article } = KINDS[kind];
  const form = useForm({ resolver: zodResolver(GroupSchema), defaultValues: group ? { name: group.name, slug: group.slug, description: group.description, image: group.image, active: group.active } : { name: '', slug: '', description: '', image: null, active: true } as GroupForm });
  const { control } = form;
  const { field: image } = useController({ control, name: 'image' });
  const [uploading, setUploading] = useState(false);
  const save = useAction(({ slug, ...values }: GroupForm) => {
    const body: GroupInput = { ...values, ...(slug && { slug }), sortOrder: group?.sortOrder ?? nextOrder };
    return group ? update(kind, group.id, body) : call(api.POST('/admin/groups/{kind}', { params: { path: { kind } }, body }));
  }, { toastErrors: false, done: (_, v) => `${v.name} is saved`, onDone: (list) => { onSaved(list); onClose(); } });
  const submit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync(values);
    } catch (e) {
      showServerErrors(form, e);
      if (e instanceof ApiError && e.status === 409) form.setError(values.slug ? 'slug' : 'name', { type: 'server', message: e.message }, { shouldFocus: true });
    }
  });
  return (
    <FormDialog
      title={group ? `Edit ${group.name}` : `Add ${article} ${one}`} submit={uploading ? 'Waiting for the upload' : `Save ${one}`} disabled={uploading}
      onClose={onClose} onSubmit={() => { if (!uploading) void submit(); }} busy={save.isPending} message={form.formState.errors.root?.server?.message}
    >
      <TextField control={control} name="name" label="Name" maxLength={60} />
      <TextField control={control} name="description" label="Description" rows={3} maxLength={600} />
      <ImageUpload label="Picture" value={image.value} onChange={image.onChange} onBusy={setUploading} />
      <TextField control={control} name="slug" label="Web address" maxLength={100} hint={group ? 'Best left alone. Changing it breaks links people have shared, and links on the home page.' : 'Leave empty to make one from the name.'} />
      <CheckField control={control} name="active" label="Show in the store" hint="Hiding it removes it from menus and filters." />
    </FormDialog>
  );
}

function GroupList({ kind, list, canEdit, keep, onEdit }: { kind: GroupKind; list: Group[]; canEdit: boolean; keep: (list: Group[]) => void; onEdit: (g: Group) => void }) {
  const { one } = KINDS[kind];
  const ask = useConfirm();
  const [said, setSaid] = useState('');
  // There is no reorder call, so each entry whose place changed is saved with its new number.
  const move = useAction(async (next: Group[]) => {
    for (const [sortOrder, g] of next.entries()) if (g.sortOrder !== sortOrder) await update(kind, g.id, { ...toInput(g), sortOrder });
    return next.map((g, sortOrder) => ({ ...g, sortOrder }));
  }, { onDone: keep });
  const toggle = useAction((g: Group) => update(kind, g.id, { ...toInput(g), active: !g.active }), { onDone: keep, done: (_, g) => (g.active ? `${g.name} is hidden from the store` : `${g.name} is shown in the store`) });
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
      <ol className="border-t border-line">
        {list.map((g, i) => (
          <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3">
            <Picture src={g.image} className="size-14 shrink-0 rounded" />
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
      <PageHeader title={title} note={isOwner ? 'Customers use these to browse and filter. The store shows them in this order.' : 'Customers use these to browse and filter. Only the owner can change them.'}>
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
