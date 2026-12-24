import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Lotus } from '@/components/ornament';
import { isNative, tap } from '@/native';

const NEEDED = 80;
/** Only in the phone app. Mobile browsers already have their own pull to refresh. */
export function PullToRefresh() {
  const qc = useQueryClient();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const amount = useRef(0);
  useEffect(() => {
    if (!isNative) return;
    const set = (n: number) => { amount.current = n; setPull(n); };
    const down = (e: TouchEvent) => { const t = e.touches[0]; start.current = window.scrollY <= 0 && e.touches.length === 1 && t && !document.querySelector('dialog[open]') ? { x: t.clientX, y: t.clientY } : null; };
    const move = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!start.current || !t) return;
      const dy = t.clientY - start.current.y;
      if (Math.abs(t.clientX - start.current.x) > Math.abs(dy) || window.scrollY > 0) { start.current = null; return set(0); }
      set(Math.max(0, Math.min(120, dy * 0.45)));
    };
    const up = () => {
      if (amount.current >= NEEDED) { void tap(); setBusy(true); void qc.refetchQueries({ type: 'active' }).finally(() => setBusy(false)); }
      start.current = null; set(0);
    };
    window.addEventListener('touchstart', down, { passive: true }); window.addEventListener('touchmove', move, { passive: true }); window.addEventListener('touchend', up); window.addEventListener('touchcancel', up);
    return () => { window.removeEventListener('touchstart', down); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', up); window.removeEventListener('touchcancel', up); };
  }, [qc]);
  if (!pull && !busy) return null;
  return <div role="status" className="pointer-events-none fixed top-[calc(var(--safe-t)+4.5rem)] left-1/2 z-50 text-gold" style={{ transform: `translate(-50%, ${busy ? 24 : pull / 2}px) scale(${busy ? 1 : Math.min(1, pull / NEEDED)})` }}><Lotus className={`w-10 ${busy ? 'animate-pulse' : ''}`} /><span className="sr-only">{busy ? 'Refreshing' : ''}</span></div>;
}
