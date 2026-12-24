import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, call } from '@/api/client';
import { ApiError } from '@/api/errors';
import { useAction } from '@/api/query';
import type { Group, GroupInput, GroupKind } from '@/api/types';
import { showServerErrors } from '@/lib/form-errors';
import { textUpTo } from '@/lib/form-schema';
import { FormDialog } from '@/ui/dialog';
import { CheckField, TextField } from '@/ui/fields';
import { ImageUpload } from '@/ui/image-upload';

export const KINDS: Record<GroupKind, { title: string; one: string; article: string }> = {
  categories: { title: 'Categories', one: 'category', article: 'a' },
  fabrics: { title: 'Fabrics and weaves', one: 'fabric', article: 'a' },
  occasions: { title: 'Occasions', one: 'occasion', article: 'an' },
};
const EXAMPLES: Record<GroupKind, string> = { categories: 'Bridal sarees', fabrics: 'Tussar silk', occasions: 'Engagement' };
const GroupSchema = z.object({
  name: textUpTo(60).min(1, 'Enter a name.'),
  slug: textUpTo(100).regex(/^$|^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use small letters, numbers and hyphens.'),
  description: textUpTo(600), image: z.string().nullable(), active: z.boolean(),
});
type GroupForm = z.input<typeof GroupSchema>;

/** Saving replaces the whole entry, and a missing sort order would become 0, so every field is sent. */
export const toGroupInput = (g: Group): GroupInput => ({ name: g.name, slug: g.slug, description: g.description, image: g.image, sortOrder: g.sortOrder, active: g.active });
export const updateGroup = (kind: GroupKind, id: string, body: GroupInput) => call(api.PUT('/admin/groups/{kind}/{id}', { params: { path: { kind, id } }, body }));

export function GroupDialog({ kind, group, nextOrder, onClose, onSaved }: { kind: GroupKind; group: Group | null; nextOrder: number; onClose: () => void; onSaved: (list: Group[]) => void }) {
  const { one, article } = KINDS[kind];
  const form = useForm({ resolver: zodResolver(GroupSchema), defaultValues: group ? { name: group.name, slug: group.slug, description: group.description, image: group.image, active: group.active } : { name: '', slug: '', description: '', image: null, active: true } as GroupForm });
  const { control } = form;
  const { field: image } = useController({ control, name: 'image' });
  const [uploading, setUploading] = useState(false);
  const save = useAction(({ slug, ...values }: GroupForm) => {
    const body: GroupInput = { ...values, ...(slug && { slug }), sortOrder: group?.sortOrder ?? nextOrder };
    return group ? updateGroup(kind, group.id, body) : call(api.POST('/admin/groups/{kind}', { params: { path: { kind } }, body }));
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
      <TextField control={control} name="name" label="Name" placeholder={`For example: ${EXAMPLES[kind]}`} maxLength={60} />
      <TextField control={control} name="description" label="Description" placeholder="A line or two about it" rows={3} maxLength={600} />
      <ImageUpload label="Picture" value={image.value} onChange={image.onChange} onBusy={setUploading} />
      <TextField control={control} name="slug" label="Web address" placeholder="For example: soft-silk" maxLength={100} hint={group ? 'Best left alone. Changing it breaks links people have shared, and links on the home page.' : 'Leave empty to make one from the name.'} />
      <CheckField control={control} name="active" label="Show in the store" hint="Hiding it removes it from menus and filters." />
    </FormDialog>
  );
}
