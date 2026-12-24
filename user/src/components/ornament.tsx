import type { ReactNode } from 'react';

const petals = ['M0-24C7-13 7-3 0 6C-7-3-7-13 0-24Z', 'M-4 6C-14 1-18-8-16-18C-7-15-3-6-4 6Z', 'M4 6C14 1 18-8 16-18C7-15 3-6 4 6Z', 'M-6 8C-17 9-25 2-27-8C-17-8-9-2-6 8Z', 'M6 8C17 9 25 2 27-8C17-8 9-2 6 8Z', 'M-9 11C-4 9 4 9 9 11C4 15-4 15-9 11Z'];
/** The lotus from the logo. `line` draws only its outline. */
export function Lotus({ className = 'w-12', line }: { className?: string; line?: boolean }) {
  return <svg viewBox="-30 -26 60 42" className={className} {...(line ? { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6 } : { fill: 'currentColor' })} aria-hidden="true">{petals.map((d) => <path key={d} d={d} />)}</svg>;
}
/** A centred section heading: lotus above, a gold thread on each side. */
export function Title({ children, text, id, as: Tag = 'h2', className = '' }: { children: ReactNode; text?: string; id?: string; as?: 'h1' | 'h2'; className?: string }) {
  const thread = 'h-px flex-1 max-w-32 from-transparent to-gold';
  return (
    <header className={`text-center ${className}`}>
      <Lotus line className="mx-auto w-9 text-gold" />
      <div className="mt-1 flex items-center justify-center gap-5"><span aria-hidden="true" className={`${thread} bg-linear-to-r`} /><Tag id={id} className="text-h2">{children}</Tag><span aria-hidden="true" className={`${thread} bg-linear-to-l`} /></div>
      {text && <p className="mt-2 text-[15px] opacity-80">{text}</p>}
    </header>
  );
}
/** A lotus on its stem with leaves, drawn in one thin line. */
export function LotusStem({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 200" className={className} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g transform="translate(92 52) scale(1.55)" strokeWidth="0.85">{petals.map((d) => <path key={d} d={d} />)}<path d="M-14 9C-24 15-34 9-38 2C-29 0-20 3-14 9ZM14 9C24 15 34 9 38 2C29 0 20 3 14 9Z" /></g>
      <path d="M92 76C95 112 84 150 70 200M88 122C104 104 128 100 146 108C138 128 112 136 88 122ZM88 122C108 116 126 110 146 108M80 156C58 132 32 130 12 142C24 164 54 170 80 156ZM80 156C56 150 34 144 12 142M78 168C98 156 122 162 134 176C116 188 92 184 78 168ZM78 168C98 170 116 172 134 176" />
      <path d="M66 112C54 100 52 82 58 68C70 80 74 98 66 112ZM66 112C66 128 74 142 81 152M62 102C62 90 60 80 58 68" />
    </svg>
  );
}
/** A spray of leaves for the corners of quiet sections. */
export function Leaves({ className = '' }: { className?: string }) {
  const at = [[34, 24], [30, 58], [32, 92], [40, 126], [54, 158]] as const;
  return (
    <svg viewBox="0 0 120 200" className={className} fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" aria-hidden="true">
      <path d="M36 4C24 60 28 130 74 198" />
      {at.map(([x, y], i) => <g key={y} transform={`translate(${x} ${y}) rotate(${i * -7})`}><path d="M0 8C10-12 30-18 48-14C44 4 24 16 0 8ZM0 8C16 2 32-6 48-14" /><path d="M-3 14C-10-4-24-12-34-12C-34 4-20 16-3 14ZM-3 14C-12 4-22-4-34-12" /></g>)}
    </svg>
  );
}
export function LotusLoader({ label = 'Loading' }: { label?: string }) {
  return <div role="status" className="grid min-h-[50vh] place-items-center text-gold"><Lotus className="w-14" /><span className="sr-only">{label}</span></div>;
}
