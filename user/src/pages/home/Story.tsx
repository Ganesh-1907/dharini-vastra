import { motion } from 'framer-motion';
import { useState } from 'react';
import type { Schemas } from '@/api/client';
import { ZariLine } from '@/components/ornament';
import { useMedia } from './hooks';
import { Cloth } from './parts';

/** The picture stays in place while the text moves past and changes it. */
export function Story({ blocks }: { blocks: Schemas['ContentBlock'][] | undefined }) {
  const wide = useMedia('(min-width: 1024px)');
  const [active, setActive] = useState(0);
  if (!blocks?.length) return null;
  const on = Math.min(active, blocks.length - 1);
  return (
    <section aria-label="The story of the weave" className="bg-sunken">
      <ZariLine />
      <div className="container-page pt-16 md:pt-24"><h2 className="max-w-3xl text-h1">The story of the weave</h2></div>
      {wide ? (
        <div className="container-page grid grid-cols-12 gap-x-6 pb-16">
          <div className="col-span-7"><div className="sticky top-0 flex h-screen items-center pt-16">
            <div className="relative aspect-[4/3] w-full overflow-hidden">
              {blocks.map((b, i) => (
                <motion.div key={b.id} aria-hidden={i !== on} className="absolute inset-0" initial={false} animate={{ opacity: i <= on ? 1 : 0, scale: i === on ? 1 : 1.06 }} transition={{ duration: 0.8 }}>
                  <Cloth image={b.image} alt={i === on ? b.imageAlt : ''} name={b.title} focusX={b.focusX} sizes="58vw" />
                </motion.div>
              ))}
            </div>
          </div></div>
          <ol className="col-span-4 col-start-9">
            {blocks.map((b, i) => (
              <motion.li key={b.id} onViewportEnter={() => setActive(i)} viewport={{ margin: '-49% 0px -49% 0px' }} className={`flex min-h-[80vh] flex-col justify-center transition-opacity duration-500 ${i === 0 ? '-mt-[10vh]' : ''}`}>
                <h3 className="text-h2">{b.title}</h3><p className="mt-4 text-lg">{b.subtitle}</p>
              </motion.li>
            ))}
          </ol>
        </div>
      ) : (
        <ol className="container-page grid gap-14 pt-8 pb-16 md:pb-24">
          {blocks.map((b) => <li key={b.id}><div className="aspect-[4/3] overflow-hidden"><Cloth image={b.image} alt={b.imageAlt} name={b.title} focusX={b.focusX} sizes="100vw" /></div><h3 className="mt-5">{b.title}</h3><p className="mt-2 max-w-xl">{b.subtitle}</p></li>)}
        </ol>
      )}
    </section>
  );
}
