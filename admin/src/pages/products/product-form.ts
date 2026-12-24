import { z } from 'zod';
import type { Product, ProductInput } from '@/api/types';
import { FAMILIES } from './colours';

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);
const optionalNumber = (min: number, max: number) => z.number().int().min(min, `Enter ${min} or more.`).max(max, `Enter ${max} or less.`).nullable();
const price = (message: string) => z.number(message).int().min(100, message).max(1_000_000_000, 'This is too high.').nullable().refine((v) => v !== null, message);

const Variant = z.object({
  id: z.string().optional(),
  sku: text(60),
  colour: text(40).min(1, 'Name the colour.'),
  colourFamily: z.enum(FAMILIES),
  colourHex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a code like #72070F.'),
  size: text(30).min(1, 'Enter a size.'),
  stitching: z.enum(['NOT_APPLICABLE', 'UNSTITCHED', 'STITCHED']),
  stock: z.number('Enter 0 or more.').int().min(0).max(100_000, 'Enter 1,00,000 or less.').nullable(),
  // Not edited here, but sent back so that saving a product keeps them.
  lowStockThreshold: z.number().nullable(),
  active: z.boolean(),
});

export const ProductSchema = z.object({
  name: text(140).min(1, 'Enter a name.'),
  slug: z.string().trim().max(100).regex(/^$|^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use small letters, numbers and hyphens.'),
  description: text(6000),
  categoryId: z.string().min(1, 'Choose a category.'),
  fabricId: z.string().min(1, 'Choose a fabric.'),
  occasionIds: z.array(z.string()),
  pricePaise: price('Enter a selling price of ₹1 or more.'),
  mrpPaise: price('Enter the MRP.'),
  costPaise: z.number().int().min(0).nullable(),
  workType: text(120), washCare: text(400), lengthCm: optionalNumber(50, 2000),
  blouseIncluded: z.boolean(), blouseLengthCm: optionalNumber(10, 300), blouseNote: text(200),
  videoUrl: z.string().nullable(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  featured: z.boolean(), newArrival: z.boolean(), trending: z.boolean(),
  metaTitle: text(120), metaDescription: text(300),
  images: z.array(z.object({ url: z.string(), alt: text(200), colour: z.string().nullable() })).max(20, 'Use up to 20 photos.'),
  variants: z.array(Variant).min(1, 'Add at least one colour.').max(80, 'Use up to 80 rows.'),
}).superRefine((p, ctx) => {
  if (p.pricePaise && p.mrpPaise && p.mrpPaise < p.pricePaise) ctx.addIssue({ code: 'custom', path: ['mrpPaise'], message: 'MRP cannot be lower than the selling price.' });
  if (p.status === 'PUBLISHED' && !p.images.length) ctx.addIssue({ code: 'custom', path: ['images'], message: 'Add at least one photo before publishing.' });
  const seen = new Set<string>();
  p.variants.forEach((v, i) => {
    const key = `${v.colour.toLowerCase()}|${v.size.toLowerCase()}|${v.stitching}`;
    if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['variants', i, 'size'], message: 'Another row has the same colour and size.' });
    seen.add(key);
  });
});
export type ProductForm = z.input<typeof ProductSchema>;
export type VariantForm = ProductForm['variants'][number];

export const newVariant = (from: Partial<VariantForm> = {}): VariantForm => ({
  sku: '', colour: '', colourFamily: 'Red', colourHex: '#B3202A', size: 'Free size', stitching: 'NOT_APPLICABLE', stock: 0, lowStockThreshold: null, active: true, ...from,
});
export const BLANK: ProductForm = {
  name: '', slug: '', description: '', categoryId: '', fabricId: '', occasionIds: [], pricePaise: null, mrpPaise: null, costPaise: null, workType: '', washCare: '', lengthCm: null,
  blouseIncluded: false, blouseLengthCm: null, blouseNote: '', videoUrl: null, status: 'DRAFT', featured: false, newArrival: false, trending: false, metaTitle: '', metaDescription: '', images: [], variants: [newVariant()],
};

/** Extra server fields such as isSample are dropped again by ProductSchema on save. */
export const toForm = (p: Product): ProductForm => ({
  ...p, costPaise: p.costPaise || null,
  images: p.images.map(({ url, alt, colour }) => ({ url, alt, colour })),
  variants: p.variants.map((v) => ({ ...v, colourFamily: FAMILIES.find((f) => f === v.colourFamily) ?? 'Multicolour' })),
});

export function toInput(p: z.output<typeof ProductSchema>): ProductInput {
  const colours = new Set(p.variants.map((v) => v.colour));
  const { slug, ...rest } = p;
  return {
    ...rest, ...(slug && { slug }),
    pricePaise: p.pricePaise ?? 0, mrpPaise: p.mrpPaise ?? 0, costPaise: p.costPaise ?? 0,
    images: p.images.map((i) => ({ ...i, colour: i.colour && colours.has(i.colour.trim()) ? i.colour.trim() : null })),
    variants: p.variants.map(({ id, sku, stock, ...v }) => ({ ...v, ...(id && { id }), ...(sku && { sku }), stock: stock ?? 0 })),
  };
}
