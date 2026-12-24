import { motion, useScroll, useTransform } from 'framer-motion';
import { useEffect, useRef, useState, type FocusEvent } from 'react';
import { Link } from 'react-router';
import type { Schemas } from '@/api/client';
import { useMedia, useMotionOk } from './hooks';
import { Cloth } from './parts';

const Tile = ({ g }: { g: Schemas['Group'] }) => (
  <Link to={`/shop?fabric=${g.slug}`} className="group block">
    <div className="aspect-[3/4] overflow-hidden lg:h-[52vh] lg:max-h-[560px] lg:w-auto"><Cloth image={g.image} name={g.slug} sizes="(min-width: 1024px) 40vh, 72vw" className="transition-transform duration-[1200ms] ease-out group-hover:scale-105" /></div>
    <h3 className="mt-4 underline decoration-transparent decoration-1 underline-offset-4 transition-colors group-hover:decoration-current">{g.name}</h3>
    <p className="mt-1.5 text-[15px] leading-relaxed lg:max-w-[calc(52vh*0.75)]">{g.description}</p>
  </Link>
);
const Intro = () => <><h2>Shop by fabric and weave</h2><p className="mt-4 max-w-sm">Each cloth falls, shines and wears in its own way. Start with the one you like to touch.</p></>;

/** On desktop, scrolling down moves the cloth sideways. On touch it is a plain swipe. */
function Sideways({ groups }: { groups: Schemas['Group'][] }) {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [distance, setDistance] = useState(0);
  useEffect(() => {
    const el = track.current!;
    const watch = new ResizeObserver(() => setDistance(Math.max(0, el.scrollWidth - document.documentElement.clientWidth)));
    watch.observe(el);
    watch.observe(document.documentElement);
    return () => watch.disconnect();
  }, []);
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] });
  const x = useTransform(scrollYProgress, (p) => -p * distance);
  // Tabbing to a tile that is off to the side scrolls the page until it shows.
  const reveal = (e: FocusEvent<HTMLElement>) => {
    const li = e.target.closest('li');
    if (!li || !e.target.matches(':focus-visible')) return;
    const top = section.current!.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + Math.min(distance, Math.max(0, li.offsetLeft - 80)) });
  };
  return (
    <section ref={section} aria-label="Shop by fabric and weave" className="relative bg-primary text-on-primary" style={{ height: `calc(100vh + ${distance}px)` }}>
      <div className="sticky top-0 flex h-screen items-center overflow-clip pt-16">
        <motion.ul ref={track} style={{ x }} onFocus={reveal} className="flex w-max items-start gap-10 px-[clamp(48px,6vw,120px)]">
          <li className="w-[24rem] shrink-0 self-center pr-8"><Intro /></li>
          {groups.map((g) => <li key={g.id} className="shrink-0"><Tile g={g} /></li>)}
        </motion.ul>
      </div>
    </section>
  );
}
export function Weaves({ groups }: { groups: Schemas['Group'][] | undefined }) {
  const pinned = useMedia('(min-width: 1024px) and (min-height: 640px) and (hover: hover)');
  const move = useMotionOk();
  if (!groups?.length) return null;
  if (pinned && move && groups.length > 3) return <Sideways groups={groups} />;
  return (
    <section aria-label="Shop by fabric and weave" className="bg-primary py-16 text-on-primary md:py-24">
      <div className="container-page mb-8"><Intro /></div>
      <ul className="no-scrollbar flex snap-x snap-mandatory gap-5 overflow-x-auto overscroll-x-contain scroll-px-5 px-[clamp(20px,4vw,48px)] py-1">
        {groups.map((g) => <li key={g.id} className="w-[72vw] max-w-[320px] shrink-0 snap-start lg:w-auto lg:max-w-none"><Tile g={g} /></li>)}
      </ul>
    </section>
  );
}
