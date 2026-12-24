import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import { useAction } from '@/api/query';
import type { Block, BlockInput, BlockType } from '@/api/types';

/** Saving replaces the whole block, so every field goes back, also the ones a form does not show. */
export const toBlockInput = (b: Block): BlockInput => ({
  title: b.title, subtitle: b.subtitle, body: b.body, image: b.image, imageAlt: b.imageAlt, focusX: b.focusX, linkLabel: b.linkLabel, linkHref: b.linkHref, active: b.active, isDraft: b.isDraft,
});
export const saveBlock = (id: string, body: BlockInput) => call(api.PUT('/admin/content/{id}', { params: { path: { id } }, body }));

const keyOf = (type: BlockType) => ['content', type];
/** Always asks again when a page opens, so an edit never starts from an old copy. */
export const useBlocks = (type: BlockType) =>
  useQuery({ queryKey: keyOf(type), queryFn: () => call(api.GET('/admin/content', { params: { query: { type } } })), refetchOnMount: 'always' });

export function useBlockActions(type: BlockType) {
  const queries = useQueryClient();
  const keep = (list: Block[]) => queries.setQueryData(keyOf(type), list);
  const move = useAction((ids: string[]) => call(api.POST('/admin/content/order', { body: { type, ids } })), { onDone: keep });
  const toggle = useAction((b: Block) => saveBlock(b.id, { ...toBlockInput(b), active: !b.active }), {
    onDone: keep, done: (_, b) => (b.active ? `${b.title} is hidden from the store` : `${b.title} is shown in the store`),
  });
  return { keep, move, toggle };
}

/** The list with one entry moved to a new place. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
