import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useParams } from 'react-router';
import { z } from 'zod';
import type { Block } from '@/api/types';
import { USER_URL } from '@/env';
import { dateTime } from '@/lib/format';
import { showServerErrors } from '@/lib/form-errors';
import { textUpTo } from '@/lib/form-schema';
import { Badge } from '@/ui/badge';
import { Button, OutLink } from '@/ui/button';
import { ErrorBanner } from '@/ui/dialog';
import { CheckField, TextField } from '@/ui/fields';
import { PageHeader, Section } from '@/ui/page';
import { QueryView, SkeletonRows } from '@/ui/states';
import { useToast } from '@/ui/toast';
import { UnsavedPrompt } from '@/ui/unsaved';
import NotFoundPage from '../NotFoundPage';
import { saveBlock, toBlockInput, useBlocks } from './blocks';
import { Markdown } from './Markdown';

const PageSchema = z.object({ title: textUpTo(160).min(1, 'Enter a title.'), subtitle: textUpTo(300), body: textUpTo(30_000), active: z.boolean(), isDraft: z.boolean() });
const toForm = (p: Block) => ({ title: p.title, subtitle: p.subtitle, body: p.body, active: p.active, isDraft: p.isDraft });

function Editor({ page }: { page: Block }) {
  const [saved, setSaved] = useState(page);
  const form = useForm({ resolver: zodResolver(PageSchema), defaultValues: toForm(page) });
  const { control } = form;
  const { errors, isDirty, isSubmitting } = form.formState;
  const [title, subtitle, body] = useWatch({ control, name: ['title', 'subtitle', 'body'] });
  const queries = useQueryClient();
  const toast = useToast();
  const submit = form.handleSubmit(async (values) => {
    try {
      const list = await saveBlock(saved.id, { ...toBlockInput(saved), ...values });
      const next = list.find((p) => p.id === saved.id) ?? { ...saved, ...values };
      queries.setQueryData(['content', 'PAGE'], list);
      void queries.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'content' });
      form.reset(toForm(next));
      setSaved(next);
      toast.good(`${next.title} is saved`);
    } catch (e) {
      showServerErrors(form, e);
    }
  }, () => toast.bad('Some details need fixing. They are marked in red.'));
  const saveButton = <Button type="submit" form="info-page" look="primary" busy={isSubmitting}>Save page</Button>;
  return (
    <>
      <UnsavedPrompt when={isDirty && !isSubmitting} />
      <PageHeader
        title={saved.title} back={{ to: '/content/pages', label: 'All pages' }}
        note={<span className="flex flex-wrap items-center gap-2">{saved.isDraft && <Badge label="Needs your review" tone="warn" />}{!saved.active && <Badge label="Hidden" />}{isDirty ? 'Changes not saved' : `Last changed ${dateTime(saved.updatedAt)}`}</span>}
      >
        {saved.active && saved.slug && <OutLink href={`${USER_URL}/${saved.slug}`}>View in store</OutLink>}
        {saveButton}
      </PageHeader>
      <div className="grid gap-x-10 xl:grid-cols-2">
        <form id="info-page" noValidate onSubmit={(e) => void submit(e)} className="min-w-0">
          <Section title="Words">
            <div className="space-y-4">
              <TextField control={control} name="title" label="Title" placeholder="For example: Shipping and delivery" maxLength={160} />
              <TextField control={control} name="subtitle" label="Short introduction" placeholder="One line that says what this page is about" rows={2} maxLength={300} />
              <TextField
                control={control} name="body" label="Page text" placeholder="Write the page here" rows={22} maxLength={30_000}
                hint={<>Leave an empty line between paragraphs. Start a line with ## for a heading or - for a list. Write **bold** for bold, and [words](/shop) for a link.{saved.slug === 'faq' && ' On this page, each ## heading becomes a question that opens to show its answer.'}</>}
              />
              <div>
                <CheckField control={control} name="isDraft" label="Still needs my review" hint="A reminder for you, shown in the list of pages. It does not hide the page." />
                <CheckField control={control} name="active" label="Show in the store" hint="When this is off, customers cannot open the page." />
              </div>
            </div>
          </Section>
        </form>
        <Section title="Preview" className="min-w-0" note="Updates as you type. The store uses larger type.">
          <div className="border border-line bg-surface p-5">
            <p className="font-display text-3xl break-words">{title}</p>
            {subtitle && <p className="mt-1 mb-5 break-words text-muted">{subtitle}</p>}
            {body.trim() ? <Markdown text={body} /> : <p className="text-muted">The page has no text yet.</p>}
          </div>
        </Section>
      </div>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-bg px-4 py-3 md:mx-0 md:px-0">
        <div className="grow"><ErrorBanner message={errors.root?.server?.message} /></div>
        {saveButton}
      </div>
    </>
  );
}

export default function InfoPageEditor() {
  const { id = '' } = useParams();
  const query = useBlocks('PAGE');
  // Wait for a fresh copy: the form keeps what it starts with, and saving replaces the whole page.
  if (!query.isFetchedAfterMount) return <SkeletonRows />;
  return (
    <QueryView query={query}>
      {(list) => {
        const page = list.find((p) => p.id === id);
        return page ? <Editor key={page.id} page={page} /> : <NotFoundPage />;
      }}
    </QueryView>
  );
}
