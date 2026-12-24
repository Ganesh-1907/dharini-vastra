import { useId, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Icon } from './icon';

interface A11y { id: string; 'aria-invalid': true | undefined; 'aria-describedby': string | undefined }
interface FieldProps { label: string; hint?: ReactNode; error?: string | undefined; hideLabel?: boolean; className?: string }

/** Label, hint and error around one control. */
export function Field({ label, hint, error, hideLabel, className = '', children }: FieldProps & { children: (a: A11y) => ReactNode }) {
  const id = useId();
  const described = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(' ');
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1 block font-semibold'}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described || undefined })}
      {hint && <p id={`${id}-h`} className="mt-1 text-[0.8125rem] text-muted">{hint}</p>}
      {error && <p id={`${id}-e`} role="alert" className="mt-1 text-[0.8125rem] font-semibold text-danger">{error}</p>}
    </div>
  );
}

interface NumberBoxProps {
  value: number | null;
  onChange: (value: number | null) => void;
  /** Stored units per shown unit: 100 for rupees kept as paise and percentages kept as basis points. */
  scale?: number;
  prefix?: string;
  suffix?: string;
  negative?: boolean;
  onBlur?: () => void;
  ref?: Ref<HTMLInputElement>;
  disabled?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
}
/** Shows 1,25,000 when resting and plain digits while typing. */
export function NumberBox({ value, onChange, scale = 1, prefix, suffix, negative, onBlur, placeholder, ...input }: NumberBoxProps & Partial<A11y>) {
  const [typed, setTyped] = useState<string | null>(null);
  const plain = value === null ? '' : String(value / scale);
  const grouped = value === null ? '' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value / scale);
  const allowed = new RegExp(`^${negative ? '-?' : ''}\\d{0,9}${scale > 1 ? '(\\.\\d{0,2})?' : ''}$`);
  const change = (raw: string) => {
    const text = raw.replace(/[₹,\s%]/g, '');
    if (!allowed.test(text)) return;
    setTyped(text);
    onChange(/\d/.test(text) ? Math.round(Number(text) * scale) : null);
  };
  return (
    <div className="relative">
      {prefix && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted">{prefix}</span>}
      <input
        {...input} type="text" inputMode={negative ? 'text' : scale > 1 ? 'decimal' : 'numeric'} autoComplete="off" placeholder={placeholder && `e.g. ${placeholder}`} value={typed ?? grouped}
        onFocus={() => setTyped(plain)} onBlur={() => { setTyped(null); onBlur?.(); }} onChange={(e) => change(e.target.value)}
        className={`control tabular-nums ${prefix ? 'pl-7' : ''} ${suffix ? 'pr-12' : ''}`}
      />
      {suffix && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">{suffix}</span>}
    </div>
  );
}
export const MONEY = { scale: 100, prefix: '₹' } as const;

export function Check({ label, hint, checked, onChange, disabled, ref, onBlur }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; ref?: Ref<HTMLInputElement>; onBlur?: () => void }) {
  return (
    <label className={`flex min-h-11 items-start gap-2.5 py-2.5 md:min-h-9 md:py-1.5 ${disabled ? 'opacity-60' : ''}`}>
      <input ref={ref} type="checkbox" checked={checked} disabled={disabled} onBlur={onBlur} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4.5 shrink-0" />
      <span><span className="font-semibold">{label}</span>{hint && <span className="block text-[0.8125rem] text-muted">{hint}</span>}</span>
    </label>
  );
}

// The same controls connected to a form
interface Bound<T extends FieldValues> extends Omit<FieldProps, 'error'> { control: Control<T, unknown, unknown>; name: FieldPath<T>; disabled?: boolean }

/** A password with an eye button that shows what was typed. */
function SecretBox(input: ComponentProps<'input'>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input {...input} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} className="control pr-12" />
      <button type="button" aria-label="Show password" aria-pressed={shown} title={shown ? 'Hide password' : 'Show password'} disabled={input.disabled} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md text-muted hover:text-text">
        <Icon name={shown ? 'eyeOff' : 'eye'} size={20} />
      </button>
    </div>
  );
}

interface TextFieldProps<T extends FieldValues> extends Bound<T> {
  type?: 'text' | 'email' | 'password' | 'tel' | 'url' | 'date'; rows?: number; placeholder?: string; autoComplete?: string; maxLength?: number; list?: string; autoFocus?: boolean;
  onEdit?: (now: string, before: string) => void;
}
export function TextField<T extends FieldValues>({ control, name, type = 'text', rows, onEdit, placeholder, autoComplete = 'off', maxLength, list, autoFocus, disabled, ...field }: TextFieldProps<T>) {
  const { field: f, fieldState } = useController({ control, name });
  const value = (f.value ?? '') as string;
  const shared = {
    value, placeholder, autoComplete, maxLength, disabled, autoFocus, onBlur: f.onBlur, name: f.name,
    onChange: (e: { target: { value: string } }) => { f.onChange(e.target.value); onEdit?.(e.target.value, value); },
  };
  return (
    <Field {...field} error={fieldState.error?.message}>
      {(a) => (rows
        ? <textarea ref={f.ref} rows={rows} className="control py-2 leading-relaxed" {...shared} {...a} />
        : type === 'password' ? <SecretBox ref={f.ref} {...shared} {...a} />
          : <input ref={f.ref} type={type} list={list} className="control" {...shared} {...a} />)}
    </Field>
  );
}

export function NumberField<T extends FieldValues>({ control, name, disabled, scale, prefix, suffix, placeholder, ...field }: Bound<T> & Pick<NumberBoxProps, 'scale' | 'prefix' | 'suffix' | 'placeholder'>) {
  const { field: f, fieldState } = useController({ control, name });
  return (
    <Field {...field} error={fieldState.error?.message}>
      {(a) => <NumberBox ref={f.ref} value={f.value as number | null} onChange={f.onChange} onBlur={f.onBlur} disabled={disabled} scale={scale} prefix={prefix} suffix={suffix} placeholder={placeholder} {...a} />}
    </Field>
  );
}
export const MoneyField = <T extends FieldValues>(p: Bound<T> & Pick<NumberBoxProps, 'placeholder'>) => <NumberField {...p} {...MONEY} />;

export interface Option { value: string; label: string }
export function SelectField<T extends FieldValues>({ control, name, disabled, options, empty, nullable, ...field }: Bound<T> & { options: readonly Option[]; empty?: string; nullable?: boolean }) {
  const { field: f, fieldState } = useController({ control, name });
  return (
    <Field {...field} error={fieldState.error?.message}>
      {(a) => (
        <select ref={f.ref} name={f.name} value={(f.value as string | null) ?? ''} disabled={disabled} onBlur={f.onBlur} onChange={(e) => f.onChange(nullable && !e.target.value ? null : e.target.value)} className="control" {...a}>
          {empty !== undefined && <option value="">{empty}</option>}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  );
}

export function CheckField<T extends FieldValues>({ control, name, label, hint, disabled }: { control: Control<T, unknown, unknown>; name: FieldPath<T>; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  const { field: { ref, value, onChange, onBlur } } = useController({ control, name });
  return <Check ref={ref} label={label} hint={hint} disabled={disabled} checked={Boolean(value)} onChange={onChange} onBlur={onBlur} />;
}
export const optionsOf = (o: Record<string, string | { label: string }>): Option[] => Object.entries(o).map(([value, l]) => ({ value, label: typeof l === 'string' ? l : l.label }));
