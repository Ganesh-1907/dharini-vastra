import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './icon';

export function PageHeader({ title, back, children, note }: { title: string; back?: { to: string; label: string }; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <title>{`${title} | Dharini Vastra admin`}</title>
      <div className="min-w-0">
        {back && <Link to={back.to} className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-muted hover:text-text md:min-h-8"><Icon name="left" size={16} />{back.label}</Link>}
        <h1 tabIndex={-1} className="font-display text-3xl leading-tight font-semibold break-words outline-none md:text-4xl">{title}</h1>
        {note && <div className="mt-1 text-muted">{note}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** A titled part of a page, set apart by a rule instead of a card. */
export function Section({ title, note, actions, children, className = '' }: { title: string; note?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`border-t border-line pt-5 pb-8 ${className}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="text-base font-bold">{title}</h2>
          {note && <div className="mt-0.5 max-w-prose text-muted">{note}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Notice({ children, tone = 'warn' }: { children: ReactNode; tone?: 'warn' | 'info' }) {
  return <div className={`border-l-4 px-4 py-3 ${tone === 'warn' ? 'border-gold bg-warn-soft text-warn' : 'border-info bg-info-soft text-info'}`}>{children}</div>;
}

export function Facts({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5">
      {items.map(([label, value]) => <div key={label} className="contents"><dt className="text-muted">{label}</dt><dd className="min-w-0 break-words">{value}</dd></div>)}
    </dl>
  );
}

export function Tabs({ label, items }: { label: string; items: { to: string; label: string; current: boolean }[] }) {
  return (
    <nav aria-label={label} className="-mx-4 mb-6 overflow-x-auto border-b border-line px-4 md:mx-0 md:px-0">
      <ul className="flex gap-5">
        {items.map((t) => (
          <li key={t.to}>
            <Link to={t.to} aria-current={t.current ? 'page' : undefined} className={`-mb-px flex min-h-11 items-center border-b-2 whitespace-nowrap ${t.current ? 'border-gold font-bold text-text' : 'border-transparent text-muted hover:text-text'}`}>{t.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
