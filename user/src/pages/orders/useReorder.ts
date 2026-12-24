import { useMutation, useQueryClient } from '@tanstack/react-query';
import { call, client, messageOf } from '@/api/client';
import { useUi } from '@/stores/ui';

export function useReorder() {
  const qc = useQueryClient();
  const { toast, setCartOpen } = useUi();
  return useMutation({
    mutationFn: (id: string) => call(client.POST('/orders/{id}/reorder', { params: { path: { id } } })),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ['cart'] });
      if (r.unavailable.length) toast(`Not available now: ${r.unavailable.join(', ')}.`, { tone: 'error' });
      if (r.added) setCartOpen(true);
    },
    onError: (e) => toast(messageOf(e), { tone: 'error' }),
  });
}
