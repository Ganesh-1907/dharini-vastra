import type { Schemas } from '@/api/client';
import { Leaves } from '@/components/ornament';
import { Icon, LinkButton } from '@/components/ui';
import { Cloth, SmartLink } from './parts';

const tilt = ['-rotate-5', 'rotate-2 lg:mt-6', 'rotate-5', '-rotate-2 lg:mt-6'];
/** Prints laid out on a table. */
export function Lookbook({ blocks }: { blocks: Schemas['ContentBlock'][] | undefined }) {
  if (!blocks?.length) return null;
  return (
    <section aria-labelledby="home-lookbook" className="relative isolate overflow-hidden bg-sunken">
      <Leaves className="absolute -right-2 top-0 -z-10 hidden h-72 -scale-x-100 text-gold opacity-70 md:block" /><Leaves className="absolute -bottom-6 -left-4 -z-10 h-56 rotate-12 text-gold" />
      <div className="container-page grid items-center gap-10 py-14 lg:grid-cols-[1.55fr_1fr] lg:gap-16">
        <ul className="order-2 flex flex-wrap justify-center gap-x-2 gap-y-8 lg:order-1 lg:flex-nowrap">
          {blocks.map((b, i) => (
            <li key={b.id} className={`w-[46%] max-w-[260px] bg-white p-2 pb-3 text-deep shadow-[0_6px_20px_rgb(60_10_20/0.18)] lg:w-auto lg:flex-1 ${tilt[i % 4]}`}>
              <div className="aspect-[4/4.7] overflow-hidden"><Cloth image={b.image} alt={b.imageAlt} name={b.title} focusX={b.focusX} sizes="260px" /></div>
              <h3 className="mt-2.5 px-1 text-lg">{b.title}</h3>{b.subtitle && <p className="mt-1 px-1 text-[13px] leading-snug">{b.subtitle}</p>}
              {b.linkLabel && b.linkHref && <SmartLink to={b.linkHref} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold underline">{b.linkLabel}</SmartLink>}
            </li>
          ))}
        </ul>
        <div className="order-1 text-center lg:order-2">
          <h2 id="home-lookbook"><span className="block font-script text-[clamp(2.75rem,2rem+2.4vw,4.25rem)] leading-none font-normal text-accent">The saree</span><span className="block text-[clamp(2.25rem,1.7rem+2vw,3.5rem)]">Lookbook</span></h2>
          <p className="mx-auto mt-4 max-w-xs">Notes on drape, craft and styling.</p>
          <LinkButton to="/shop" className="mt-6 rounded-full">Explore the sarees<Icon name="arrow" className="size-4" /></LinkButton>
        </div>
      </div>
    </section>
  );
}
