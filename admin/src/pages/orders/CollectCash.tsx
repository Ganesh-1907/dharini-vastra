import { api, call } from '@/api/client';
import { useAction } from '@/api/query';
import { rupees } from '@/lib/format';
import { Button } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';

export function CollectCash({ paymentId, amountPaise, orderNumber }: { paymentId: string; amountPaise: number; orderNumber: string }) {
  const confirm = useConfirm();
  const collect = useAction(() => call(api.POST('/admin/payments/{id}/collected', { params: { path: { id: paymentId } } })), { done: `Cash for ${orderNumber} marked as collected` });
  const ask = async () => {
    if (await confirm({ title: 'Cash collected?', body: <p>Confirm that you have received {rupees(amountPaise)} in cash for {orderNumber}. This cannot be undone.</p>, action: 'Mark cash collected' })) collect.mutate();
  };
  return <Button busy={collect.isPending} onClick={() => void ask()}>Mark cash collected</Button>;
}
