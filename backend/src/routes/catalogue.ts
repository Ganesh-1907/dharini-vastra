import { Router } from 'express';
import { ContentType, db, isUniqueViolation } from '../db.js';
import { bestSellers, cardInclude, cards, ratingOf, toCard, whereProducts } from '../data/products.js';
import { badRequest, notFound } from '../lib/errors.js';
import { formLimiter } from '../lib/limits.js';
import { route, z } from '../lib/route.js';
import { Group, ProductCard, ProductDetail, PublicReview } from '../schemas/catalogue.js';
import { email, flag, Id, identifier, listParam, Ok, ok, paged, PageQuery, pincode, slice } from '../schemas/common.js';
import { Delivery } from '../schemas/orders.js';
import { deliveryFor, getSetting, SETTINGS } from '../services/settings.js';

export const catalogue = Router();
const tag = 'Catalogue';
const active = { where: { active: true }, orderBy: { sortOrder: 'asc' } } as const;

const Block = z.object({
  id: Id, type: z.enum(ContentType), slug: z.string().nullable(), title: z.string(), subtitle: z.string(), body: z.string(), image: z.string().nullable(), imageAlt: z.string(),
  focusX: z.number(), linkLabel: z.string(), linkHref: z.string(),
}).openapi('ContentBlock');

route(catalogue, {
  method: 'get', path: '/site', tag: 'Site', summary: 'Store details and navigation', auth: 'public',
  response: z.object({
    store: SETTINGS.store, categories: z.array(Group), fabrics: z.array(Group), occasions: z.array(Group),
    returnsDays: z.number(), exchangeEnabled: z.boolean(), freeAbovePaise: z.number().nullable(), pages: z.array(z.object({ slug: z.string(), title: z.string() })),
  }).openapi('Site'),
}, async () => {
  const [store, returns, shipping, categories, fabrics, occasions, pages] = await Promise.all([
    getSetting('store'), getSetting('returns'), getSetting('shipping'), db.category.findMany(active), db.fabric.findMany(active), db.occasion.findMany(active),
    db.contentBlock.findMany({ where: { type: 'PAGE', active: true }, orderBy: { sortOrder: 'asc' } }),
  ]);
  return {
    store, categories, fabrics, occasions, returnsDays: returns.windowDays, exchangeEnabled: returns.exchangeEnabled, freeAbovePaise: shipping.freeAbovePaise,
    pages: pages.map((p) => ({ slug: p.slug!, title: p.title })),
  };
});

route(catalogue, {
  method: 'get', path: '/home', tag: 'Site', summary: 'Everything on the home page', auth: 'public',
  response: z.object({ hero: z.array(Block), banners: z.array(Block), lookbook: z.array(Block), story: z.array(Block), newArrivals: z.array(ProductCard), bestSellers: z.array(ProductCard), reviews: z.array(PublicReview) }).openapi('Home'),
}, async () => {
  const { bestSellerMinOrders } = await getSetting('home');
  const [blocks, fresh, best, reviews] = await Promise.all([
    db.contentBlock.findMany({ where: { active: true, type: { not: 'PAGE' } }, orderBy: { sortOrder: 'asc' } }),
    cards({ where: whereProducts({ category: [], fabric: [], occasion: [], colour: [], newArrival: true }), orderBy: [{ publishedAt: 'desc' }], take: 10 }),
    bestSellers(bestSellerMinOrders),
    db.review.findMany({ where: { status: 'APPROVED', product: { status: 'PUBLISHED' }, OR: [{ body: { not: '' } }, { title: { not: '' } }] }, orderBy: { createdAt: 'desc' }, take: 3, include: { user: { select: { name: true } } } }),
  ]);
  const of = (t: string) => blocks.filter((b) => b.type === t);
  return { hero: of('HERO'), banners: of('BANNER'), lookbook: of('LOOKBOOK'), story: of('STORY'), newArrivals: fresh, bestSellers: best, reviews: reviews.map((r) => ({ ...r, name: r.user.name.split(' ')[0] || 'Customer' })) };
});

