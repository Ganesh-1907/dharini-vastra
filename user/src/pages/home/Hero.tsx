import { AnimatePresence, motion, useInView, useScroll, useTransform } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import type { Schemas } from '@/api/client';
import { Icon, LinkButton, Picture } from '@/components/ui';
import { ZariLine } from '@/components/ornament';
import { useMotionOk } from './hooks';
import { SmartLink } from './parts';
import { Weave } from './Weave';

type Slide = Pick<Schemas['ContentBlock'], 'title' | 'subtitle' | 'image' | 'imageAlt' | 'focusX' | 'linkLabel' | 'linkHref'>;
/** Shown at once, before the store answers. Used only when the server has not already written the first slide into the page. */
const standard: Slide = {
  title: 'Silk that carries a story', subtitle: 'Sarees and half sarees for weddings, festivals and the days in between.', image: '/images/hero-temple-{w}.webp',
  imageAlt: 'Woman in a red saree with a gold border standing beside a carved stone temple', focusX: 53, linkLabel: '', linkHref: '',
};
const opening: Slide = (() => {
  try { return JSON.parse(document.getElementById('first-slide')?.textContent ?? '') as Slide; } catch { return standard; }
})();
const SEEN = 'dv-unfurled';
const firstVisit = () => { try { return !sessionStorage.getItem(SEEN); } catch { return false; } };
const pleats = { backgroundImage: 'repeating-linear-gradient(90deg, transparent 0 5%, var(--c-scrim) 9%, transparent 12%)' };

/** Two lengths of cloth slide away together, border last, the way a pallu opens. */
function Unfurl({ onDone }: { onDone: () => void }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <motion.div className="absolute inset-y-0 -left-[15%] w-[135%] origin-right -skew-x-6 bg-soft-gold" initial={{ x: 0 }} animate={{ x: '-112%' }} transition={{ duration: 1.1, delay: 0.32, ease: [0.6, 0, 0.2, 1] }} onAnimationComplete={onDone} />
      <motion.div className="absolute inset-y-0 -left-[15%] w-[135%] -skew-x-6 bg-primary" initial={{ x: 0 }} animate={{ x: '-112%' }} transition={{ duration: 1.1, delay: 0.15, ease: [0.6, 0, 0.2, 1] }}>
        <motion.div className="absolute inset-0 origin-left" style={pleats} initial={{ scaleX: 0.6 }} animate={{ scaleX: 1.3 }} transition={{ duration: 1.1, delay: 0.15 }} />
        <div className="absolute inset-y-0 right-0 w-16 bg-gold" /><div className="absolute inset-y-0 right-20 w-1.5 bg-gold" /><div className="absolute inset-y-0 right-24 w-px bg-gold" />
      </motion.div>
    </div>
  );
}

