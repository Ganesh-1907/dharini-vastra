import { useQuery } from '@tanstack/react-query';
import { call, client } from '@/api/client';
import { Failed, Icon, LinkButton, Meta } from '@/components/ui';
import { useHome, useSite } from '@/hooks/data';
import { useRecent } from '@/stores/guest';
import { Newsletter } from './Closing';
import { Banner, Circles, Collections, Shelf } from './Collections';
import { Hero } from './Hero';
import { Lookbook } from './Lookbook';
import { Heritage, Voices } from './Story';

const more = (to: string, text: string) => <LinkButton to={to} look="outline">{text}<Icon name="arrow" className="size-4" /></LinkButton>;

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
  const banners = home.data?.banners ?? [];
  const failed = home.isError || site.isError;
  return (
    <>
      <Meta title="Sarees and half sarees" description="Sarees and half sarees for weddings, festivals and every day. Wear the Elegance." />
      <Hero slides={home.data?.hero} />
      {failed ? <Failed error={home.error ?? site.error} retry={() => { void home.refetch(); void site.refetch(); }} /> : <>
        <Collections groups={site.data?.occasions} />
        <Circles site={site.data} />
        {banners[0] && <Banner block={banners[0]} />}
        {home.data && home.data.bestSellers.length > 0 && <Shelf title="Our best sellers" text="What customers have ordered most" products={home.data.bestSellers} max={4} />}
        <Shelf title="New arrivals" products={home.data?.newArrivals} link={more('/shop?newArrival=true', 'See all new arrivals')} />
        {banners.slice(1).map((b) => <Banner key={b.id} block={b} />)}
        <Heritage site={site.data} />
        <Lookbook blocks={home.data?.lookbook} />
        {others.length > 1 && <Shelf title="More from the collection" products={others} max={4} link={more('/shop', 'See everything')} />}
        {recentIds.length > 0 && recent.data && <Shelf title="Recently viewed" products={recent.data} max={4} />}
        <Voices reviews={home.data?.reviews} blocks={home.data?.story} />
        <Newsletter />
      </>}
    </>
  );
}
