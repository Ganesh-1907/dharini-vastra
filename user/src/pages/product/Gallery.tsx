import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Icon, Picture } from '@/components/ui';
import { media } from '@/lib/config';

interface Shot { url: string; alt: string }

/** Tap to zoom, pinch to any size, drag to look around. Swipes pass through to the strip while not zoomed. */
function ZoomPicture({ shot }: { shot: Shot }) {
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const points = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const limit = (el: Element, s: number, x: number, y: number) => {
    const w = (el.clientWidth * (s - 1)) / 2, h = (el.clientHeight * (s - 1)) / 2;
    return s <= 1.02 ? { s: 1, x: 0, y: 0 } : { s, x: Math.max(-w, Math.min(w, x)), y: Math.max(-h, Math.min(h, y)) };
  };
  const gap = () => { const [a, b] = [...points.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const down = (e: PointerEvent) => { if (points.current.size === 0) moved.current = false; points.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (view.s > 1 || points.current.size > 1) e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    const old = points.current.get(e.pointerId);
    if (!old) return;
    const before = gap(), el = e.currentTarget, dx = e.clientX - old.x, dy = e.clientY - old.y;
    if (Math.hypot(dx, dy) > 3) moved.current = true;
    if (!moved.current) return;
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.current.size === 2 && before) { moved.current = true; const k = gap() / before; setView((v) => limit(el, Math.min(4, Math.max(1, v.s * k)), v.x, v.y)); }
    else if (view.s > 1) setView((v) => limit(el, v.s, v.x + dx, v.y + dy));
  };
  const up = (e: PointerEvent) => { points.current.delete(e.pointerId); };
  const toggle = () => { if (!moved.current) setView((v) => (v.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: 0, y: 0 })); };
  return (
    <button type="button" aria-label={view.s > 1 ? 'Zoom out' : `Zoom in: ${shot.alt}`} onClick={toggle} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      className="flex size-full items-center justify-center overflow-hidden" style={{ touchAction: view.s > 1 ? 'none' : 'pan-x' }}>
      <img src={media(shot.url, 1800)} alt={shot.alt} draggable={false} className="max-h-full max-w-full object-contain select-none" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }} />
    </button>
  );
}
function Viewer({ shots, start, onClose }: { shots: Shot[]; start: number; onClose: (at: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(start);
  useEffect(() => {
    const d = ref.current;
    if (!d || d.open) return;
    d.showModal();
    strip.current?.scrollTo({ left: start * strip.current.clientWidth, behavior: 'instant' });
  }, [start]);
  const step = (n: number) => strip.current?.scrollBy({ left: n * strip.current.clientWidth, behavior: 'smooth' });
  const round = 'absolute grid size-12 place-items-center rounded-full bg-surface/90 text-ink disabled:opacity-30';
  return (
    <dialog ref={ref} aria-label="Large pictures" onClose={() => onClose(at)} onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }} className="fixed inset-0 h-dvh w-screen bg-bg">
      <div ref={strip} className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto" onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {shots.map((s) => <div key={s.url} className="size-full shrink-0 snap-center snap-always"><ZoomPicture shot={s} /></div>)}
      </div>
      <button type="button" aria-label="Close large pictures" onClick={() => ref.current?.close()} className={`${round} top-[calc(1rem+var(--safe-t))] right-4`}><Icon name="close" /></button>
      {shots.length > 1 && <>
        <button type="button" aria-label="Previous picture" disabled={at === 0} onClick={() => step(-1)} className={`${round} top-1/2 left-4 hidden -translate-y-1/2 md:grid`}><Icon name="left" /></button>
        <button type="button" aria-label="Next picture" disabled={at === shots.length - 1} onClick={() => step(1)} className={`${round} top-1/2 right-4 hidden -translate-y-1/2 md:grid`}><Icon name="right" /></button>
        <p aria-live="polite" className="absolute bottom-[calc(1rem+var(--safe-b))] left-1/2 -translate-x-1/2 bg-surface/90 px-3 py-1 text-sm tabular-nums">{at + 1} of {shots.length}</p>
      </>}
    </dialog>
  );
}
/** Swipe strip on phones, thumbnails beside it on wide screens. Give it a new key to restart it for another colour. */
export function Gallery({ shots, video, name, faded, onFrame }: { shots: Shot[]; video: string | null; name: string; faded?: boolean; onFrame: (el: HTMLElement | null) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [large, setLarge] = useState(false);
  const count = shots.length + (video ? 1 : 0);
  const show = (i: number, behavior: ScrollBehavior = 'smooth') => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior });
  if (!count) return <div ref={onFrame} className="grid aspect-[3/4] place-items-center bg-sunken text-muted">No picture yet</div>;
  return (
    <div className="lg:grid lg:grid-cols-[76px_1fr] lg:gap-4">
      <div ref={onFrame} className="relative -mx-[clamp(20px,4vw,48px)] bg-sunken lg:order-2 lg:mx-0">
        <div ref={strip} role="group" aria-label={`Pictures of ${name}`} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto" onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          {shots.map((s, i) => (
            <button key={s.url} type="button" aria-label={`Open picture ${i + 1} large`} onClick={() => setLarge(true)} tabIndex={i === at ? 0 : -1}
              onMouseMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--zx', `${((e.clientX - b.left) / b.width) * 100}%`); e.currentTarget.style.setProperty('--zy', `${((e.clientY - b.top) / b.height) * 100}%`); }}
              className="group/zoom block aspect-[3/4] w-full shrink-0 snap-center snap-always overflow-hidden focus-visible:-outline-offset-4 lg:cursor-zoom-in">
              <Picture url={s.url} alt={s.alt} eager={i === 0} sizes="(min-width: 1024px) 50vw, 100vw" className={`size-full origin-[var(--zx,50%)_var(--zy,50%)] transition-transform duration-300 [@media(hover:hover)]:group-hover/zoom:scale-[2] ${faded ? 'opacity-70' : ''}`} />
            </button>
          ))}
          {video && <div className="aspect-[3/4] w-full shrink-0 snap-center snap-always"><video src={media(video)} controls playsInline preload="metadata" aria-label={`Video of ${name}`} className="size-full object-contain" /></div>}
        </div>
        {count > 1 && <p aria-live="polite" className="absolute right-3 bottom-3 bg-surface/90 px-2.5 py-0.5 text-sm tabular-nums lg:hidden"><span className="sr-only">Picture </span>{at + 1} of {count}</p>}
      </div>
      {count > 1 && (
        <ul className="no-scrollbar mt-3 flex gap-2 overflow-x-auto lg:order-1 lg:mt-0 lg:flex-col">
          {shots.map((s, i) => <li key={s.url} className="shrink-0"><button type="button" aria-label={`Show picture ${i + 1}`} aria-current={i === at} onClick={() => show(i)} className={`block w-14 border-b-2 pb-1 lg:w-full ${i === at ? 'border-accent' : 'border-transparent opacity-70 hover:opacity-100'}`}><Picture url={s.url} alt="" sizes="76px" className="aspect-[3/4] w-full" /></button></li>)}
          {video && <li className="shrink-0"><button type="button" aria-label="Show the video" aria-current={at === shots.length} onClick={() => show(shots.length)} className={`grid aspect-[3/4] w-14 place-items-center border-b-2 bg-sunken lg:w-full ${at === shots.length ? 'border-accent' : 'border-transparent'}`}><Icon name="play" /></button></li>}
        </ul>
      )}
      {large && <Viewer shots={shots} start={Math.min(at, shots.length - 1)} onClose={(i) => { setLarge(false); show(i, 'instant'); }} />}
    </div>
  );
}