export function Hero({ slides: fromStore }: { slides: Slide[] | undefined }) {
  const slides = fromStore?.length ? fromStore : [opening];
  const ref = useRef<HTMLElement>(null);
  const motionOk = useMotionOk();
  const [unfurling, setUnfurling] = useState(() => motionOk && firstVisit());
  const [entrance] = useState(unfurling);
  const [picked, setPicked] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [restReady, setRestReady] = useState(false);
  const inView = useInView(ref);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const drift = useTransform(scrollYProgress, [0, 1], ['0%', motionOk ? '14%' : '0%']);

  const many = slides.length > 1;
  const at = picked % slides.length;
  const slide = slides[at]!;
  const go = (n: number) => { setRestReady(true); setPicked((n + slides.length) % slides.length); };
  const playing = many && motionOk && !paused && !held && inView && !unfurling;

  useEffect(() => { try { sessionStorage.setItem(SEEN, '1'); } catch { /* storage is off */ } }, []);
  // The other pictures wait until the first one has had the network to itself.
  useEffect(() => { const t = setTimeout(() => setRestReady(true), 3500); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setPicked((n) => (n + 1) % slides.length), 7000);
    return () => clearTimeout(t);
  }, [playing, at, slides.length]);

  const settle = (delay: number) => ({ initial: entrance ? { opacity: 0, y: 22 } : false as const, animate: { opacity: 1, y: 0 }, transition: { duration: 0.8, delay: entrance ? delay : 0 } });
  return (
    <section
      ref={ref} aria-roledescription="carousel" aria-label="Featured sarees and half sarees"
      className="relative isolate h-[calc(100svh-var(--tabbar))] min-h-[520px] touch-pan-y overflow-hidden bg-primary text-on-primary lg:h-svh lg:min-h-[600px]"
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) setHeld(true); }} onBlur={() => setHeld(false)}
      onTouchStart={(e) => { const t = e.touches[0]!; touch.current = { x: t.clientX, y: t.clientY }; }}
      onTouchEnd={(e) => {
        const from = touch.current, t = e.changedTouches[0]!;
        touch.current = null;
        if (!from || !many) return;
        const dx = t.clientX - from.x;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(t.clientY - from.y) * 1.5) go(at + (dx < 0 ? 1 : -1));
      }}
    >
      <motion.div className="absolute inset-0 -z-10" style={{ y: drift }}>
        {slides.map((s, i) => (i === at || restReady) && (
          <div key={s.image ?? i} aria-hidden={i !== at} className={`absolute inset-0 transition-opacity duration-1000 ${i === at ? 'opacity-100' : 'opacity-0'}`}>
            <div className={`size-full transition-transform duration-[9000ms] ease-out ${i === at && motionOk ? 'scale-[1.07]' : ''}`}>
              {s.image ? <Picture url={s.image} alt={i === at ? s.imageAlt : ''} sizes="(orientation: portrait) 55vh, 100vw" eager={i === 0} focusX={s.focusX} className="size-full" /> : <Weave name={s.title} className="size-full" />}
            </div>
          </div>
        ))}
      </motion.div>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-40 bg-linear-to-b from-scrim to-transparent" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-[85%] bg-linear-to-t from-scrim to-transparent" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-[65%] bg-linear-to-t from-scrim via-scrim to-transparent" />

      <div className="container-page flex h-full flex-col justify-end pt-24 pb-6 md:pb-10">
        <motion.div {...settle(1.15)} className="max-w-3xl">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={slide.title} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
              <h1 className="text-hero leading-[0.98]">{slide.title}</h1>
              {slide.subtitle && <p className="mt-4 max-w-lg text-[17px] md:text-lg">{slide.subtitle}</p>}
              {slide.linkLabel && slide.linkHref && <SmartLink to={slide.linkHref} className="mt-2 inline-flex min-h-11 items-center underline underline-offset-4">{slide.linkLabel}</SmartLink>}
            </motion.div>
          </AnimatePresence>
        </motion.div>
        <motion.div {...settle(1.35)} className="mt-6 flex flex-wrap gap-3">
          <LinkButton to="/shop?category=sarees">Shop sarees</LinkButton>
          <LinkButton to="/shop?category=half-sarees" look="light">Shop half sarees</LinkButton>
        </motion.div>
        <motion.div aria-hidden="true" className="mt-7 origin-left md:mt-9" initial={entrance ? { scaleX: 0 } : false} animate={{ scaleX: 1 }} transition={{ duration: 1.1, delay: entrance ? 0.75 : 0 }}><ZariLine /></motion.div>
        <div className="mt-1 flex h-12 items-center justify-between">
          {many && <>
            <div className="flex">
              {slides.map((s, i) => (
                <button key={s.image ?? i} type="button" onClick={() => go(i)} aria-label={`Show slide ${i + 1} of ${slides.length}: ${s.title}`} aria-current={i === at} className="grid h-12 w-12 place-items-center">
                  <span className={`h-[3px] w-9 origin-left bg-on-primary transition-[opacity,transform] duration-300 ${i === at ? '' : 'scale-x-60 opacity-60'}`} />
                </button>
              ))}
            </div>
            <div className="flex">
              {motionOk && (
                <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Play slides' : 'Pause slides'} className="grid size-12 place-items-center">
                  {paused ? <Icon name="play" /> : <svg viewBox="0 0 24 24" className="size-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12" /></svg>}
                </button>
              )}
              <button type="button" onClick={() => go(at - 1)} aria-label="Previous slide" className="grid size-12 place-items-center"><Icon name="left" /></button>
              <button type="button" onClick={() => go(at + 1)} aria-label="Next slide" className="grid size-12 place-items-center"><Icon name="right" /></button>
            </div>
          </>}
        </div>
      </div>
      {unfurling && <Unfurl onDone={() => setUnfurling(false)} />}
    </section>
  );
}
