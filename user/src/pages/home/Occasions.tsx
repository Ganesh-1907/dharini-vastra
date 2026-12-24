import { motion, useAnimationFrame, useInView, useMotionValue, wrap } from 'framer-motion';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Schemas } from '@/api/client';
import { Icon } from '@/components/ui';
import { useMotionOk } from './hooks';
import { Cloth, Heading } from './parts';

const Tile = ({ g, copy }: { g: Schemas['Group']; copy?: boolean }) => (
  <Link to={`/shop?occasion=${g.slug}`} tabIndex={copy ? -1 : undefined} draggable={false} className="relative block aspect-[3/4] overflow-hidden bg-primary text-on-primary">
    <div className="pointer-events-none absolute inset-0"><Cloth image={g.image} name={g.slug} sizes="(min-width: 768px) 380px, 70vw" /></div>
    <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-scrim via-scrim to-transparent px-5 pt-24 pb-5"><h3 className="text-h2">{g.name}</h3><p className="mt-1 text-[15px]">{g.description}</p></div>
  </Link>
);
const width = 'w-[70vw] max-w-[380px] shrink-0 pr-4 md:pr-6';

/** Drifts by itself, stops under a finger, cursor or keyboard focus, and can be dragged. */
function Drift({ groups, paused }: { groups: Schemas['Group'][]; paused: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const one = useRef<HTMLUListElement>(null);
  const [held, setHeld] = useState(false);
  const dragged = useRef(false);
  const inView = useInView(box);
  const x = useMotionValue(0);
  const shift = (by: number) => { const w = one.current?.offsetWidth; if (w) x.set(wrap(-w, 0, x.get() + by)); };
  useAnimationFrame((_, delta) => { if (inView && !held && !paused) shift(-Math.min(delta, 50) * 0.032); });
  const copies = Math.max(2, Math.ceil(8 / groups.length));
  return (
    <div ref={box} className="overflow-clip" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onTouchCancel={() => setHeld(false)}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) { setHeld(true); x.set(20 - (e.target.closest('li')?.offsetLeft ?? 0)); } }} onBlur={() => setHeld(false)}
      onClickCapture={(e) => { if (dragged.current) e.preventDefault(); }}>
      <motion.div style={{ x }} className="flex w-max touch-pan-y select-none" onPointerDownCapture={() => { dragged.current = false; }} onPan={(_, i) => { if (Math.abs(i.offset.x) > 6) dragged.current = true; shift(i.delta.x); }}>
        {Array.from({ length: copies }, (_, c) => (
          <ul key={c} ref={c ? undefined : one} aria-hidden={c > 0} className="relative flex shrink-0">{groups.map((g) => <li key={g.id} className={width}><Tile g={g} copy={c > 0} /></li>)}</ul>
        ))}
      </motion.div>
    </div>
  );
}
export function Occasions({ groups }: { groups: Schemas['Group'][] | undefined }) {
  const move = useMotionOk();
  const [paused, setPaused] = useState(false);
  if (!groups?.length) return null;
  const drift = move && groups.length > 1;
  return (
    <section aria-label="Shop by occasion" className="py-16 md:py-28">
      <div className="container-page">
        <Heading title="Where are you wearing it?" text="Tell us the occasion and we will show you what suits it.">
          {drift && <button type="button" onClick={() => setPaused(!paused)} className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-accent">
            {paused ? <Icon name="play" className="size-5" /> : <svg viewBox="0 0 24 24" className="size-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12" /></svg>}{paused ? 'Start moving' : 'Stop moving'}
          </button>}
        </Heading>
      </div>
      {drift ? <Drift groups={groups} paused={paused} /> : <ul className="no-scrollbar flex overflow-x-auto px-[clamp(20px,4vw,48px)] py-1">{groups.map((g) => <li key={g.id} className={width}><Tile g={g} /></li>)}</ul>}
    </section>
  );
}
