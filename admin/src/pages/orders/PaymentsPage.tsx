import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { api, call, downloadFile, toSearch } from '@/api/client';
import { keepOld, useAction } from '@/api/query';
import type { PaymentRow } from '@/api/types';
import { dateTime, keysOf, oneOf, rupees } from '@/lib/format';
import { PAYMENT_STATUS } from '@/lib/labels';
import { PAGE_SIZE, useListParams } from '@/lib/use-list-params';
import { Badge } from '@/ui/badge';
import { Button, textLink } from '@/ui/button';
import { optionsOf } from '@/ui/fields';
import { DateFilter, FilterBar, FilterSelect, SearchBox } from '@/ui/filters';
import { PageHeader } from '@/ui/page';
import { Empty, QueryView } from '@/ui/states';
import { DataTable, Pager, type Column } from '@/ui/table';
import { CollectCash } from './CollectCash';
import { canRefund, RefundDialog } from './RefundDialog';

const KIND = { online: 'Online', cod: 'Cash on delivery' } as const;
const STATUSES = optionsOf(PAYMENT_STATUS);
const KINDS = optionsOf(KIND);

export default function PaymentsPage() {
  const list = useListParams();
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const filters = { q: list.get('q'), status: oneOf(list.get('status'), keysOf(PAYMENT_STATUS)), kind: oneOf(list.get('kind'), keysOf(KIND)), from: list.day('from'), to: list.day('to') };
  const params = { ...filters, page: list.page, pageSize: PAGE_SIZE };
  const query = useQuery({ queryKey: ['payments', params], queryFn: () => call(api.GET('/admin/payments', { params: { query: params } })), ...keepOld });
  const download = useAction(() => downloadFile(`/admin/payments/export.csv${toSearch(filters)}`), { done: 'Payments downloaded' });
  const columns = useMemo<Column<PaymentRow>[]>(() => [
    { id: 'order', header: 'Order', lead: true, cell: (p) => (p.orderNumber ? <Link to={`/orders/${p.orderId}`} className={`${textLink} inline-flex min-h-11 items-center whitespace-nowrap md:min-h-0`}>{p.orderNumber}</Link> : 'Checkout not finished') },
    { id: 'date', header: 'Date', cell: (p) => dateTime(p.createdAt) },
    { id: 'customer', header: 'Customer', cell: (p) => p.customer },
    { id: 'method', header: 'Method', cell: (p) => <>{p.provider === 'cod' ? 'Cash on delivery' : `Online${p.method ? `, ${p.method}` : ''}`}{p.providerPaymentId && <span className="block text-xs break-all text-muted">{p.providerPaymentId}</span>}</> },
    { id: 'status', header: 'Status', cell: (p) => <><Badge {...PAYMENT_STATUS[p.status]} />{p.failureReason && <span className="block text-muted">{p.failureReason}</span>}</> },
    { id: 'amount', header: 'Amount', right: true, cell: (p) => <>{rupees(p.amountPaise)}{p.refundedPaise > 0 && <span className="block text-muted">{rupees(p.refundedPaise)} refunded</span>}</> },
    { id: 'action', header: 'Action', lead: true, right: true, cell: (p) => (p.cashDue && p.orderNumber ? <CollectCash paymentId={p.id} amountPaise={p.amountPaise} orderNumber={p.orderNumber} /> : canRefund(p) ? <Button onClick={() => setRefunding(p)}>Refund</Button> : null) },
  ], []);
  return (
    <>
      <PageHeader title="Payments"><Button busy={download.isPending} onClick={() => download.mutate()}>{list.filtered ? 'Download these as CSV' : 'Download CSV'}</Button></PageHeader>
      <FilterBar filtered={list.filtered} onClear={list.clear}>
        <SearchBox label="Search payments" placeholder="Order number, payment ID or name" value={filters.q} onSearch={(q) => list.set({ q })} />
        <FilterSelect label="Status" all="Any status" value={filters.status} options={STATUSES} onChange={(status) => list.set({ status })} />
        <FilterSelect label="Method" all="Any method" value={filters.kind} options={KINDS} onChange={(kind) => list.set({ kind })} />
        <DateFilter label="From" value={filters.from} max={filters.to ?? list.today} onChange={(from) => list.set({ from })} />
        <DateFilter label="To" value={filters.to} min={filters.from} max={list.today} onChange={(to) => list.set({ to })} />
      </FilterBar>
      <QueryView query={query}>
        {(d) => (
          <>
            <dl className="mb-5 flex flex-wrap gap-x-10 gap-y-3 border-y border-line py-3">
              {([['Collected', d.collectedPaise], ['Refunded', d.refundedPaise], ['Cash still due', d.codDuePaise]] as const).map(([label, paise]) => (
                <div key={label}><dt className="text-muted">{label}</dt><dd className="text-lg font-bold tabular-nums">{rupees(paise)}</dd></div>
              ))}
            </dl>
            {d.items.length ? <><DataTable caption="Payments" rows={d.items} columns={columns} idOf={(p) => p.id} /><Pager {...d} onPage={list.setPage} /></>
              : <Empty title={list.filtered ? 'No payments match' : 'No payments yet'}>{list.filtered ? 'Try another search or clear the filters.' : 'Every online payment and cash order is listed here.'}</Empty>}
          </>
        )}
      </QueryView>
      {refunding && <RefundDialog payment={refunding} onClose={() => setRefunding(null)} />}
    </>
  );
}
