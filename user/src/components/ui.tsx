import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router';
import { messageOf } from '@/api/client';
import { media, srcSet } from '@/lib/config';
import { percentOff, rupees } from '@/lib/format';
import { Lotus } from './ornament';

const looks = {
  gold: 'bg-soft-gold text-deep hover:bg-on-deep',
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  outline: 'border border-gold text-ink hover:border-primary hover:bg-primary hover:text-on-primary',
  /** On photographs, whatever the theme. */
  light: 'border border-on-deep/70 text-on-deep hover:bg-on-deep hover:text-deep',
  quiet: 'text-accent underline underline-offset-4 decoration-1 hover:decoration-2',
} as const;
type Look = keyof typeof looks;
const shape = (look: Look, className = '') => `inline-flex min-h-12 items-center justify-center gap-2 rounded-md ${look === 'quiet' ? 'px-1' : 'px-7'} text-[15px] font-semibold disabled:opacity-50 ${looks[look]} ${className}`;

export function Button({ look = 'primary', busy, className, children, disabled, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; busy?: boolean }) {
  return <button type="button" {...p} disabled={disabled || busy} aria-busy={busy} className={shape(look, className)}>{busy && <Lotus className="w-5" />}{children}</button>;
}
export const LinkButton = ({ look = 'primary', className, ...p }: LinkProps & { look?: Look }) => <Link {...p} className={shape(look, className as string)} />;

