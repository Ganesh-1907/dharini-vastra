import { db, type Prisma } from '../db.js';
import type { Group, ProductCard } from '../schemas/catalogue.js';
import type { z } from '../lib/route.js';

export const cardInclude = {
  category: true, fabric: true, images: { orderBy: { sortOrder: 'asc' } },
  variants: { where: { active: true }, orderBy: { sortOrder: 'asc' } }, reviews: { where: { status: 'APPROVED' }, select: { rating: true } },
} satisfies Prisma.ProductInclude;
type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

export const ratingOf = (reviews: { rating: number }[]) =>
  reviews.length ? Math.round((reviews.reduce((a, r) => a + r.rating, 0) / reviews.length) * 10) / 10 : null;

export function toCard(p: CardRow): z.input<typeof ProductCard> {
  const colours = [...new Map(p.variants.map((v) => [v.colour, { name: v.colour, hex: v.colourHex }])).values()];
  return {
    id: p.id, slug: p.slug, name: p.name, category: p.category.name, fabric: p.fabric.name, pricePaise: p.pricePaise, mrpPaise: p.mrpPaise,
    images: p.images.slice(0, 2).map((i) => ({ url: i.url, alt: i.alt || p.name })), colours, stock: p.variants.reduce((a, v) => a + v.stock, 0),
    variantId: p.variants.length === 1 ? p.variants[0]!.id : null, isSample: p.isSample, newArrival: p.newArrival, rating: ratingOf(p.reviews), reviewCount: p.reviews.length,
  };
}
export const toGroup = (g: z.input<typeof Group>) => g;

export interface ProductFilter {
  category: string[]; fabric: string[]; occasion: string[]; colour: string[]; minPaise?: number; maxPaise?: number; inStock?: boolean; q?: string; featured?: boolean; newArrival?: boolean; trending?: boolean;
}
export function whereProducts(f: ProductFilter): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [];
  if (f.colour.length || f.inStock) {
    // Colour and availability must hold for the same piece, not for two different ones.
    and.push({ variants: { some: { active: true, ...(f.colour.length && { colourFamily: { in: f.colour } }), ...(f.inStock && { stock: { gt: 0 } }) } } });
  }
  for (const word of (f.q ?? '').toLowerCase().replace(/\bsaris?\b/g, 'saree').split(/\s+/).filter(Boolean).slice(0, 8)) {
    const term = word.length > 4 ? word.replace(/s$/, '') : word;
    const has = { contains: term, mode: 'insensitive' } as const;
    and.push({
      OR: [{ name: has }, { workType: has }, { fabric: { name: has } }, { category: { name: has } }, { occasions: { some: { name: has } } },
        { variants: { some: { active: true, OR: [{ colour: has }, { colourFamily: has }, { sku: has }] } } }],
    });
  }
  return {
    status: 'PUBLISHED', category: { active: true, ...(f.category.length && { slug: { in: f.category } }) },
    ...(f.fabric.length && { fabric: { slug: { in: f.fabric } } }), ...(f.occasion.length && { occasions: { some: { slug: { in: f.occasion } } } }),
    ...((f.minPaise !== undefined || f.maxPaise !== undefined) && { pricePaise: { gte: f.minPaise, lte: f.maxPaise } }),
    ...(f.featured && { featured: true }), ...(f.newArrival && { newArrival: true }), ...(f.trending && { trending: true }), AND: and,
  };
}
export const cards = async (args: { where: Prisma.ProductWhereInput; orderBy?: Prisma.ProductOrderByWithRelationInput[]; skip?: number; take?: number }) =>
  (await db.product.findMany({ ...args, include: cardInclude })).map(toCard);

/** The home page sections the owner fills by hand: each is a mark on the product and a place in the row. */
export const SHELVES = {
  'new-arrivals': { mark: 'newArrival', place: 'newArrivalOrder' }, trending: { mark: 'trending', place: 'trendingOrder' }, collection: { mark: 'featured', place: 'featuredOrder' },
} as const;
export type ShelfKey = keyof typeof SHELVES;
export const shelfOrder = (key: ShelfKey): Prisma.ProductOrderByWithRelationInput[] => [{ [SHELVES[key].place]: 'asc' }, { publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }];
export const shelfCards = (key: ShelfKey) =>
  cards({ where: whereProducts({ category: [], fabric: [], occasion: [], colour: [], [SHELVES[key].mark]: true }), orderBy: shelfOrder(key), take: 8 });

/** Best sellers come only from real orders, and stay hidden until there are enough of them. */
export async function bestSellers(minOrders: number) {
  const real = { checkoutState: 'COMPLETE', status: { notIn: ['CANCELLED', 'REFUNDED'] }, paymentMethod: { not: 'NONE' } } satisfies Prisma.OrderWhereInput;
  if ((await db.order.count({ where: real })) < minOrders) return [];
  const top = await db.orderItem.groupBy({ by: ['productId'], where: { order: real, productId: { not: null } }, _sum: { quantity: true }, orderBy: { _sum: { quantity: 'desc' } }, take: 8 });
  const found = await cards({ where: { id: { in: top.map((t) => t.productId!) }, status: 'PUBLISHED' } });
  return top.flatMap((t) => found.filter((f) => f.id === t.productId));
}
