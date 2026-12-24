/** The lotus from the logo, for loading, empty states and order confirmation only. */
export function Lotus({ className = 'w-12' }: { className?: string }) {
  return (
    <svg viewBox="-30 -26 60 42" className={className} fill="currentColor" aria-hidden="true">
      <path d="M0-24C7-13 7-3 0 6C-7-3-7-13 0-24Z" /><path d="M-4 6C-14 1-18-8-16-18C-7-15-3-6-4 6Z" /><path d="M4 6C14 1 18-8 16-18C7-15 3-6 4 6Z" />
      <path d="M-6 8C-17 9-25 2-27-8C-17-8-9-2-6 8Z" /><path d="M6 8C17 9 25 2 27-8C17-8 9-2 6 8Z" /><path d="M-9 11C-4 9 4 9 9 11C4 15-4 15-9 11Z" />
    </svg>
  );
}
/** Woven border: two gold threads with small temple peaks. */
export function ZariLine({ className = '' }: { className?: string }) {
  return (
    <div className={`text-gold ${className}`} aria-hidden="true">
      <svg className="block h-[9px] w-full" preserveAspectRatio="none">
        <defs><pattern id="zari-peaks" width="14" height="9" patternUnits="userSpaceOnUse"><path d="M0 9L7 1L14 9Z" fill="currentColor" /></pattern></defs>
        <rect width="100%" height="9" fill="url(#zari-peaks)" />
      </svg>
      <div className="h-[3px] bg-current" /><div className="mt-[3px] h-px bg-current" />
    </div>
  );
}
export function LotusLoader({ label = 'Loading' }: { label?: string }) {
  return <div role="status" className="grid min-h-[50vh] place-items-center text-gold"><Lotus className="w-14 animate-pulse" /><span className="sr-only">{label}</span></div>;
}
