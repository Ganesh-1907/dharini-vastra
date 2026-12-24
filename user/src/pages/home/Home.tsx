import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { call, client } from '@/api/client';
import { Failed, Meta } from '@/components/ui';
import { useHome, useSite } from '@/hooks/data';
import { useRecent } from '@/stores/guest';
import { Banner } from './Banner';
import { Categories } from './Categories';
import { Care, Newsletter, Promises } from './Closing';
import { Hero } from './Hero';
import { Lookbook } from './Lookbook';
import { Occasions } from './Occasions';
import { Rail } from './Rail';
import { Story } from './Story';
import { Weaves } from './Weaves';

const more = (to: string, text: string) => <Link to={to} className="link inline-flex min-h-11 items-center text-[15px] font-semibold">{text}</Link>;

export default function Home() {
  const home = useHome();
  const site = useSite();
  const recentIds = useRecent((s) => s.ids);
  const recent = useQuery({ queryKey: ['recent', recentIds], enabled: recentIds.length > 0, queryFn: () => call(client.POST('/products/by-ids', { body: { ids: recentIds } })) });
  // Until there are enough real orders for best sellers, show the owner's featured pieces under an honest name.
  const noBest = home.data?.bestSellers.length === 0;
  const picks = useQuery({ queryKey: ['home-picks'], enabled: noBest, queryFn: () => call(client.GET('/products', { params: { query: { sort: 'featured', pageSize: 12 } } })) });
  const fresh = new Set(home.data?.newArrivals.map((p) => p.id));
  const others = picks.data?.items.filter((p) => !fresh.has(p.id)) ?? [];
  const failed = home.isError || site.isError;
  return (
    <>
      <Meta title="Sarees and half sarees" description="Sarees and half sarees for weddings, festivals and every day. Wear the Elegance." />
      <Hero slides={home.data?.hero} />
      {failed ? <Failed error={home.error ?? site.error} retry={() => { void home.refetch(); void site.refetch(); }} /> : <>
        <Categories groups={site.data?.categories} />
        <Rail title="New arrivals" products={home.data?.newArrivals} link={more('/shop?newArrival=true', 'See all new arrivals')} />
        <Weaves groups={site.data?.fabrics} />
        <Occasions groups={site.data?.occasions} />
        {home.data?.banners.map((b) => <Banner key={b.id} block={b} />)}
        <Lookbook blocks={home.data?.lookbook} />
        <Story blocks={home.data?.story} />
        {home.data && home.data.bestSellers.length > 0 && <Rail title="Best sellers" text="What customers have ordered most." products={home.data.bestSellers} />}
        {others.length > 1 && <Rail title="More from the collection" products={others} link={more('/shop', 'See everything')} />}
        {recentIds.length > 0 && recent.data && <Rail title="Recently viewed" products={recent.data} />}
        <Care />
        <Promises site={site.data} />
        <Newsletter />
      </>}
    </>
  );
}
