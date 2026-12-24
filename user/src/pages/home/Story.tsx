import type { Schemas } from '@/api/client';
import { LotusStem, Title, Lotus } from '@/components/ornament';
import { Icon, LinkButton, Stars } from '@/components/ui';
import { Promises } from './Closing';
import { Cloth } from './parts';

/** Silk under a temple arch, a few words about the store, and what we promise. */
export function Heritage({ site }: { site: Schemas['Site'] | undefined }) {
  return (
    <section aria-labelledby="home-heritage" className="container-page grid items-center gap-10 py-12 md:grid-cols-2 lg:grid-cols-[380px_1fr_320px] lg:gap-14 lg:py-16">
      <div className="relative mx-auto w-full max-w-[380px] px-12">
        <LotusStem className="absolute bottom-0 -left-1 w-24 -scale-x-100 text-gold" /><LotusStem className="absolute -right-1 bottom-0 w-20 text-gold" />
        <div className="relative aspect-[163/170]">
          <svg viewBox="-3 -4 106 109" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
            <defs><clipPath id="temple-arch"><path d="M0 105V34C0 25 6 20 15 20C17 10 28 11 36 7.500C43 5 47 3 50 0C53 3 57 5 64 7.500C72 11 83 10 85 20C94 20 100 25 100 34V105Z" /></clipPath></defs>
            <image href="/images/cloth-800.webp" x="-8" y="-14" width="116" height="122" preserveAspectRatio="xMidYMax slice" clipPath="url(#temple-arch)" />
            <path d="M0 105V34C0 25 6 20 15 20C17 10 28 11 36 7.500C43 5 47 3 50 0C53 3 57 5 64 7.500C72 11 83 10 85 20C94 20 100 25 100 34V105Z" fill="none" stroke="var(--c-gold)" strokeWidth="1.4" />
          </svg>
        </div>
      </div>
      <div>
        <Lotus line className="w-9 text-gold" />
        <h2 id="home-heritage" className="mt-2">About our store</h2>
        <p className="mt-4 max-w-lg leading-relaxed">Dharini Vastra keeps to two things, sarees and half sarees, so every piece can be looked at properly before it goes on the site.</p>
        <LinkButton to="/about" look="outline" className="mt-6">Know more<Icon name="arrow" className="size-4" /></LinkButton>
      </div>
      <Promises site={site} />
    </section>
  );
}
const card = 'flex gap-4 rounded-lg bg-on-deep/12 p-5';
/** Real reviews that the owner has approved. Until there are some, how the cloth is made. */
export function Voices({ reviews, blocks }: { reviews: Schemas['Home']['reviews'] | undefined; blocks: Schemas['ContentBlock'][] | undefined }) {
  if (!reviews?.length && !blocks?.length) return null;
  return (
    <section aria-label={reviews?.length ? 'What our customers say' : 'The story of the weave'} className="bg-deep text-on-deep"><div className="container-page py-12 lg:py-14">
      {reviews?.length ? <><Title>What our customers say</Title>
        <ul className="mt-8 grid gap-5 lg:grid-cols-3">{reviews.map((r) => <li key={r.id} className={card}>
          <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full border border-soft-gold font-display text-2xl text-soft-gold">{r.name.charAt(0).toUpperCase()}</span>
          <div><p className="text-[15px]">{r.body || r.title}</p><p className="mt-2 font-display text-soft-gold">{r.name}</p><Stars value={r.rating} /></div>
        </li>)}</ul></>
        : <><Title>The story of the weave</Title>
          <ul className="mt-8 grid gap-5 md:grid-cols-2">{blocks!.map((b) => <li key={b.id} className={card}>
            <span className="size-16 shrink-0 overflow-hidden rounded-full border border-soft-gold"><Cloth image={b.image} name={b.title} sizes="64px" /></span>
            <div><h3 className="text-lg text-soft-gold">{b.title}</h3><p className="mt-1 text-[15px]">{b.subtitle}</p></div>
          </li>)}</ul></>}
    </div></section>
  );
}
