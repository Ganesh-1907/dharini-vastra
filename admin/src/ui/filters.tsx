import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from './button';
import { Field, type Option } from './fields';

export function SearchBox({ label, value, onSearch, placeholder }: { label: string; value: string | undefined; onSearch: (text: string | undefined) => void; placeholder?: string }) {
  const [text, setText] = useState(value ?? '');
  const [from, setFrom] = useState(value);
  // Follow the address bar when Back or "Clear filters" changes it.
  if (from !== value) {
    setFrom(value);
    setText(value ?? '');
  }
  const submit = (e: FormEvent) => { e.preventDefault(); onSearch(text.trim() || undefined); };
  return (
    <form role="search" onSubmit={submit} className="flex min-w-0 basis-full items-end gap-2 sm:basis-80">
      <Field label={label} className="grow">
        {(a) => <input {...a} type="search" maxLength={100} value={text} placeholder={placeholder} className="control" onChange={(e) => { setText(e.target.value); if (!e.target.value && value) onSearch(undefined); }} />}
      </Field>
      <Button type="submit" icon="search">Search</Button>
    </form>
  );
}

export function FilterSelect({ label, value, options, all, onChange }: { label: string; value: string | undefined; options: Option[]; all: string; onChange: (value: string | undefined) => void }) {
  return (
    <Field label={label} className="grow basis-36 sm:grow-0">
      {(a) => (
        <select {...a} value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)} className="control">
          <option value="">{all}</option>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  );
}

export function DateFilter({ label, value, min, max, onChange }: { label: string; value: string | undefined; min?: string | undefined; max?: string | undefined; onChange: (value: string | undefined) => void }) {
  return <Field label={label} className="grow basis-36 sm:grow-0">{(a) => <input {...a} type="date" value={value ?? ''} min={min} max={max} onChange={(e) => onChange(e.target.value || undefined)} className="control" />}</Field>;
}

export function FilterBar({ children, filtered, onClear }: { children: ReactNode; filtered: boolean; onClear: () => void }) {
  return (
    <div className="panel mb-5 flex flex-wrap items-end gap-3 p-4">
      {children}
      {filtered && <Button look="quiet" onClick={onClear}>Clear filters</Button>}
    </div>
  );
}
