import { useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError, call, client, type Schemas } from '@/api/client';
import { Stepper } from '@/components/cart/CartLines';
import { ProductCard, WishButton } from '@/components/ProductCard';
import { Button, Empty, Failed, Icon, LinkButton, Meta, Picture, Price, Sheet, Skeleton } from '@/components/ui';
import { useCart, useSite } from '@/hooks/data';
import { SITE_URL } from '@/lib/config';
import { choiceText, metres, rupees, stitchingText } from '@/lib/format';
import { share } from '@/native';
import { useRecent } from '@/stores/guest';
import { useUi } from '@/stores/ui';
import { DeliveryCheck, NotifyMe } from './Delivery';
import { Gallery } from './Gallery';
import { Reviews, Stars } from './Reviews';

type Detail = Schemas['ProductDetail'];
type Card = Schemas['ProductCard'];
const layout = 'lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14 xl:gap-20';
const unique = <T,>(a: T[]) => [...new Set(a)];

export default function Product() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const product = useQuery({ queryKey: ['product', slug], queryFn: () => call(client.GET('/products/{slug}', { params: { path: { slug } } })) });
  if (product.data) return <View key={product.data.id} product={product.data} wanted={params.get('v')} />;
  if (product.isError) return product.error instanceof ApiError && product.error.status === 404
    ? <><Meta title="Saree not found" /><Empty title="This saree is no longer here" text="It may have been sold or taken down. There are others to see."><LinkButton to="/shop">Shop all sarees</LinkButton></Empty></>
    : <Failed error={product.error} retry={() => void product.refetch()} />;
  // The picture the customer just tapped is already loaded, so it holds the place while the rest arrives.
  const seen = qc.getQueriesData<InfiniteData<{ items: Card[] }>>({ queryKey: ['products'] }).flatMap(([, d]) => d?.pages?.flatMap((p) => p.items) ?? []).find((c) => c.slug === slug);
  return <Loading card={seen} />;
}

/** What the customer has picked so far. A size is never picked for them when there are several. */
function useChoice(p: Detail, wanted: string | null) {
  const start = p.variants.find((v) => v.id === wanted);
  const first = start ?? p.variants.find((v) => v.stock > 0) ?? p.variants[0];
  const [pick, setPick] = useState({ colour: first?.colour ?? '', stitching: first?.stitching ?? 'NOT_APPLICABLE', size: start?.size ?? null });
  const inColour = p.variants.filter((v) => v.colour === pick.colour);
  const kinds = unique(inColour.map((v) => v.stitching));
  const kind = kinds.includes(pick.stitching) ? pick.stitching : kinds[0];
  const options = inColour.filter((v) => v.stitching === kind);
  const variant = options.length === 1 ? options[0]! : options.find((v) => v.size === pick.size) ?? null;
  return { pick, setPick, kinds, kind, options, variant };
}

