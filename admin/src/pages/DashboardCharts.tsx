import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Dashboard } from '@/api/types';
import { count, date, number, rupees, shortRupees } from '@/lib/format';
import { Section } from '@/ui/page';

const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const day = (iso: string) => shortDay.format(new Date(iso));
const month = (iso: string) => monthYear.format(new Date(iso));

type Key = keyof Dashboard['trend'];
type Period = Dashboard['trend'][Key][number];
const VIEWS: Record<Key, { label: string; head: string; note: string; tick: (iso: string) => string; full: (iso: string) => string }> = {
  day: { label: 'Daily', head: 'Day', note: 'Last 30 days', tick: day, full: date },
  week: { label: 'Weekly', head: 'Week from', note: 'Last 12 weeks, starting on Mondays', tick: day, full: (iso) => `Week from ${date(iso)}` },
  month: { label: 'Monthly', head: 'Month', note: 'Last 12 months', tick: month, full: month },
};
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

/** One measure over time. Sales and orders get a chart each, since they have different scales. */
function Trend({ title, total, periods, view, measure }: { title: string; total: string; periods: Period[]; view: Key; measure: 'salesPaise' | 'orders' }) {
  const { tick, full, note } = VIEWS[view];
  const money = measure === 'salesPaise';
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 flex items-baseline justify-between gap-3"><span className="font-semibold">{title}</span><span className="text-xl font-semibold">{total}</span></figcaption>
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={periods} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} title={`${title}. ${note}`}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" tickFormatter={tick} tick={TICK} tickLine={false} axisLine={{ stroke: 'var(--edge)' }} minTickGap={16} />
            {/* An empty store still gets a sensible scale. */}
            <YAxis domain={[0, periods.some((p) => p[measure] > 0) ? 'auto' : money ? 100_000 : 4]} allowDecimals={false} tickFormatter={money ? shortRupees : number} tick={TICK} tickLine={false} axisLine={false} width={money ? 58 : 32} />
            <Tooltip cursor={HOVER} content={({ active, payload }) => {
              const d = payload?.[0]?.payload as Period | undefined;
              return active && d ? <Tip title={full(d.date)}><p>{rupees(d.salesPaise)}</p><p className="text-muted">{count(d.orders, 'order')}</p></Tip> : null;
            }} />
            <Bar dataKey={measure} name={title} fill="var(--chart)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

function Sales({ trend }: { trend: Dashboard['trend'] }) {
  const [view, setView] = useState<Key>('week');
  const periods = trend[view];
  const sum = (k: 'salesPaise' | 'orders') => periods.reduce((a, p) => a + p[k], 0);
  return (
    <Section title="Revenue and orders" note={`${VIEWS[view].note}. After refunds, without cancelled orders.`} actions={
      <div role="group" aria-label="Show by" className="flex rounded border border-edge p-0.5">
        {(Object.keys(VIEWS) as Key[]).map((k) => (
          <button key={k} type="button" aria-pressed={k === view} onClick={() => setView(k)} className={`min-h-11 rounded-[4px] px-3 md:min-h-8 ${k === view ? 'bg-primary font-semibold text-on-primary' : 'hover:bg-sunken'}`}>{VIEWS[k].label}</button>
        ))}
      </div>
    }>
      {!sum('orders') && <p className="mb-4 text-muted">No orders in this time yet. The bars fill in as orders arrive.</p>}
      <div className="grid gap-8 lg:grid-cols-2">
        <Trend title="Revenue" total={rupees(sum('salesPaise'))} periods={periods} view={view} measure="salesPaise" />
        <Trend title="Orders" total={number(sum('orders'))} periods={periods} view={view} measure="orders" />
      </div>
      <Numbers head={[VIEWS[view].head, 'Revenue', 'Orders']} rows={periods.map((p) => [view === 'month' ? month(p.date) : date(p.date), rupees(p.salesPaise), number(p.orders)])} />
    </Section>
  );
}

/** Names on the left, a bar for each, and its value at the end of the bar. */
function Ranked({ title, rows, show }: { title: string; rows: { name: string; value: number }[]; show: (n: number) => string }) {
  return (
    <div style={{ height: rows.length * 38 + 8 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }} title={title}>
          <XAxis type="number" hide domain={[0, (max: number) => max || 1]} />
          <YAxis type="category" dataKey="name" tick={{ ...TICK, fill: 'var(--text)', fontSize: 13 }} tickLine={false} axisLine={{ stroke: 'var(--edge)' }} width={124} />
          <Tooltip cursor={HOVER} content={({ active, payload }) => {
            const d = payload?.[0]?.payload as { name: string; value: number } | undefined;
            return active && d ? <Tip title={d.name}><p>{show(d.value)}</p></Tip> : null;
          }} />
          <Bar dataKey="value" name={title} fill="var(--chart)" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
            <LabelList dataKey="value" position="right" fill="var(--text)" fontSize={13} formatter={(v) => show(Number(v))} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function DashboardCharts({ trend, products, fabrics }: Pick<Dashboard, 'trend' | 'products' | 'fabrics'>) {
  return (
    <>
      <Sales trend={trend} />
      <div className="grid gap-x-5 lg:grid-cols-2">
        <Section title="Products by category" note={`${count(products.total, 'product')} in all, with drafts.`}>
          {products.byCategory.length ? <Ranked title="Products by category" rows={products.byCategory.map((c) => ({ name: c.name, value: c.count }))} show={number} /> : <p className="text-muted">Add a category to start.</p>}
        </Section>
        <Section title="Revenue by fabric" note="Last 30 days, before refunds.">
          {fabrics.length ? <Ranked title="Revenue by fabric" rows={fabrics.map((f) => ({ name: f.name, value: f.salesPaise }))} show={shortRupees} /> : <p className="text-muted">You will see which weaves sell best once orders come in.</p>}
        </Section>
      </div>
    </>
  );
}
