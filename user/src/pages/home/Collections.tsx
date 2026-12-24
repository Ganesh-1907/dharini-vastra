import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Schemas } from '@/api/client';
import { Title } from '@/components/ornament';
import { CardSkeleton, ProductCard } from '@/components/ProductCard';
import { Icon, Skeleton } from '@/components/ui';
import { Cloth, SmartLink } from './parts';

/** Picture cards for each occasion. */
export function Collections({ groups }: { groups: Schemas['Group'][] | undefined }) {
  if (groups && !groups.length) return null;
  return (
    <section aria-labelledby="home-collections" className="container-page py-12 lg:py-16">
      <Title id="home-collections" text="Start with where you are wearing it">Our collections</Title>
      <ul className="mt-7 grid grid-cols-2 gap-4 lg:mt-9 lg:grid-cols-4 lg:gap-6">
        {groups ? groups.map((g) => (
          <li key={g.slug}><Link to={`/shop?occasion=${g.slug}`} className="group relative block aspect-[4/4.6] overflow-hidden rounded-lg bg-sunken lg:aspect-[1/1]">
            <Cloth image={g.image} name={g.name} sizes="(min-width: 1024px) 310px, 50vw" />
            <span className="absolute bottom-3 left-1/2 flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-md bg-deep/90 px-4 text-[15px] font-semibold whitespace-nowrap text-on-deep group-hover:bg-deep lg:text-base">{g.name}<Icon name="arrow" className="size-4" /></span>
          </Link></li>
        )) : [0, 1, 2, 3].map((i) => <li key={i}><Skeleton className="aspect-square rounded-lg" /></li>)}
      </ul>
    </section>
  );
}
/** Round pictures for categories and fabrics. */
export function Circles({ site }: { site: Schemas['Site'] | undefined }) {
  const all = site && [...site.categories.map((c) => ({ ...c, to: `/shop?category=${c.slug}` })), ...site.fabrics.map((f) => ({ ...f, to: `/shop?fabric=${f.slug}` }))];
  return (
    <section aria-labelledby="home-categories" className="container-page pb-12 lg:pb-16">
      <Title id="home-categories">Shop by category</Title>
      <ul className="mt-7 flex flex-wrap justify-center gap-x-4 gap-y-6 lg:mt-9 lg:flex-nowrap lg:justify-between">
        {all ? all.map((g) => (
          <li key={g.to} className="w-[calc((100%-2rem)/3)] max-w-[130px] lg:w-auto lg:flex-1"><Link to={g.to} className="group block text-center">
            <span className="block aspect-square overflow-hidden rounded-full border-2 border-gold bg-sunken p-[3px] group-hover:border-primary"><Cloth image={g.image} name={g.name} sizes="130px" className="rounded-full" /></span>
            <span className="mt-3 block font-display text-[15px] leading-tight font-medium lg:text-base">{g.name}</span>
          </Link></li>
        )) : [0, 1, 2, 3, 4, 5].map((i) => <li key={i} className="w-[calc((100%-2rem)/3)] max-w-[130px]"><Skeleton className="aspect-square rounded-full" /></li>)}
      </ul>
    </section>
  );
}
/** A wide picture with the words on its plain side. */
export function Banner({ block: b }: { block: Schemas['ContentBlock'] }) {
  return (
    <section aria-label={b.title} className="container-page">
      <div className="relative isolate flex min-h-[420px] items-start overflow-hidden rounded-2xl bg-deep text-on-deep md:aspect-[688/170] md:min-h-[270px] md:w-full md:items-center">
        <Cloth image={b.image} alt={b.imageAlt} name={b.title} focusX={b.focusX} sizes="(max-width: 767px) 200vw, 1304px" className="absolute inset-0 -z-20" />
        <div aria-hidden="true" className="band-shade absolute inset-0 -z-10" />
        <div className="w-full p-7 text-center md:w-[56%] md:p-8">
          <h2 className="text-[clamp(1.75rem,1.2rem+2vw,3rem)]">{b.title}</h2>{b.subtitle && <p className="mx-auto mt-2 max-w-md">{b.subtitle}</p>}
          {b.linkLabel && b.linkHref && <SmartLink to={b.linkHref} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-on-deep px-6 text-[15px] font-semibold text-deep hover:bg-soft-gold">{b.linkLabel}<Icon name="arrow" className="size-4" /></SmartLink>}
        </div>
      </div>
    </section>
  );
}
export function Shelf({ title, text, products, link, max = 8 }: { title: string; text?: string; products: Schemas['ProductCard'][] | undefined; link?: ReactNode; max?: number }) {
  if (products && !products.length) return null;
  return (
    <section aria-label={title} className="container-page py-12 lg:py-16">
      <Title text={text}>{title}</Title>
      <ul className="mt-7 grid grid-cols-2 gap-4 md:grid-cols-3 lg:mt-9 lg:grid-cols-4 lg:gap-6">
        {products ? products.slice(0, max).map((p) => <li key={p.id}><ProductCard product={p} sizes="(min-width: 1024px) 310px, (min-width: 768px) 33vw, 50vw" /></li>) : [0, 1, 2, 3].map((i) => <li key={i}><CardSkeleton /></li>)}
      </ul>
      {link && <div className="mt-8 text-center">{link}</div>}
    </section>
  );
}
