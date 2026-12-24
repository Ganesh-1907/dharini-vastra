import { useState } from 'react';
import type { Schemas } from '@/api/client';
import { Lotus } from '@/components/ornament';
import { Icon } from '@/components/ui';
import { Cloth, SmartLink } from './parts';

type Slide = Pick<Schemas['ContentBlock'], 'title' | 'subtitle' | 'image' | 'imageAlt' | 'focusX' | 'linkLabel' | 'linkHref'>;
/** Shown at once, before the store answers. Used only when the server has not already written the first slide into the page. */
const standard: Slide = {
  title: 'Wear the timeless elegance', subtitle: 'Sarees and half sarees for weddings, festivals and the days in between.', image: '/images/hero-temple-{w}.webp',
  imageAlt: 'Woman in a wine red silk saree with gold motifs, seated in a lamp-lit temple hall', focusX: 85, linkLabel: '', linkHref: '',
};
const opening: Slide = (() => {
  try { return JSON.parse(document.getElementById('first-slide')?.textContent ?? '') as Slide; } catch { return standard; }
})();
const two = (n: number) => String(n).padStart(2, '0');

/** One wide photograph with the words on its dark side. Slides change only when someone asks. */
export function Hero({ slides: fromStore }: { slides: Slide[] | undefined }) {
  const slides = fromStore?.length ? fromStore : [opening];
  const [picked, setPicked] = useState(0);
  const at = picked % slides.length;
  const s = slides[at]!;
  const go = (n: number) => setPicked((n + slides.length) % slides.length);
  const arrow = 'grid size-11 place-items-center rounded-full hover:bg-on-deep/15';
  return (
    <section aria-label="Featured" className="relative isolate flex h-[min(640px,calc(100svh-var(--tabbar)))] min-h-[540px] items-end overflow-hidden bg-deep text-on-deep md:h-[clamp(540px,46.3vw,860px)] md:items-center">
      <Cloth key={s.image} image={s.image} alt={s.imageAlt} name={s.title} focusX={s.focusX} sizes="(max-width: 767px) 200vw, 100vw" eager={at === 0} className="absolute inset-0 -z-20" />
      <div aria-hidden="true" className="hero-shade absolute inset-0 -z-10" />
      <div className="container-page pb-8 md:pt-20 md:pb-0">
        <div className="max-w-[620px] max-md:pr-12 md:max-w-[46%]">
          <div aria-hidden="true" className="hidden items-center gap-3 text-soft-gold md:flex"><span className="h-px w-40 bg-current" /><Lotus line className="w-9" /></div>
          <h1 className="text-hero md:mt-4">{s.title}</h1>
          {s.subtitle && <p className="mt-4 max-w-md text-[17px] lg:text-xl lg:leading-relaxed">{s.subtitle}</p>}
          <SmartLink to={s.linkHref || '/shop'} className="mt-6 inline-flex min-h-13 items-center gap-3 rounded-md border border-soft-gold px-6 font-semibold hover:bg-soft-gold hover:text-deep lg:mt-8">{s.linkLabel || 'Explore the collection'}<Icon name="arrow" className="size-5" /></SmartLink>
        </div>
      </div>
      {slides.length > 1 && <div className="absolute right-3 bottom-6 flex flex-col items-center md:right-[clamp(12px,3vw,48px)] md:bottom-10">
        <button type="button" className={arrow} onClick={() => go(at - 1)} aria-label="Previous slide"><Icon name="up" className="size-5" /></button>
        <p aria-live="polite" className="flex flex-col items-center text-[15px] tabular-nums"><span className="sr-only">Slide </span>{two(at + 1)}<span aria-hidden="true" className="my-1.5 h-9 w-px bg-current md:h-12" /><span className="sr-only"> of </span>{two(slides.length)}</p>
        <button type="button" className={arrow} onClick={() => go(at + 1)} aria-label="Next slide"><Icon name="downArrow" className="size-5" /></button>
      </div>}
    </section>
  );
}
