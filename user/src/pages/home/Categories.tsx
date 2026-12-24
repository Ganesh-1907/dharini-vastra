import { motion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { useRef } from 'react';
import { Link } from 'react-router';
import type { Schemas } from '@/api/client';
import { Skeleton } from '@/components/ui';
import { useMedia, useMotionOk } from './hooks';
import { Cloth } from './parts';

function Arch({ group, y, low }: { group: Schemas['Group']; y: MotionValue<number>; low: boolean }) {
  return (
    <motion.div style={{ y }} className={low ? 'mt-10 md:mt-32' : ''}>
      <Link to={`/shop?category=${group.slug}`} className="group block">
        <div className="arch aspect-[3/4.6] bg-sunken md:aspect-[4/5]">
          <Cloth image={group.image} name={group.slug} sizes="50vw" className="transition-transform duration-[1200ms] ease-out group-hover:scale-[1.04]" />
        </div>
        <h3 className="mt-4 text-h2 underline decoration-transparent decoration-1 underline-offset-8 transition-colors group-hover:decoration-gold">{group.name}</h3>
        <p className="mt-2 max-w-sm text-[15px] text-muted md:text-base">{group.description}</p>
      </Link>
    </motion.div>
  );
}
/** Two tall arches that pass each other slowly as the page moves. */
export function Categories({ groups }: { groups: Schemas['Group'][] | undefined }) {
  const ref = useRef<HTMLElement>(null);
  const move = useMotionOk();
  const wide = useMedia('(min-width: 768px)');
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const by = move ? (wide ? 56 : 16) : 0;
  const up = useTransform(scrollYProgress, [0, 1], [by, -by]);
  const down = useTransform(scrollYProgress, [0, 1], [-by, by]);
  return (
    <section ref={ref} aria-labelledby="home-categories" className={`container-page py-16 md:py-28 ${groups && !groups.length ? 'hidden' : ''}`}>
      <h2 id="home-categories" className="sr-only">Sarees and half sarees</h2>
      <div className="grid grid-cols-2 gap-x-4 gap-y-12 md:gap-x-16">
        {groups ? groups.map((g, i) => <Arch key={g.id} group={g} y={i % 2 ? down : up} low={i % 2 === 1} />)
          : [0, 1].map((i) => <div key={i} className={i ? 'mt-10 md:mt-32' : ''}><Skeleton className="arch aspect-[3/4.6] md:aspect-[4/5]" /><Skeleton className="mt-4 h-9 w-2/3" /><Skeleton className="mt-3 h-12" /></div>)}
      </div>
    </section>
  );
}