route(catalogue, {
  method: 'get', path: '/pages/:slug', tag: 'Site', summary: 'An information page', auth: 'public', params: z.object({ slug: z.string() }),
  response: z.object({ slug: z.string(), title: z.string(), subtitle: z.string(), body: z.string(), isDraft: z.boolean() }).openapi('InfoPage'),
}, async ({ params }) => {
  const p = await db.contentBlock.findFirst({ where: { type: 'PAGE', slug: params.slug, active: true } });
  if (!p) throw notFound();
  return { ...p, slug: p.slug! };
});

const sorts = {
  newest: [{ publishedAt: 'desc' }, { id: 'asc' }], 'price-low': [{ pricePaise: 'asc' }, { id: 'asc' }],
  'price-high': [{ pricePaise: 'desc' }, { id: 'asc' }], featured: [{ featured: 'desc' }, { publishedAt: 'desc' }, { id: 'asc' }],
} as const;
const blank = (v: unknown) => (v === '' ? undefined : v);
route(catalogue, {
  method: 'get', path: '/products', tag, summary: 'Browse, filter and search products', auth: 'public',
  query: PageQuery.extend({
    category: listParam, fabric: listParam, occasion: listParam, colour: listParam, q: z.string().max(100).optional(),
    minPrice: z.preprocess(blank, z.coerce.number().min(0).max(1e7).optional()).openapi({ type: 'number' }), maxPrice: z.preprocess(blank, z.coerce.number().min(0).max(1e7).optional()).openapi({ type: 'number' }),
    inStock: flag, newArrival: flag, sort: z.enum(['newest', 'price-low', 'price-high', 'featured']).default('featured'),
  }),
  response: paged(ProductCard).openapi('ProductPage'),
}, async ({ query: q }) => {
  const where = whereProducts({
    ...q, minPaise: q.minPrice === undefined ? undefined : Math.round(q.minPrice * 100), maxPaise: q.maxPrice === undefined ? undefined : Math.round(q.maxPrice * 100),
  });
  const [items, total] = await Promise.all([cards({ where, orderBy: [...sorts[q.sort]], ...slice(q) }), db.product.count({ where })]);
  return { items, total, page: q.page, pageSize: q.pageSize };
});

route(catalogue, {
  method: 'get', path: '/products/filters', tag, summary: 'Filter choices that have products', auth: 'public',
  response: z.object({
    categories: z.array(Group), fabrics: z.array(Group), occasions: z.array(Group), colours: z.array(z.object({ name: z.string(), hex: z.string() })), minPaise: z.number(), maxPaise: z.number(),
  }).openapi('Filters'),
}, async () => {
  const live = { status: 'PUBLISHED' } as const;
  const used = { where: { active: true, products: { some: live } }, orderBy: { sortOrder: 'asc' } } as const;
  const [categories, fabrics, occasions, variants, range] = await Promise.all([
    db.category.findMany(used), db.fabric.findMany(used), db.occasion.findMany(used),
    db.variant.findMany({ where: { active: true, product: live }, distinct: ['colourFamily'], orderBy: { colourFamily: 'asc' } }),
    db.product.aggregate({ where: live, _min: { pricePaise: true }, _max: { pricePaise: true } }),
  ]);
  return { categories, fabrics, occasions, colours: variants.map((v) => ({ name: v.colourFamily, hex: v.colourHex })), minPaise: range._min.pricePaise ?? 0, maxPaise: range._max.pricePaise ?? 0 };
});

