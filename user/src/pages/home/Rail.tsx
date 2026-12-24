import { useRef, type ReactNode } from 'react';
import type { Schemas } from '@/api/client';
import { CardSkeleton, ProductCard } from '@/components/ProductCard';
import { Icon } from '@/components/ui';
import { useMotionOk } from './hooks';
import { Heading } from './parts';

/** A row of products to swipe, or to step through with the buttons. */
export function Rail({ title, text, products, link }: { title: string; text?: string; products: Schemas['ProductCard'][] | undefined; link?: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const smooth = useMotionOk();
  if (products && !products.length) return null;
  const step = (way: 1 | -1) => ref.current?.scrollBy({ left: way * ref.current.clientWidth * 0.8, behavior: smooth ? 'smooth' : 'auto' });
  return (
    <section aria-label={title} className="py-14 md:py-20">
      <div className="container-page">
        <Heading title={title} text={text}>
          <div className="flex items-center gap-2">{link}
            {(products?.length ?? 0) > 4 && <div className="hidden md:flex">
              <button type="button" onClick={() => step(-1)} aria-label={`Scroll ${title} back`} className="grid size-12 place-items-center"><Icon name="left" /></button>
              <button type="button" onClick={() => step(1)} aria-label={`Scroll ${title} forward`} className="grid size-12 place-items-center"><Icon name="right" /></button>
            </div>}
          </div>
        </Heading>
      </div>
      <ul ref={ref} className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain scroll-px-[clamp(20px,4vw,48px)] px-[clamp(20px,4vw,48px)] py-1 md:gap-6 min-[1400px]:scroll-px-[calc((100vw-1304px)/2)] min-[1400px]:px-[calc((100vw-1304px)/2)]">
        {products ? products.map((p) => <li key={p.id} className="w-[62vw] max-w-[300px] shrink-0 snap-start md:w-[24vw]"><ProductCard product={p} sizes="(min-width: 768px) 300px, 62vw" /></li>)
          : [0, 1, 2, 3, 4].map((i) => <li key={i} className="w-[62vw] max-w-[300px] shrink-0 md:w-[24vw]"><CardSkeleton /></li>)}
      </ul>
    </section>
  );
}
