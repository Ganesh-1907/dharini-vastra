import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useController, useForm, useWatch, type Control } from 'react-hook-form';
import { z } from 'zod';
import { api, call } from '@/api/client';
import { useAction } from '@/api/query';
import type { Block, BlockInput, BlockType } from '@/api/types';
import { showServerErrors } from '@/lib/form-errors';
import { textUpTo } from '@/lib/form-schema';
import { FormDialog } from '@/ui/dialog';
import { CheckField, Field, TextField } from '@/ui/fields';
import { ImageUpload } from '@/ui/image-upload';
import { saveBlock, toBlockInput } from './blocks';

const BlockSchema = z.object({
  title: textUpTo(160).min(1, 'Enter a title.'), subtitle: textUpTo(300), image: z.string().nullable(), imageAlt: textUpTo(200), focusX: z.number().int().min(0).max(100),
  linkLabel: textUpTo(40), linkHref: textUpTo(300).regex(/^$|^\/(?!\/)|^https:\/\//, 'Start links with / or https://'), active: z.boolean(),
}).superRefine((b, ctx) => {
  if (b.image && !b.imageAlt) ctx.addIssue({ code: 'custom', path: ['imageAlt'], message: 'Say what the picture shows.' });
});
/** The store shows a link only when it has both parts. */
const LinkedSchema = BlockSchema.superRefine((b, ctx) => {
  if (b.linkLabel && !b.linkHref) ctx.addIssue({ code: 'custom', path: ['linkHref'], message: 'Enter where the link goes.' });
  if (b.linkHref && !b.linkLabel) ctx.addIssue({ code: 'custom', path: ['linkLabel'], message: 'Enter the words to click.' });
});
type BlockForm = z.input<typeof BlockSchema>;
const BLANK: BlockInput = { title: '', subtitle: '', body: '', image: null, imageAlt: '', focusX: 50, linkLabel: '', linkHref: '', active: true, isDraft: false };

function PictureFields({ control, onBusy }: { control: Control<BlockForm, unknown, unknown>; onBusy: (busy: boolean) => void }) {
  const { field: image } = useController({ control, name: 'image' });
  const { field: focus, fieldState } = useController({ control, name: 'focusX' });
  return (
    <div className="space-y-4">
      <ImageUpload label="Picture" hint="JPG, PNG, WebP or AVIF, up to 10 MB. The preview shows how a phone crops it." value={image.value} onChange={image.onChange} focusX={focus.value} onBusy={onBusy} />
      {image.value && (
        <>
          <Field label="Focus point" hint="Slide until the face or border stays in the preview. This matters for wide pictures." error={fieldState.error?.message}>
            {(a) => (
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="text-muted">Left</span>
                <input {...a} ref={focus.ref} type="range" min={0} max={100} step={1} value={focus.value} aria-valuetext={`${focus.value}% from the left`} onBlur={focus.onBlur} onChange={(e) => focus.onChange(Number(e.target.value))} className="h-11 min-w-0 grow md:h-9" />
                <span aria-hidden="true" className="text-muted">Right</span>
              </div>
            )}
          </Field>
          <TextField control={control} name="imageAlt" label="Describe the picture" maxLength={200} hint="Read aloud to people who cannot see it." placeholder="For example: woman in a red saree beside a temple" />
        </>
      )}
    </div>
  );
}

export function BlockDialog({ type, one, block, links, onClose, onSaved }: { type: Exclude<BlockType, 'PAGE'>; one: string; block: Block | null; links: boolean; onClose: () => void; onSaved: (list: Block[]) => void }) {
  const start = block ? toBlockInput(block) : BLANK;
  const { title, subtitle, image, imageAlt, focusX, linkLabel, linkHref, active: shown } = start;
  const form = useForm({ resolver: zodResolver(links ? LinkedSchema : BlockSchema), defaultValues: { title, subtitle, image, imageAlt, focusX, linkLabel, linkHref, active: shown } });
  const { control } = form;
  const [uploading, setUploading] = useState(false);
  const active = useWatch({ control, name: 'active' });
  const save = useAction((values: BlockForm) => {
    const body = { ...start, ...values };
    return block ? saveBlock(block.id, body) : call(api.POST('/admin/content', { body: { ...body, type } }));
  }, { toastErrors: false, done: (_, v) => `${v.title} is saved`, onDone: (list) => { onSaved(list); onClose(); } });
  const submit = form.handleSubmit(async (values) => {
    try { await save.mutateAsync(values); } catch (e) { showServerErrors(form, e); }
  });
  return (
    <FormDialog
      wide title={block ? `Edit ${one}` : `Add a ${one}`} submit={uploading ? 'Waiting for the upload' : `Save ${one}`} disabled={uploading}
      onClose={onClose} onSubmit={() => { if (!uploading) void submit(); }} busy={save.isPending} message={form.formState.errors.root?.server?.message}
    >
      <TextField control={control} name="title" label="Title" placeholder="A short heading" maxLength={160} />
      <TextField control={control} name="subtitle" label="Text" placeholder="One or two short sentences" rows={3} maxLength={300} />
      <PictureFields control={control} onBusy={setUploading} />
      {links && (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name="linkLabel" label="Link words (optional)" maxLength={40} placeholder="For example: Shop half sarees" />
          <TextField control={control} name="linkHref" label="Link goes to" maxLength={300} placeholder="/shop?category=half-sarees" hint="A page in the store starts with /. Other sites start with https://" />
        </div>
      )}
      <CheckField control={control} name="active" label="Show in the store" hint={active ? undefined : 'It stays here, hidden from customers.'} />
    </FormDialog>
  );
}
