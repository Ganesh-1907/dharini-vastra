import { IconButton } from '@/ui/button';

/** Up and down buttons for one entry of an ordered list. Presses are ignored while a move is being saved. */
export function MoveButtons({ name, index, count, busy, onMove }: { name: string; index: number; count: number; busy: boolean; onMove: (from: number, to: number) => void }) {
  const go = (to: number) => { if (!busy) onMove(index, to); };
  return (
    <div className="flex" aria-busy={busy || undefined}>
      <IconButton label={`Move ${name} up`} icon="up" disabled={index === 0} onClick={() => go(index - 1)} />
      <IconButton label={`Move ${name} down`} icon="down" disabled={index === count - 1} onClick={() => go(index + 1)} />
    </div>
  );
}