/** Picture that picks the right size. Give `sizes` whenever it is not full width. */
export function Picture({ url, alt, sizes = '100vw', eager, className = '', focusX }: { url: string; alt: string; sizes?: string; eager?: boolean; className?: string; focusX?: number }) {
  return <img src={media(url, 800)} srcSet={srcSet(url)} sizes={sizes} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" className={`object-cover ${className}`} style={focusX === undefined ? undefined : { objectPosition: `${focusX}% 30%` }} />;
}
export function Price({ price, mrp, large }: { price: number; mrp: number; large?: boolean }) {
  const off = percentOff(price, mrp);
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2.5 tabular-nums ${large ? 'text-2xl' : 'text-[15px]'}`}>
      <span className="font-bold text-accent"><span className="sr-only">Price </span>{rupees(price)}</span>
      {off > 0 && <><s className="text-[0.85em] text-muted"><span className="sr-only">MRP </span>{rupees(mrp)}</s><span className="text-[0.85em] font-semibold text-success">{off}% off</span></>}
    </p>
  );
}

const field = 'w-full min-h-12 rounded-md border bg-surface px-3.5 text-ink placeholder:text-muted/80 focus-visible:outline-offset-0';
interface FieldProps { label: string; error?: string; hint?: ReactNode }
function Labelled({ id, label, error, hint, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-semibold">{label}</label>{children}
      {error ? <p id={`${id}-m`} role="alert" className="mt-1.5 text-sm font-semibold text-danger">{error}</p> : hint ? <p id={`${id}-m`} className="mt-1.5 text-sm text-muted">{hint}</p> : null}
    </div>
  );
}
const state = (id: string, p: FieldProps) => ({ id, 'aria-invalid': !!p.error, 'aria-describedby': p.error || p.hint ? `${id}-m` : undefined, className: `${field} ${p.error ? 'border-danger' : 'border-muted/60'}` });
/** Works with react-hook-form: <Input label="Name" error={errors.name?.message} {...register('name')} /> */
export function Input({ label, error, hint, end, ...p }: FieldProps & InputHTMLAttributes<HTMLInputElement> & { /** A button inside the right edge. */ end?: ReactNode }) {
  const id = useId();
  const look = state(id, { label, error, hint });
  if (!end) return <Labelled {...{ id, label, error, hint }}><input {...p} {...look} /></Labelled>;
  return <Labelled {...{ id, label, error, hint }}><div className="relative"><input {...p} {...look} className={`${look.className} pr-13`} />{end}</div></Labelled>;
}
export function Select({ label, error, hint, children, ...p }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return <Labelled {...{ id, label, error, hint }}><select {...p} {...state(id, { label, error, hint })}>{children}</select></Labelled>;
}
export function Textarea({ label, error, hint, ...p }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return <Labelled {...{ id, label, error, hint }}><textarea rows={4} {...p} {...state(id, { label, error, hint })} /></Labelled>;
}

/** Side drawer on wide screens, bottom sheet on phones. The browser's own dialog handles focus and Escape. */
export function Sheet({ open, onClose, title, side = 'right', children, footer }: { open: boolean; onClose: () => void; title: string; side?: 'right' | 'bottom' | 'center'; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); document.documentElement.style.overflow = 'hidden'; }
    if (!open && d.open) d.close();
    return () => { document.documentElement.style.overflow = ''; };
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} data-side={side} className="sheet" onClose={onClose} onCancel={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && <div className="flex h-full max-h-[inherit] flex-col bg-surface">
        <header className="flex items-center justify-between border-b border-line py-2 pr-2 pl-5">
          <h2 id={id} className="text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-12 place-items-center"><Icon name="close" /></button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
        {footer && <footer className="border-t border-line p-5 pb-[calc(1.25rem+var(--safe-b))]">{footer}</footer>}
      </div>}
    </dialog>
  );
}
export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return <div className="mx-auto max-w-md px-5 py-20 text-center"><Lotus className="mx-auto w-16 text-gold" /><h2 className="mt-6 text-h3">{title}</h2><p className="mt-2 text-muted">{text}</p>{children && <div className="mt-7 flex flex-wrap justify-center gap-3">{children}</div>}</div>;
}
export const Failed = ({ error, retry }: { error: unknown; retry: () => void }) => <div role="alert"><Empty title="This did not load" text={messageOf(error)}><Button onClick={retry}>Try again</Button></Empty></div>;
export const Skeleton = ({ className = '' }: { className?: string }) => <div aria-hidden="true" className={`skeleton ${className}`} />;

const icons = {
  close: 'M6 6l12 12M18 6L6 18', search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM16.2 16.2L21 21', bag: 'M5 8h14l1 13H4L5 8zM8.5 8V7a3.5 3.5 0 0 1 7 0v1',
  mail: 'M3 6h18v13H3zM3.5 6.5l8.5 7l8.5-7', phone: 'M6 3.5h3.5l1.5 5l-2.200 1.600a12 12 0 0 0 5.100 5.100l1.600-2.200l5 1.5v3.5a2 2 0 0 1-2.200 2A17 17 0 0 1 4 5.700A2 2 0 0 1 6 3.5z', pin: 'M12 21s-7-6.5-7-11.5a7 7 0 0 1 14 0c0 5-7 11.5-7 11.5zM12 7a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z',
  instagram: 'M8 3.5h8A4.5 4.5 0 0 1 20.5 8v8a4.5 4.5 0 0 1-4.5 4.5H8A4.5 4.5 0 0 1 3.5 16V8A4.5 4.5 0 0 1 8 3.5zM12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM17 7h.01', facebook: 'M14 21v-8h3l.5-3.5H14V7.5c0-1 .5-2 2-2h1.5V2.600S16.200 2.400 15 2.400c-2.700 0-4.5 1.600-4.5 4.5v2.600h-3V13h3v8z',
  youtube: 'M5.5 5.5h13a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-13a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3zM10 9l5 3l-5 3z', twitter: 'M4 4l11.5 16H20L8.5 4zM4.5 20l6.300-6.900M13.200 10.5L19.300 4',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z', eyeOff: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM4 4l16 16',
  heart: 'M12 20.5C5 15.5 3 12 3 8.7A4.7 4.7 0 0 1 12 6.6A4.7 4.7 0 0 1 21 8.7C21 12 19 15.5 12 20.5z', user: 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM4 21c.6-4.2 3.6-6 8-6s7.4 1.8 8 6',
  home: 'M4 11l8-7l8 7v9h-5v-6H9v6H4z', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', arrow: 'M4 12h16M14 6l6 6l-6 6', up: 'M12 20V4M6 10l6-6l6 6', downArrow: 'M12 4v16M6 14l6 6l6-6', left: 'M15 5l-7 7l7 7', right: 'M9 5l7 7l-7 7', down: 'M5 9l7 7l7-7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7', share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v8h14v-8', bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21.5h4', sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  auto: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 3v18M12 7.5h6.5M12 12h9M12 16.5h6.5',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4A8.5 8.5 0 1 0 20 14.5z', filter: 'M4 7h16M7 12h10M10 17h4', trash: 'M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14', back: 'M4 9h11a5 5 0 0 1 0 10H8M8 5L4 9l4 4', card: 'M3 6h18v12H3zM3 10h18M6.5 14.5h4', chat: 'M4 5h16v11H11l-5 4v-4H4z', menu: 'M4 7h16M4 12h16M4 17h16', truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4a2 2 0 0 0 0 4M17 19a2 2 0 1 0 0-4a2 2 0 0 0 0 4', play: 'M8 5l11 7l-11 7z', star: 'M12 3.5l2.6 5.6l6 .7l-4.5 4.1l1.2 6L12 16.9L6.7 19.9l1.2-6L3.4 9.8l6-.7z',
} as const;
export type IconName = keyof typeof icons;
export const Icon = ({ name, className = 'size-6', filled }: { name: IconName; className?: string; filled?: boolean }) => (
  <svg viewBox="0 0 24 24" className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>
);
export const Stars = ({ value, count }: { value: number; count?: number }) => (
  <span role="img" aria-label={`Rated ${value} out of 5${count ? ` from ${count} ${count === 1 ? 'review' : 'reviews'}` : ''}`} className="mt-1 flex items-center gap-0.5 text-gold">{[1, 2, 3, 4, 5].map((n) => <Icon key={n} name="star" filled={n <= Math.round(value)} className="size-4" />)}{count !== undefined && <span className="ml-1 text-sm text-muted">({count})</span>}</span>
);
/** Sets the title and share description of the current page. */
export function Meta({ title, description }: { title: string; description?: string }) {
  return <><title>{`${title} | Dharini Vastra`}</title>{description && <meta name="description" content={description} />}</>;
}
