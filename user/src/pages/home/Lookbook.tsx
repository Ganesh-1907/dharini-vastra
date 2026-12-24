import { motion } from 'framer-motion';
import type { Schemas } from '@/api/client';
import { useMotionOk } from './hooks';
import { Cloth, Heading, SmartLink } from './parts';

/** Uneven on purpose, like prints pinned to a studio wall. The second picture takes the arch. */
const places = [
  { box: 'md:col-span-7', frame: 'aspect-[4/5]', sizes: '(min-width: 768px) 58vw, 100vw' },
  { box: 'ml-auto w-3/4 md:col-span-4 md:col-start-9 md:mt-40 md:w-full', frame: 'arch aspect-[4/5.4]', sizes: '(min-width: 768px) 33vw, 75vw' },
  { box: 'w-5/6 md:col-span-4 md:col-start-2 md:w-full', frame: 'aspect-[4/5]', sizes: '(min-width: 768px) 33vw, 84vw' },
  { box: 'md:col-span-6 md:col-start-7 md:mt-24', frame: 'aspect-square md:aspect-[5/5.4]', sizes: '(min-width: 768px) 50vw, 100vw' },
] as const;

export function Lookbook({ blocks }: { blocks: Schemas['ContentBlock'][] | undefined }) {
  const move = useMotionOk();
  if (!blocks?.length) return null;
  return (
    <section aria-label="Lookbook" className="container-page overflow-x-clip py-16 md:py-28">
      <Heading title="Lookbook" text="Notes on drape, craft and styling." />
      <div className="grid gap-14 md:grid-cols-12 md:gap-x-6 md:gap-y-24">
        {blocks.map((b, i) => {
          const p = places[i % places.length]!;
          return (
            <figure key={b.id} className={p.box}>
              <motion.div initial={move ? 'covered' : false} whileInView="open" viewport={{ once: true, amount: 0.25 }} className={`relative overflow-hidden bg-sunken ${p.frame}`}>
                <Cloth image={b.image} alt={b.imageAlt} name={b.title} focusX={b.focusX} sizes={p.sizes} />
                {/* A fold of cloth is drawn off the picture. */}
                <motion.div aria-hidden="true" variants={{ covered: { scaleX: 1 }, open: { scaleX: 0 } }} transition={{ duration: 1 }} className={`absolute inset-0 bg-primary ${i % 2 ? 'origin-right' : 'origin-left'}`} />
              </motion.div>
              <figcaption className="mt-5 max-w-md"><h3>{b.title}</h3>{b.subtitle && <p className="mt-1.5 text-muted">{b.subtitle}</p>}
                {b.linkLabel && b.linkHref && <SmartLink to={b.linkHref} className="link mt-1 inline-flex min-h-11 items-center">{b.linkLabel}</SmartLink>}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