function View({ product: p, wanted }: { product: Detail; wanted: string | null }) {
  const navigate = useNavigate();
  const { toast, fly } = useUi();
  const { add, lines } = useCart();
  const { pick, setPick, kinds, kind, options, variant } = useChoice(p, wanted);
  const [wish, setWish] = useState(1);
  const [needSize, setNeedSize] = useState(false);
  const [guide, setGuide] = useState(false);
  const [buttonsSeen, setButtonsSeen] = useState(true);
  const frame = useRef<HTMLElement | null>(null);
  const sizes = useRef<HTMLFieldSetElement>(null);
  const buttons = useRef<HTMLDivElement>(null);
  const remember = useRecent((s) => s.add);
  useEffect(() => remember(p.id), [p.id, remember]);

  const colours = [...new Map(p.variants.map((v) => [v.colour, v])).values()];
  const own = p.images.filter((i) => i.colour === pick.colour);
  const shots = own.length ? [...own, ...p.images.filter((i) => !i.colour)] : p.images.filter((i) => !i.colour).length ? p.images.filter((i) => !i.colour) : p.images;
  const stock = variant ? variant.stock : options.reduce((a, v) => a + v.stock, 0);
  const out = stock === 0;
  const max = variant ? Math.min(10, variant.stock) : 10;
  const quantity = Math.max(1, Math.min(wish, max));
  const buyable = !p.isSample && !out;

  useEffect(() => {
    if (!buttons.current) return;
    const look = new IntersectionObserver(([e]) => setButtonsSeen(!!e?.isIntersecting));
    look.observe(buttons.current);
    return () => look.disconnect();
  }, [buyable]);

  const put = async (then: 'stay' | 'checkout') => {
    if (!variant) {
      setNeedSize(true);
      sizes.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      sizes.current?.querySelector('input')?.focus({ preventScroll: true });
      return;
    }
    const inCart = lines.find((l) => l.variantId === variant.id)?.quantity ?? 0;
    // Buy now tops the cart up to the chosen number, so pressing it twice does not buy twice.
    const more = then === 'checkout' ? quantity - inCart : quantity;
    if (more > 0) { try { await add.mutateAsync({ variantId: variant.id, quantity: more }); } catch { return; /* the cart hook has already said why */ } }
    if (then === 'checkout') return void navigate('/checkout');
    const picture = shots[0]?.url;
    if (picture && frame.current) fly(picture, frame.current.getBoundingClientRect());
    toast('Added to your cart.', { action: { label: 'View cart', to: '/cart' } });
  };
  const send = async () => {
    try { if (await share(p.name, `${SITE_URL}/product/${p.slug}`) === 'copied') toast('Link copied.'); } catch { toast('The link could not be copied. Copy it from the address bar.', { tone: 'error' }); }
  };
  const box = 'grid min-h-12 min-w-14 cursor-pointer place-items-center rounded-sm border px-4 font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent';
  const on = 'border-primary bg-primary text-on-primary', off = 'border-muted/60 hover:border-ink';

  return (
    <div className="container-page pt-0 pb-28 lg:pt-8 lg:pb-14">
      <Meta title={p.metaTitle || p.name} description={p.metaDescription || p.description.slice(0, 155)} />
      <nav aria-label="Breadcrumb" className="mb-6 hidden text-sm lg:block"><ol className="flex gap-2 text-muted"><li><Link to="/shop" className="hover:underline">Shop</Link></li><li aria-hidden="true">/</li><li><Link to={`/shop?category=${p.category.slug}`} className="hover:underline">{p.category.name}</Link></li><li aria-hidden="true">/</li><li aria-current="page" className="text-ink">{p.name}</li></ol></nav>
      <div className={layout}>
        <div className="min-w-0 self-start lg:sticky lg:top-24"><Gallery key={shots[0]?.url ?? 'none'} shots={shots} video={p.videoUrl} name={p.name} faded={out} onFrame={(el) => { frame.current = el; }} /></div>
        <div className="mt-6 min-w-0 space-y-7 lg:mt-0">
          <header>
            <div className="flex items-start gap-3">
              <h1 className="flex-1 text-h2">{p.name}</h1>
              <button type="button" aria-label="Share this saree" onClick={() => void send()} className="grid size-11 shrink-0 place-items-center"><Icon name="share" /></button>
              <WishButton id={p.id} name={p.name} className="shrink-0" />
            </div>
            <p className="mt-1 text-muted">{p.fabric.name}{p.workType && `, ${p.workType.toLowerCase()}`}</p>
            {p.rating !== null && p.reviewCount > 0 && <a href="#reviews" className="mt-1 inline-flex min-h-11 items-center gap-2"><Stars value={p.rating} /><span className="text-sm underline underline-offset-4">{p.reviewCount} {p.reviewCount === 1 ? 'review' : 'reviews'}</span></a>}
            <div className="mt-3"><Price large price={p.pricePaise} mrp={p.mrpPaise} /></div>
            <p className="text-sm text-muted">MRP and price include all taxes.</p>
          </header>

          {colours.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-[15px]"><span className="font-semibold">Colour:</span> {pick.colour}</legend>
              {colours.length > 1 && <div className="flex flex-wrap gap-2">{colours.map((c) => (
                <label key={c.colour} title={c.colour} className={`grid size-11 cursor-pointer place-items-center rounded-full border-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${c.colour === pick.colour ? 'border-accent' : 'border-transparent'}`}>
                  <input type="radio" name="colour" className="sr-only" checked={c.colour === pick.colour} onChange={() => setPick((x) => ({ ...x, colour: c.colour }))} />
                  <span className="size-8 rounded-full border border-line" style={{ background: c.colourHex }} aria-hidden="true" />
                  <span className="sr-only">{c.colour}{p.variants.filter((v) => v.colour === c.colour).every((v) => v.stock === 0) && ', out of stock'}</span>
                </label>
              ))}</div>}
            </fieldset>
          )}
          {kinds.length > 1 && (
            <fieldset>
              <legend className="mb-2 text-[15px] font-semibold">Stitching</legend>
              <div className="flex flex-wrap gap-2">{kinds.map((k) => <label key={k} className={`${box} ${k === kind ? on : off}`}><input type="radio" name="stitching" className="sr-only" checked={k === kind} onChange={() => { setNeedSize(false); setPick((x) => ({ ...x, stitching: k })); }} />{stitchingText(k) || 'Standard'}</label>)}</div>
            </fieldset>
          )}
          {options.length > 1 && (
            <fieldset ref={sizes} aria-describedby={needSize ? 'size-needed' : undefined}>
              <legend className="sr-only">Size</legend>
              <div className="mb-1 flex items-center justify-between"><span aria-hidden="true" className="text-[15px] font-semibold">Size</span>{kind === 'STITCHED' && <Button look="quiet" className="min-h-11" onClick={() => setGuide(true)}>Size guide</Button>}</div>
              <div className="flex flex-wrap gap-2">{options.map((v) => <label key={v.id} className={`${box} ${v.id === variant?.id ? on : off} ${v.stock === 0 ? 'line-through opacity-70' : ''}`}><input type="radio" name="size" className="sr-only" checked={v.id === variant?.id} onChange={() => { setNeedSize(false); setPick((x) => ({ ...x, size: v.size })); }} />{v.size}{v.stock === 0 && <span className="sr-only">, out of stock</span>}</label>)}</div>
              {needSize && !variant && <p id="size-needed" role="alert" className="mt-2 text-sm font-semibold text-danger">Choose a size first.</p>}
            </fieldset>
          )}
          {options.length === 1 && kind !== 'NOT_APPLICABLE' && variant && <p className="text-[15px]"><span className="font-semibold">Set:</span> {choiceText({ ...variant, colour: '' })}{kind === 'STITCHED' && <Button look="quiet" className="ml-4 min-h-11" onClick={() => setGuide(true)}>Size guide</Button>}</p>}

          {p.isSample ? (
            <div className="border-l-2 border-gold pl-4"><p className="font-semibold">This is a sample, not a real product.</p><p className="text-muted">It shows how a saree will look in the store and cannot be bought.</p><LinkButton to="/shop" look="quiet">See all sarees</LinkButton></div>
          ) : (
            <div>
              <p role="status" className={`mb-4 font-semibold ${out ? 'text-danger' : variant?.lowStock ? 'text-accent' : 'text-success'}`}>{out ? 'Out of stock' : variant?.lowStock ? `Only ${variant.stock} left` : 'In stock'}</p>
              {out ? (variant ?? options[0]) && (variant || options.length === 1 ? <NotifyMe key={(variant ?? options[0]!).id} variantId={(variant ?? options[0]!).id} choice={choiceText(variant ?? options[0]!)} /> : <p>Choose a size to get an alert when it is back.</p>) : (
                <div ref={buttons} className="grid grid-cols-2 gap-3 sm:grid-cols-[auto_1fr_1fr]">
                  <div className="col-span-2 flex items-center gap-3 sm:col-span-1"><Stepper value={quantity} max={max} onChange={setWish} label="Quantity" /></div>
                  <Button look="outline" className="px-3" busy={add.isPending} onClick={() => void put('stay')}>Add to cart</Button>
                  <Button className="px-3" disabled={add.isPending} onClick={() => void put('checkout')}>Buy now</Button>
                </div>
              )}
            </div>
          )}
          {!p.isSample && <DeliveryCheck amountPaise={p.pricePaise * quantity} />}
          <Details product={p} />
        </div>
      </div>
      <Reviews product={p} />
      <Rail title="You may also like" items={p.related} />
      <Recent except={p.id} />

      {buyable && <div aria-hidden={buttonsSeen} inert={buttonsSeen} className={`fixed inset-x-0 bottom-[var(--tabbar)] z-30 flex items-center gap-4 border-t border-line bg-surface px-5 py-2.5 transition-[transform,opacity] duration-300 lg:hidden ${buttonsSeen ? 'translate-y-full opacity-0' : ''}`}>
        <div className="min-w-0 flex-1"><p className="truncate text-sm">{variant ? choiceText(variant) : 'Choose a size'}</p><p className="font-bold tabular-nums">{rupees(p.pricePaise)}</p></div>
        <Button className="px-6" busy={add.isPending} onClick={() => void put('stay')}>Add to cart</Button>
      </div>}
      <SizeGuide open={guide} onClose={() => setGuide(false)} />
    </div>
  );
}

