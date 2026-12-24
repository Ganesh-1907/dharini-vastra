import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api, call } from '@/api/client';
import { keepOld, useAction } from '@/api/query';
import type { ReturnRow } from '@/api/types';
import { dateTime, keysOf, number, oneOf } from '@/lib/format';
import { RETURN_STATUS, variantName } from '@/lib/labels';
import { PAGE_SIZE, useListParams } from '@/lib/use-list-params';
import { Badge } from '@/ui/badge';
import { Button, textLink } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { optionsOf } from '@/ui/fields';
import { FilterBar, FilterSelect } from '@/ui/filters';
import { PageHeader } from '@/ui/page';
import { Picture } from '@/ui/picture';
import { Empty, QueryView } from '@/ui/states';
import { Pager } from '@/ui/table';
import { DecideDialog, ReceiveDialog, RefundReturnDialog } from './ReturnDialogs';

type Open = 'approve' | 'reject' | 'receive' | 'refund' | null;
const STATUSES = optionsOf(RETURN_STATUS);

function Actions({ item, onOpen }: { item: ReturnRow; onOpen: (o: Open) => void }) {
  const confirm = useConfirm();
  const navigate = useNavigate();
  const replace = useAction(() => call(api.POST('/admin/returns/{id}/replace', { params: { path: { id: item.id } } })), { done: 'Replacement order created', onDone: (r) => void navigate(`/orders/${r.orderId}`) });
  const send = async () => {
    if (await confirm({ title: 'Send a replacement?', body: <p>This creates a new order with nothing to pay and takes the chosen pieces out of stock.</p>, action: 'Create replacement order' })) replace.mutate();
  };
  if (item.status === 'REQUESTED') return <><Button look="primary" onClick={() => onOpen('approve')}>Approve</Button><Button look="danger-outline" onClick={() => onOpen('reject')}>Reject</Button></>;
  if (item.status === 'APPROVED') return <Button look="primary" onClick={() => onOpen('receive')}>Mark as received</Button>;
  if (item.status !== 'RECEIVED') return null;
  const cashFirst = item.paidByCash && !item.cashCollected;
  return (
    <>
      {item.type === 'EXCHANGE' && <Button look="primary" busy={replace.isPending} onClick={() => void send()}>Send replacement</Button>}
      <Button look={item.type === 'RETURN' ? 'primary' : 'outline'} disabled={cashFirst || replace.isPending} onClick={() => onOpen('refund')}>{item.type === 'EXCHANGE' ? 'Refund instead' : 'Refund'}</Button>
      {cashFirst && <p className="basis-full text-warn">Before refunding, <Link to={`/orders/${item.orderId}`} className="font-semibold underline underline-offset-4">open the order</Link> and mark its cash as collected.</p>}
    </>
  );
}

function Request({ item, linked }: { item: ReturnRow; linked: boolean }) {
  const [open, setOpen] = useState<Open>(null);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => { if (linked) ref.current?.scrollIntoView({ block: 'center' }); }, [linked]);
  const close = () => setOpen(null);
  return (
    <li ref={ref} className={`grid gap-x-8 gap-y-3 border-b border-line py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] ${linked ? 'border-l-4 border-l-gold pl-4' : ''}`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-bold">{item.type === 'RETURN' ? 'Return' : 'Exchange'}</h2><Badge {...RETURN_STATUS[item.status]} /></div>
        <p><Link to={`/orders/${item.orderId}`} className={`${textLink} inline-flex min-h-11 items-center md:min-h-6`}>{item.orderNumber}</Link>, {item.customer}</p>
        <p className="text-muted">Asked {dateTime(item.createdAt)}</p>
        <p className="mt-2 break-words">{item.reason}{item.comments && <span className="block text-muted">“{item.comments}”</span>}</p>
        {item.refundTo && <p className="mt-1 break-all">Refund to {item.refundTo}</p>}
        {item.adminNote && <p className="mt-1 break-words text-muted">Your reply: {item.adminNote}</p>}
      </div>
      <ul className="min-w-0 space-y-3">
        {item.items.map((i) => (
          <li key={i.id} className="flex gap-3">
            <Picture src={i.image} className="aspect-[4/5] w-12 shrink-0 rounded" />
            <div className="min-w-0">
              <p>{number(i.quantity)} × {i.name}</p><p className="text-muted">{variantName(i)}, SKU {i.sku}</p>
              {i.exchangeFor && <p>Wants {i.exchangeFor}</p>}
              {['RECEIVED', 'COMPLETED'].includes(item.status) && <p className="text-muted">{i.restocked ? 'Put back in stock' : 'Not put back in stock'}</p>}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap content-start gap-2 lg:w-56 lg:justify-end">
        <Actions item={item} onOpen={setOpen} />
        {item.replacementOrderId && <Link to={`/orders/${item.replacementOrderId}`} className={`${textLink} inline-flex min-h-11 items-center md:min-h-6`}>Open the replacement order</Link>}
      </div>
      {(open === 'approve' || open === 'reject') && <DecideDialog item={item} approve={open === 'approve'} onClose={close} />}
      {open === 'receive' && <ReceiveDialog item={item} onClose={close} />}
      {open === 'refund' && <RefundReturnDialog item={item} onClose={close} />}
    </li>
  );
}

export default function ReturnsPage() {
  const list = useListParams();
  const { hash } = useLocation();
  const params = { status: oneOf(list.get('status'), keysOf(RETURN_STATUS)), page: list.page, pageSize: PAGE_SIZE };
  const query = useQuery({ queryKey: ['returns', params], queryFn: () => call(api.GET('/admin/returns', { params: { query: params } })), ...keepOld });
  return (
    <>
      <PageHeader title="Returns and exchanges" note="Approve the request, mark the item received, then refund or send a replacement." />
      <FilterBar filtered={list.filtered} onClear={list.clear}>
        <FilterSelect label="Status" all="Any status" value={params.status} options={STATUSES} onChange={(status) => list.set({ status })} />
      </FilterBar>
      <QueryView query={query}>
        {(d) => (d.items.length ? <><ul className="border-t border-line">{d.items.map((r) => <Request key={r.id} item={r} linked={hash === `#${r.id}`} />)}</ul><Pager {...d} onPage={list.setPage} /></>
          : <Empty title={list.filtered ? 'None with this status' : 'No return requests'}>{list.filtered ? 'Choose another status or clear the filter.' : 'When a customer asks to return or exchange something, you answer it here.'}</Empty>)}
      </QueryView>
    </>
  );
}
