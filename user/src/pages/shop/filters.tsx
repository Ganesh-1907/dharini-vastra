import { useId, type ReactNode } from 'react';
import type { Schemas } from '@/api/client';
import { Icon, Picture } from '@/components/ui';
import { rupees } from '@/lib/format';

export type Facets = Schemas['Filters'];
export const LISTS = ['category', 'fabric', 'occasion'] as const;
export const FILTER_KEYS = [...LISTS, 'minPrice', 'maxPrice', 'inStock', 'newArrival', 'trending'] as const;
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
  if (p.get('trending') === 'true') chips.push({ id: 'trending', label: 'Trending', next: without(p, 'trending') });
  return chips;
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <details open className="group border-t border-line py-2">
    <summary className="flex min-h-12 list-none items-center justify-between font-display text-lg [&::-webkit-details-marker]:hidden">{title}<Icon name="down" className="size-5 text-gold group-open:rotate-180" /></summary>
    <fieldset className="pb-4"><legend className="sr-only">{title}</legend>{children}</fieldset>
  </details>
);
interface Choice { label: string; checked: boolean; onChange: () => void }
// The real checkbox covers its label, so taps, keyboards and screen readers all meet the same control.
const cover = 'peer absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-[inherit]';
/** A rounded button that stays filled while chosen. */
const Pill = ({ label, checked, onChange }: Choice) => (
  <label className="relative inline-flex rounded-full"><input type="checkbox" checked={checked} onChange={onChange} className={cover} />
    <span className="inline-flex min-h-11 items-center rounded-full border border-line bg-bg px-4 text-[15px] font-semibold peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary peer-hover:border-gold lg:min-h-10">{label}</span>
  </label>
);
const Row = ({ label, checked, onChange, image }: Choice & { image?: string | null }) => (
  <label className="relative flex min-h-12 items-center gap-3 rounded-md"><input type="checkbox" checked={checked} onChange={onChange} className={cover} />
    {image !== undefined && <span className="size-10 shrink-0 overflow-hidden rounded-full border border-gold bg-sunken">{image && <Picture url={image} alt="" sizes="40px" className="size-full" />}</span>}
    <span className="flex-1 peer-checked:font-bold">{label}</span>
    <span aria-hidden="true" className={`grid size-5 place-items-center rounded-[4px] border ${checked ? 'border-primary bg-primary text-on-primary' : 'border-muted bg-surface'}`}>{checked && <Icon name="check" className="size-4" />}</span>
  </label>
);
function PriceField({ label, value, placeholder, onCommit }: { label: string; value: string; placeholder: string; onCommit: (v: string) => void }) {
  const id = useId();
  return (
    <div className="flex-1">
      <label htmlFor={id} className="mb-1 block text-sm text-muted">{label}</label>
      <input key={value} id={id} type="text" inputMode="numeric" defaultValue={value} placeholder={placeholder} className="min-h-11 w-full rounded-md border border-muted/60 bg-bg px-3"
        onBlur={(e) => { const v = rupeeText(e.target.value); if (v !== value) onCommit(v); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    </div>
  );
}
const RANGES = [{ min: '', max: '2000', label: 'Under ₹2,000' }, { min: '2000', max: '5000', label: '₹2,000 to ₹5,000' }, { min: '5000', max: '10000', label: '₹5,000 to ₹10,000' }, { min: '10000', max: '', label: 'Over ₹10,000' }];
/** The same fields serve the side panel (changes at once) and the phone sheet (changes on Apply). */
export function FilterFields({ facets: f, params: p, onChange }: { facets: Facets; params: URLSearchParams; onChange: (next: URLSearchParams) => void }) {
  const toggle = (key: string, value: string) => { const now = listOf(p, key); onChange(withValue(p, key, (now.includes(value) ? now.filter((x) => x !== value) : [...now, value]).join(','))); };
  const flag = (key: string) => onChange(withValue(p, key, p.get(key) === 'true' ? '' : 'true'));
  const picks = (key: string, slug: string, label: string) => ({ label, checked: listOf(p, key).includes(slug), onChange: () => toggle(key, slug) });
  // Ranges with nothing in the store are left out.
  const ranges = RANGES.filter((r) => f.minPaise <= (Number(r.max) || 1e9) * 100 && f.maxPaise >= Number(r.min) * 100);
  return (
    <div>
      {f.categories.length > 0 && <Group title="Category">{f.categories.map((g) => <Row key={g.slug} image={g.image} {...picks('category', g.slug, g.name)} />)}</Group>}
      {f.fabrics.length > 0 && <Group title="Fabric"><div className="flex flex-wrap gap-2">{f.fabrics.map((g) => <Pill key={g.slug} {...picks('fabric', g.slug, g.name)} />)}</div></Group>}
      <Group title="Price in rupees">
        <div className="mb-4 flex flex-wrap gap-2">
          {ranges.map(({ min, max, label }) => {
            const on = (p.get('minPrice') ?? '') === min && (p.get('maxPrice') ?? '') === max;
            return <Pill key={label} label={label} checked={on} onChange={() => onChange(withValue(withValue(p, 'minPrice', on ? '' : min), 'maxPrice', on ? '' : max))} />;
          })}
        </div>
        <div className="flex gap-3">
          <PriceField label="From" value={p.get('minPrice') ?? ''} placeholder={String(Math.floor(f.minPaise / 100))} onCommit={(v) => onChange(withValue(p, 'minPrice', v))} />
          <PriceField label="Up to" value={p.get('maxPrice') ?? ''} placeholder={String(Math.ceil(f.maxPaise / 100))} onCommit={(v) => onChange(withValue(p, 'maxPrice', v))} />
        </div>
      </Group>
      {f.occasions.length > 0 && <Group title="Occasion"><div className="flex flex-wrap gap-2">{f.occasions.map((g) => <Pill key={g.slug} {...picks('occasion', g.slug, g.name)} />)}</div></Group>}
      <Group title="Availability"><Row label="In stock only" checked={p.get('inStock') === 'true'} onChange={() => flag('inStock')} /><Row label="New arrivals only" checked={p.get('newArrival') === 'true'} onChange={() => flag('newArrival')} /><Row label="Trending only" checked={p.get('trending') === 'true'} onChange={() => flag('trending')} /></Group>
    </div>
  );
}