const Fold = ({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) => (
  <details open={open} className="group border-b border-line"><summary className="flex min-h-14 list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">{title}<Icon name="down" className="size-5 transition-transform duration-200 group-open:rotate-180" /></summary><div className="pb-5">{children}</div></details>
);
function Details({ product: p }: { product: Detail }) {
  const { data: site } = useSite();
  const facts = [
    ['Fabric', p.fabric.name], ['Work', p.workType], ['Length', p.lengthCm ? metres(p.lengthCm) : ''],
    ['Blouse piece', p.blouseIncluded ? `Included${p.blouseLengthCm ? `, ${metres(p.blouseLengthCm)}` : ''}` : 'Not included'], ['Blouse note', p.blouseNote], ['Good for', p.occasions.map((o) => o.name).join(', ')],
  ].filter(([, v]) => v);
  return (
    <div className="border-t border-line">
      {p.description && <Fold open title="About this saree"><p className="max-w-[65ch] whitespace-pre-line">{p.description}</p></Fold>}
      <Fold open title="Details"><dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-[15px]">{facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl></Fold>
      <Fold title="Care">{p.washCare && <p className="whitespace-pre-line">{p.washCare}</p>}<Link to="/saree-care" className="link inline-flex min-h-11 items-center">Read the saree care guide</Link></Fold>
      <Fold title="Returns">{site && <p>{site.returnsDays > 0 ? `You can ask for a return${site.exchangeEnabled ? ' or exchange' : ''} within ${site.returnsDays} days of delivery.` : 'This store does not accept returns.'}</p>}<Link to="/returns" className="link inline-flex min-h-11 items-center">Read the returns policy</Link></Fold>
    </div>
  );
}
function SizeGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const steps = [['Bust', 'Measure around the fullest part, keeping the tape level.'], ['Waist', 'Measure where you tie your skirt, not where your jeans sit.'], ['Blouse length', 'Measure from the top of the shoulder down to where the blouse should end.'], ['Skirt length', 'Stand straight and measure from the waist to the floor, wearing the shoes you plan to wear.']];
  return (
    <Sheet open={open} onClose={onClose} title="Find your size">
      <p>Use a soft tape over light clothing. Keep it snug, not tight.</p>
      <dl className="my-6 space-y-4">{steps.map(([k, v]) => <div key={k} className="border-l-2 border-gold pl-4"><dt className="font-semibold">{k}</dt><dd className="text-muted">{v}</dd></div>)}</dl>
      <p>Send us your measurements and we will tell you which stitched size fits. If you fall between two sizes, the unstitched set lets your own tailor finish it.</p>
      <LinkButton to="/contact" look="outline" className="mt-5 w-full">Ask about my size</LinkButton>
    </Sheet>
  );
}
function Rail({ title, items }: { title: string; items: Card[] }) {
  if (!items.length) return null;
  return (
    <section className="mt-20">
      <h2>{title}</h2>
      <ul className="no-scrollbar -mx-5 mt-7 flex snap-x gap-4 overflow-x-auto scroll-px-5 px-5 lg:gap-6">{items.map((p) => <li key={p.id} className="w-[44vw] max-w-[280px] shrink-0 snap-start sm:w-[30vw]"><ProductCard product={p} sizes="(min-width: 900px) 280px, 44vw" /></li>)}</ul>
    </section>
  );
}
function Recent({ except }: { except: string }) {
  const all = useRecent((s) => s.ids);
  const ids = all.filter((id) => id !== except).slice(0, 8);
  const { data } = useQuery({ queryKey: ['recent', ids], enabled: ids.length > 0, queryFn: () => call(client.POST('/products/by-ids', { body: { ids } })) });
  return <Rail title="Recently viewed" items={ids.length ? data ?? [] : []} />;
}
function Loading({ card }: { card?: Card }) {
  const picture = card?.images[0];
  return (
    <div role="status" className="container-page pb-14 lg:pt-8">
      <span className="sr-only">Loading this saree</span>
      <div className="mb-6 hidden h-5 lg:block" />
      <div className={layout}>
        <div className="lg:grid lg:grid-cols-[76px_1fr] lg:gap-4">
          <div className="hidden lg:block" />
          <div className="-mx-[clamp(20px,4vw,48px)] aspect-[3/4] bg-sunken lg:mx-0">{picture ? <Picture eager url={picture.url} alt="" sizes="(min-width: 1024px) 50vw, 100vw" className="size-full" /> : <Skeleton className="size-full" />}</div>
        </div>
        <div className="mt-6 space-y-5 lg:mt-0">
          {card ? <><h1 className="text-h2">{card.name}</h1><Price large price={card.pricePaise} mrp={card.mrpPaise} /></> : <><Skeleton className="h-11 w-4/5" /><Skeleton className="h-8 w-1/2" /></>}
          <Skeleton className="h-11 w-40" /><Skeleton className="h-12" /><Skeleton className="h-40" />
        </div>
      </div>
    </div>
  );
}
