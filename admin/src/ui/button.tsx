import type { ComponentProps, ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from './icon';

type Look = 'primary' | 'outline' | 'quiet' | 'danger' | 'danger-outline';
const LOOKS: Record<Look, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  outline: 'border border-edge bg-surface text-text hover:bg-sunken',
  quiet: 'text-link hover:bg-sunken',
  danger: 'bg-danger-fill text-on-primary hover:brightness-90',
  'danger-outline': 'border border-danger bg-surface text-danger hover:bg-danger-soft',
};
const BASE = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-3.5 text-center font-semibold transition-colors disabled:opacity-55 md:min-h-9';

interface Extras { look?: Look; icon?: IconName }

export function Button({ look = 'outline', icon, busy, className = '', children, disabled, type = 'button', ...rest }: ComponentProps<'button'> & Extras & { busy?: boolean }) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={`${BASE} ${LOOKS[look]} ${className}`} {...rest}>
      {busy ? <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function LinkButton({ look = 'outline', icon, className = '', children, ...rest }: ComponentProps<typeof Link> & Extras) {
  return <Link className={`${BASE} ${LOOKS[look]} ${className}`} {...rest}>{icon && <Icon name={icon} />}{children}</Link>;
}

export function IconButton({ label, icon, className = '', type = 'button', ...rest }: Omit<ComponentProps<'button'>, 'children'> & { label: string; icon: IconName }) {
  return (
    <button type={type} aria-label={label} title={label} className={`grid size-11 shrink-0 place-items-center rounded-md text-muted hover:bg-sunken hover:text-text disabled:opacity-40 md:size-9 ${className}`} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

export function OutLink({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`inline-flex min-h-11 items-center gap-1.5 font-semibold text-link underline underline-offset-4 md:min-h-9 ${className}`}>
      {children}<Icon name="external" size={15} /><span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
export const textLink = 'font-semibold text-link underline decoration-1 underline-offset-4 hover:decoration-2';
