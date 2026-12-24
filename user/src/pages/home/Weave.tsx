import { useId, type ReactNode } from 'react';

const gold = 'var(--c-gold)', pale = 'var(--c-soft-gold)', maroon = 'var(--c-primary)', deep = 'var(--c-primary-hover)', cloth = 'var(--c-sunken)', ink = 'var(--c-ink)';

/** Drawings of cloth for fabrics that have no photo yet. Each one follows how that fabric is really built. */
const looks: Record<string, (id: string) => ReactNode> = {
  // Checked body, wide contrast border with temple peaks.
  kanchipuram: (id) => <>
    <defs><pattern id={`${id}a`} width="30" height="30" patternUnits="userSpaceOnUse"><path d="M0 0H30M0 0V30" stroke={gold} strokeWidth="1.4" /><circle cx="15" cy="15" r="2.2" fill={gold} /></pattern>
      <pattern id={`${id}b`} width="20" height="30" patternUnits="userSpaceOnUse"><path d="M0 30L10 0L20 30Z" fill={maroon} /></pattern></defs>
    <rect width="300" height="400" fill={cloth} /><rect width="300" height="270" fill={`url(#${id}a)`} />
    <rect y="240" width="300" height="30" fill={`url(#${id}b)`} /><rect y="270" width="300" height="130" fill={maroon} />
    {[282, 288, 340, 346, 384].map((y) => <rect key={y} y={y} width="300" height="3" fill={gold} />)}
    {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${i * 40 + 10} 330l10-28l10 28l-10-8z`} fill={gold} />)}
  </>,
  // Striped body joined to the pallu by a row of loops.
  ilkal: (id) => <>
    <defs><pattern id={`${id}a`} width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 4H22M0 9H22" stroke={maroon} strokeWidth="1.2" /></pattern>
      <pattern id={`${id}b`} width="24" height="36" patternUnits="userSpaceOnUse"><path d="M3 36V9a4.5 4.5 0 0 1 9 0V36M15 0V27a4.5 4.5 0 0 0 9 0V0" fill="none" stroke={pale} strokeWidth="3" /></pattern></defs>
    <rect width="300" height="400" fill={cloth} /><rect width="300" height="220" fill={`url(#${id}a)`} />
    <rect y="220" width="300" height="180" fill={deep} /><rect y="222" width="300" height="36" fill={`url(#${id}b)`} />
    {[280, 296, 352, 368].map((y) => <rect key={y} y={y} width="300" height="6" fill={pale} />)}
    <path d={`M0 340${'l10-28l10 28'.repeat(15)}z`} fill={maroon} />
  </>,
  // Crinkled, falling in soft waves.
  georgette: () => <>
    <rect width="300" height="400" fill={deep} />
    {Array.from({ length: 26 }, (_, i) => <path key={i} d={`M${i * 13 - 20} 0c14 70-12 130 4 200s-10 130 6 200`} fill="none" stroke={i % 3 ? maroon : pale} strokeWidth={i % 3 ? 5 : 1} opacity={i % 3 ? 0.9 : 0.55} />)}
  </>,
  // Sheer: two see-through layers over each other.
  organza: (id) => <>
    <defs><pattern id={`${id}a`} width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0H5M0 0V5" stroke={gold} strokeWidth="0.7" /></pattern></defs>
    <rect width="300" height="400" fill={cloth} /><rect width="300" height="400" fill={`url(#${id}a)`} opacity="0.7" />
    <path d="M0 0H190L110 400H0Z" fill={pale} opacity="0.45" /><path d="M120 0H300V400H220Z" fill={gold} opacity="0.28" /><path d="M190 0L110 400M120 0L220 400" stroke={gold} strokeWidth="3" />
  </>,
  plain: (id) => <>
    <defs><pattern id={`${id}a`} width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 3H6M6 9H12" stroke={ink} strokeWidth="1" opacity="0.25" /><path d="M3 6V12M9 0V6" stroke={gold} strokeWidth="1" opacity="0.7" /></pattern></defs>
    <rect width="300" height="400" fill={cloth} /><rect width="300" height="400" fill={`url(#${id}a)`} /><rect y="330" width="300" height="5" fill={maroon} /><rect y="341" width="300" height="34" fill={maroon} /><rect y="381" width="300" height="5" fill={gold} />
  </>,
};
export function Weave({ name, className = '' }: { name: string; className?: string }) {
  const id = useId();
  const key = Object.keys(looks).find((k) => name.toLowerCase().includes(k)) ?? 'plain';
  return <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">{looks[key]!(id)}</svg>;
}
