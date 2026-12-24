import { motion, useScroll, useTransform } from 'framer-motion';
import { useRef } from 'react';
import type { Schemas } from '@/api/client';
import { useMotionOk } from './hooks';
import { Cloth, SmartLink } from './parts';

/** Full width photograph that slowly comes closer while it passes. */
export function Banner({ block: b }: { block: Schemas['ContentBlock'] }) {
  const ref = useRef<HTMLElement>(null);
  const move = useMotionOk();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const scale = useTransform(scrollYProgress, [0, 1], [1, move ? 1.12 : 1]);
  return (
    <section ref={ref} aria-label={b.title} className="relative isolate flex min-h-[520px] items-end overflow-hidden bg-primary text-on-primary md:min-h-[78vh] md:items-center">
      <motion.div style={{ scale }} className="absolute inset-0 -z-10"><Cloth image={b.image} alt={b.imageAlt} name={b.title} focusX={b.focusX} sizes="(orientation: portrait) 180vw, 100vw" /></motion.div>
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-scrim via-scrim to-transparent md:bg-linear-to-r" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-linear-to-t from-scrim to-transparent md:h-full md:w-2/3 md:bg-linear-to-r" />
      <div className="container-page py-12"><div className="max-w-md">
        <h2>{b.title}</h2>{b.subtitle && <p className="mt-4 text-lg">{b.subtitle}</p>}
        {b.linkLabel && b.linkHref && <SmartLink to={b.linkHref} className="mt-7 inline-flex min-h-12 items-center rounded-sm border border-on-primary/80 px-7 text-[15px] font-semibold transition-colors hover:bg-on-primary hover:text-primary">{b.linkLabel}</SmartLink>}
      </div></div>
    </section>
  );
}
