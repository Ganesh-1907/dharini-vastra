import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { ApiError, messageOf } from '@/api/errors';

/** Puts server messages on the matching inputs. The banner message is stored under root.server. */
export function showServerErrors<T extends FieldValues, C, O>(form: UseFormReturn<T, C, O>, error: unknown, rename: (path: string) => string = (p) => p) {
  form.setError('root.server', { type: 'server', message: messageOf(error) });
  if (!(error instanceof ApiError)) return;
  Object.entries(error.fields).forEach(([path, message], i) => {
    if (path === '_') return;
    form.setError(rename(path) as FieldPath<T>, { type: 'server', message }, { shouldFocus: i === 0 });
  });
}
