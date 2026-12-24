import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useForm, type Control, type DefaultValues, type FieldValues, type Resolver } from 'react-hook-form';
import type { ZodType } from 'zod';
import { api, call } from '@/api/client';
import type { Settings } from '@/api/types';
import { showServerErrors } from '@/lib/form-errors';
import { Button } from '@/ui/button';
import { ErrorBanner } from '@/ui/dialog';
import { useToast } from '@/ui/toast';
import { UnsavedPrompt } from '@/ui/unsaved';

export type SectionKey = keyof Settings;
interface Options<K extends SectionKey, F extends FieldValues> {
  section: K;
  value: Settings[K];
  schema: ZodType<F, F>;
  toForm: (saved: Settings[K]) => F;
  /** Must give every field of the section back, because saving replaces all of it. */
  toSaved: (form: F) => Settings[K];
  /** Finds the input for a server message, when the form is shaped differently from what is sent. */
  rename?: (path: string, form: F) => string;
}

/** One section of the settings as a form. */
export function useSettingsForm<K extends SectionKey, F extends FieldValues>({ section, value, schema, toForm, toSaved, rename = (p) => p }: Options<K, F>) {
  const form = useForm<F>({ resolver: zodResolver(schema as never) as unknown as Resolver<F>, defaultValues: toForm(value) as DefaultValues<F> });
  const queries = useQueryClient();
  const toast = useToast();
  const submit = form.handleSubmit(async (values) => {
    try {
      const body = { [section]: toSaved(values as F) } as Partial<Settings>;
      const all = await call(api.PATCH('/admin/settings', { body }));
      queries.setQueryData(['settings'], all);
      void queries.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'settings' });
      form.reset(toForm(all[section]));
      toast.good('Settings are saved');
    } catch (e) {
      showServerErrors(form, e, (path) => rename(path.replace(`${section}.`, ''), values as F));
    }
  }, () => toast.bad('Some details need fixing. They are marked in red.'));
  const { isDirty, isSubmitting, errors } = form.formState;
  const frame = { onSubmit: () => void submit(), dirty: isDirty, busy: isSubmitting, message: errors.root?.server?.message };
  return { control: form.control as unknown as Control<F, unknown, unknown>, frame };
}

export function SettingsFrame({ onSubmit, dirty, busy, message, children }: { onSubmit: () => void; dirty: boolean; busy: boolean; message: string | undefined; children: ReactNode }) {
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <UnsavedPrompt when={dirty && !busy} />
      <div className="max-w-3xl">{children}</div>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-bg px-4 py-3 md:mx-0 md:px-0">
        <Button type="submit" look="primary" busy={busy}>Save settings</Button>
        {dirty && !busy && <span className="text-muted">Changes not saved</span>}
        <div className="grow"><ErrorBanner message={message} /></div>
      </div>
    </form>
  );
}
