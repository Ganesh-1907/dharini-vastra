import { useId, type ReactNode } from 'react';
import type { Schemas } from '@/api/client';
import { rupees } from '@/lib/format';

export type Facets = Schemas['Filters'];
export const LISTS = ['category', 'fabric', 'occasion', 'colour'] as const;
export const FILTER_KEYS = [...LISTS, 'minPrice', 'maxPrice', 'inStock', 'newArrival'] as const;
export const listOf = (p: URLSearchParams, key: string) => p.get(key)?.split(',').filter(Boolean) ?? [];
export const without = (p: URLSearchParams, key: string, value?: string) => {
  const next = new URLSearchParams(p);
  const rest = value === undefined ? [] : listOf(p, key).filter((x) => x !== value);
  if (rest.length) next.set(key, rest.join(',')); else next.delete(key);
  return next;
};
const withValue = (p: URLSearchParams, key: string, value: string) => { const next = new URLSearchParams(p); if (value) next.set(key, value); else next.delete(key); return next; };
export const clearFilters = (p: URLSearchParams) => { const next = new URLSearchParams(p); FILTER_KEYS.forEach((k) => next.delete(k)); return next; };
/** Accepts what people type, such as 2,500 */
const rupeeText = (s: string) => s.replace(/[^\d]/g, '').slice(0, 7);

export function chipsOf(p: URLSearchParams, f: Facets | undefined) {
  const names = new Map<string, string>([...(f?.categories ?? []).map((g) => [`category:${g.slug}`, g.name] as const), ...(f?.fabrics ?? []).map((g) => [`fabric:${g.slug}`, g.name] as const), ...(f?.occasions ?? []).map((g) => [`occasion:${g.slug}`, g.name] as const)]);
  const readable = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replaceAll('-', ' ');
  const chips = LISTS.flatMap((key) => listOf(p, key).map((v) => ({ id: `${key}:${v}`, label: names.get(`${key}:${v}`) ?? readable(v), next: without(p, key, v) })));
  const min = Number(p.get('minPrice')), max = Number(p.get('maxPrice'));
  if (min) chips.push({ id: 'min', label: `From ${rupees(min * 100)}`, next: without(p, 'minPrice') });
  if (max) chips.push({ id: 'max', label: `Up to ${rupees(max * 100)}`, next: without(p, 'maxPrice') });
  if (p.get('inStock') === 'true') chips.push({ id: 'stock', label: 'In stock', next: without(p, 'inStock') });
  if (p.get('newArrival') === 'true') chips.push({ id: 'new', label: 'New arrivals', next: without(p, 'newArrival') });
  return chips;
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <details open className="group border-b border-line py-2">
    <summary className="flex min-h-11 list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">{title}<span aria-hidden="true" className="text-xl font-normal group-open:hidden">+</span><span aria-hidden="true" className="hidden text-xl font-normal group-open:block">−</span></summary>
    <fieldset className="pb-3"><legend className="sr-only">{title}</legend>{children}</fieldset>
  </details>
);
const Check = ({ label, checked, onChange, hex }: { label: string; checked: boolean; onChange: () => void; hex?: string }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-3 lg:min-h-9">
    <input type="checkbox" checked={checked} onChange={onChange} className="size-[18px] accent-primary" />
    {hex && <span className="size-5 rounded-full border border-line" style={{ background: hex }} aria-hidden="true" />}{label}
  </label>
);
function PriceField({ label, value, placeholder, onCommit }: { label: string; value: string; placeholder: string; onCommit: (v: string) => void }) {
  const id = useId();
  return (
    <div className="flex-1">
      <label htmlFor={id} className="mb-1 block text-sm text-muted">{label}</label>
      <input key={value} id={id} type="text" inputMode="numeric" defaultValue={value} placeholder={placeholder} className="min-h-11 w-full rounded-sm border border-muted/60 bg-surface px-3"
        onBlur={(e) => { const v = rupeeText(e.target.value); if (v !== value) onCommit(v); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    </div>
  );
}
/** The same fields serve the side panel (changes at once) and the phone sheet (changes on Apply). */
export function FilterFields({ facets: f, params: p, onChange }: { facets: Facets; params: URLSearchParams; onChange: (next: URLSearchParams) => void }) {
  const toggle = (key: string, value: string) => { const now = listOf(p, key); onChange(withValue(p, key, (now.includes(value) ? now.filter((x) => x !== value) : [...now, value]).join(','))); };
  const flag = (key: string) => onChange(withValue(p, key, p.get(key) === 'true' ? '' : 'true'));
  const groups = [['Category', 'category', f.categories], ['Fabric', 'fabric', f.fabrics], ['Occasion', 'occasion', f.occasions]] as const;
  return (
    <div>
      {groups.map(([title, key, items]) => items.length > 0 && <Group key={key} title={title}>{items.map((g) => <Check key={g.slug} label={g.name} checked={listOf(p, key).includes(g.slug)} onChange={() => toggle(key, g.slug)} />)}</Group>)}
      {f.colours.length > 0 && <Group title="Colour"><div className="grid grid-cols-2 gap-x-3">{f.colours.map((c) => <Check key={c.name} label={c.name} hex={c.hex} checked={listOf(p, 'colour').includes(c.name)} onChange={() => toggle('colour', c.name)} />)}</div></Group>}
      <Group title="Price in rupees">
        <div className="flex gap-3">
          <PriceField label="From" value={p.get('minPrice') ?? ''} placeholder={String(Math.floor(f.minPaise / 100))} onCommit={(v) => onChange(withValue(p, 'minPrice', v))} />
          <PriceField label="Up to" value={p.get('maxPrice') ?? ''} placeholder={String(Math.ceil(f.maxPaise / 100))} onCommit={(v) => onChange(withValue(p, 'maxPrice', v))} />
        </div>
      </Group>
      <Group title="Availability"><Check label="In stock only" checked={p.get('inStock') === 'true'} onChange={() => flag('inStock')} /><Check label="New arrivals only" checked={p.get('newArrival') === 'true'} onChange={() => flag('newArrival')} /></Group>
    </div>
  );
}
