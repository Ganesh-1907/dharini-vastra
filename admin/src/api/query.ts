import { keepPreviousData, MutationCache, QueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { useToast } from '@/ui/toast';
import { api, call } from './client';
import { ApiError, messageOf } from './errors';
import type { GroupKind } from './types';

export const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (count, e) => count < 2 && e instanceof ApiError && (e.status === 0 || e.status >= 500),
    },
  },
  // Orders, stock, payments and the dashboard all affect each other, so any change refreshes what is on screen.
  mutationCache: new MutationCache({ onSettled: () => void queryClient.invalidateQueries() }),
});

/** For lists: keep the old page on screen while the next one loads. Never for a single record. */
export const keepOld = { placeholderData: keepPreviousData } as const;

interface ActionOptions<V, R> {
  /** Toast shown when it works. An empty text shows none. */
  done?: string | ((result: R, input: V) => string);
  onDone?: (result: R, input: V) => void;
  /** Off for dialogs and forms that show the error themselves. */
  toastErrors?: boolean;
}
export function useAction<V = void, R = unknown>(run: (input: V) => Promise<R>, { done, onDone, toastErrors = true }: ActionOptions<V, R> = {}) {
  const toast = useToast();
  return useMutation<R, unknown, V>({
    mutationFn: run,
    onSuccess: (result, input) => {
      const text = typeof done === 'function' ? done(result, input) : done;
      if (text) toast.good(text);
      onDone?.(result, input);
    },
    onError: (e) => { if (toastErrors) toast.bad(messageOf(e)); },
  });
}

export const useGroups = (kind: GroupKind) =>
  useQuery({ queryKey: ['groups', kind], queryFn: () => call(api.GET('/admin/groups/{kind}', { params: { path: { kind } } })), staleTime: 60_000 });