route(catalogue, {
  method: 'get', path: '/search/suggest', tag, summary: 'Suggestions while typing', auth: 'public', query: z.object({ q: z.string().max(100) }),
  response: z.object({ products: z.array(ProductCard), links: z.array(z.object({ label: z.string(), kind: z.enum(['category', 'fabric', 'occasion']), slug: z.string() })) }).openapi('Suggestions'),
}, async ({ query }) => {
  const q = query.q.trim();
  if (q.length < 2) return { products: [], links: [] };
  const like = { where: { active: true, name: { contains: q, mode: 'insensitive' } }, take: 3, orderBy: { sortOrder: 'asc' } } as const;
  const [products, c, f, o] = await Promise.all([
    cards({ where: whereProducts({ category: [], fabric: [], occasion: [], colour: [], q }), take: 5, orderBy: [{ featured: 'desc' }] }),
    db.category.findMany(like), db.fabric.findMany(like), db.occasion.findMany(like),
  ]);
  const link = (kind: 'category' | 'fabric' | 'occasion') => (g: { name: string; slug: string }) => ({ label: g.name, kind, slug: g.slug });
  return { products, links: [...c.map(link('category')), ...f.map(link('fabric')), ...o.map(link('occasion'))] };
});

route(catalogue, {
  method: 'post', path: '/products/by-ids', tag, summary: 'Cards for recently viewed items', auth: 'public', body: z.object({ ids: z.array(Id).max(20) }), response: z.array(ProductCard),
}, async ({ body }) => {
  const found = await cards({ where: { id: { in: body.ids }, status: 'PUBLISHED' } });
  return body.ids.flatMap((id) => found.filter((f) => f.id === id));
});

route(catalogue, {
  method: 'get', path: '/products/:slug', tag, summary: 'One product', auth: 'public', params: z.object({ slug: z.string() }), response: ProductDetail,
}, async ({ params }) => {
  const p = await db.product.findFirst({
    where: { slug: params.slug, status: 'PUBLISHED' },
    include: { ...cardInclude, occasions: true, reviews: { where: { status: 'APPROVED' }, orderBy: { createdAt: 'desc' }, include: { user: { select: { name: true } } } } },
  });
  if (!p) throw notFound('This saree');
  const { lowStockThreshold } = await getSetting('inventory');
  const others = await db.product.findMany({ where: { status: 'PUBLISHED', categoryId: p.categoryId, id: { not: p.id } }, include: cardInclude, take: 40, orderBy: { publishedAt: 'desc' } });
  const near = (o: (typeof others)[number]) => (o.fabricId === p.fabricId ? 0 : 1) + Math.abs(o.pricePaise - p.pricePaise) / p.pricePaise;
  return {
    ...p, rating: ratingOf(p.reviews), reviewCount: p.reviews.length,
    reviews: p.reviews.slice(0, 30).map((r) => ({ ...r, name: r.user.name.split(' ')[0] || 'Customer' })),
    images: p.images.map((i) => ({ ...i, alt: i.alt || p.name })),
    variants: p.variants.map((v) => ({ ...v, lowStock: v.stock > 0 && v.stock <= (v.lowStockThreshold ?? lowStockThreshold) })),
    related: others.sort((a, b) => near(a) - near(b)).slice(0, 8).map(toCard),
  };
});

route(catalogue, {
  method: 'get', path: '/delivery/:pincode', tag, summary: 'Delivery check for a PIN code', auth: 'public', params: z.object({ pincode }), response: Delivery,
}, ({ params }) => deliveryFor(params.pincode));

route(catalogue, {
  method: 'post', path: '/stock-alerts', tag, summary: 'Ask to be told when an item is back', auth: 'public', before: [formLimiter], body: z.object({ variantId: Id, contact: identifier }), response: Ok,
}, async ({ body }) => {
  const v = await db.variant.findFirst({ where: { id: body.variantId, active: true, product: { status: 'PUBLISHED' } } });
  if (!v) throw notFound('This item');
  if (v.stock > 0) throw badRequest('Good news: this item is in stock now.', 'in_stock');
  await db.stockAlert.upsert({
    where: { variantId_contact: { variantId: v.id, contact: body.contact } }, create: { variantId: v.id, contact: body.contact }, update: { notifiedAt: null },
  });
  return ok;
});

route(catalogue, {
  method: 'post', path: '/newsletter', tag: 'Site', summary: 'Join the newsletter', auth: 'public', before: [formLimiter], body: z.object({ email }), response: Ok,
}, async ({ body }) => {
  try {
    await db.newsletterSubscriber.create({ data: { email: body.email } });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
  }
  return ok;
});
