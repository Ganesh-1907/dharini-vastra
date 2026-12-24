import type { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Dashboard } from '@/api/types';
import { count, date, rupees, shortRupees } from '@/lib/format';
import { Section } from '@/ui/page';

const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayLabel = (iso: string) => shortDay.format(new Date(iso));
const TICK = { fill: 'var(--muted)', fontSize: 12 };
const HOVER = { fill: 'var(--sunken)' };

const Tip = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="rounded border border-edge bg-surface px-3 py-2 text-text"><p className="font-semibold">{title}</p>{children}</div>
);

function Numbers({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <details className="mt-3">
      <summary className="flex min-h-11 w-fit items-center font-semibold text-link underline underline-offset-4 md:min-h-8">Show the numbers</summary>
      <div className="max-h-72 overflow-auto">
        <table className="w-full max-w-md text-left tabular-nums">
          <thead><tr>{head.map((h) => <th key={h} scope="col" className="py-1 pr-4 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-line">{r.map((c, i) => <td key={i} className="py-1 pr-4">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

function Daily({ daily }: { daily: Dashboard['daily'] }) {
  if (!daily.some((d) => d.orders)) return <p className="text-muted">No sales in the last 30 days yet. The chart starts with your first order.</p>;
  return (
    <>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={daily} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} title="Sales for each of the last 30 days">
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" tickFormatter={dayLabel} tick={TICK} tickLine={false} axisLine={{ stroke: 'var(--edge)' }} minTickGap={24} />
            <YAxis tickFormatter={shortRupees} tick={TICK} tickLine={false} axisLine={false} width={58} />
            <Tooltip cursor={HOVER} content={({ active, payload }) => {
              const d = payload?.[0]?.payload as Dashboard['daily'][number] | undefined;
              return active && d ? <Tip title={date(d.date)}><p>{rupees(d.salesPaise)}</p><p className="text-muted">{count(d.orders, 'order')}</p></Tip> : null;
            }} />
            <Bar dataKey="salesPaise" name="Sales" fill="var(--chart)" radius={[2, 2, 0, 0]} maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Numbers head={['Day', 'Sales', 'Orders']} rows={daily.map((d) => [date(d.date), rupees(d.salesPaise), String(d.orders)])} />
    </>
  );
}

function Fabrics({ fabrics }: { fabrics: Dashboard['fabrics'] }) {
  if (!fabrics.length) return <p className="text-muted">You will see which weaves sell best once orders come in.</p>;
  return (
    <>
      <div style={{ height: fabrics.length * 38 + 34 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={fabrics} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} title="Sales by fabric in the last 30 days">
            <CartesianGrid horizontal={false} stroke="var(--line)" />
            <XAxis type="number" tickFormatter={shortRupees} tick={TICK} tickLine={false} axisLine={false} minTickGap={30} />
            <YAxis type="category" dataKey="name" tick={{ ...TICK, fill: 'var(--text)' }} tickLine={false} axisLine={{ stroke: 'var(--edge)' }} width={104} />
            <Tooltip cursor={HOVER} content={({ active, payload }) => {
              const f = payload?.[0]?.payload as Dashboard['fabrics'][number] | undefined;
              return active && f ? <Tip title={f.name}><p>{rupees(f.salesPaise)}</p></Tip> : null;
            }} />
            <Bar dataKey="salesPaise" name="Sales" fill="var(--chart)" radius={[0, 2, 2, 0]} maxBarSize={20} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Numbers head={['Fabric', 'Sales']} rows={fabrics.map((f) => [f.name, rupees(f.salesPaise)])} />
    </>
  );
}

export default function DashboardCharts({ daily, fabrics }: Pick<Dashboard, 'daily' | 'fabrics'>) {
  return (
    <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <Section title="Sales in the last 30 days" note="After refunds. Cancelled orders are left out."><Daily daily={daily} /></Section>
      <Section title="Sales by fabric" note="Last 30 days, before refunds."><Fabrics fabrics={fabrics} /></Section>
    </div>
  );
}
