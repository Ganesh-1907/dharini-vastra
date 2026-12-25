import { ProductStatus, StockReason, Stitching } from '../db.js';
import { z } from '../lib/route.js';
import { Id, optionalText, Paise, text, When } from './common.js';

export const COLOUR_FAMILIES = ['Red', 'Maroon', 'Pink', 'Orange', 'Yellow', 'Gold', 'Green', 'Blue', 'Purple', 'Brown', 'Black', 'White', 'Grey', 'Multicolour'] as const;
export const stitching = z.enum(Stitching);
const slug = z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use small letters, numbers and hyphens.').max(100);
/** Stored pictures and the site's own bundled ones; nothing hotlinked or scripted. */
export const mediaUrl = z.string().max(500).regex(/^(\/media\/|\/images\/|https:\/\/)[\w\-./{}:%]+$/, 'Upload a file first.');

export const Group = z.object({
  id: Id, slug: z.string(), name: z.string(), description: z.string(), image: z.string().nullable(), sortOrder: z.number(), active: z.boolean(),
}).openapi('Group');
export const GroupInput = z.object({
  name: text(60), slug: slug.optional(), description: optionalText(600), image: mediaUrl.nullable().default(null),
  sortOrder: z.number().int().min(0).max(999).default(0), active: z.boolean().default(true),
}).openapi('GroupInput');

export const ProductCard = z.object({
  id: Id, slug: z.string(), name: z.string(), category: z.string(), fabric: z.string(), pricePaise: Paise, mrpPaise: Paise,
  images: z.array(z.object({ url: z.string(), alt: z.string() })), colours: z.array(z.object({ name: z.string(), hex: z.string() })),
  /** Filled when there is only one choice, so a card can add it to the cart directly. */
  variantId: Id.nullable(), stock: z.number(), isSample: z.boolean(), newArrival: z.boolean(), rating: z.number().nullable(), reviewCount: z.number(),
}).openapi('ProductCard');

export const PublicVariant = z.object({
  id: Id, sku: z.string(), colour: z.string(), colourHex: z.string(), size: z.string(), stitching, stock: z.number(), lowStock: z.boolean(),
}).openapi('PublicVariant');
export const PublicReview = z.object({ id: Id, name: z.string(), rating: z.number(), title: z.string(), body: z.string(), createdAt: When }).openapi('PublicReview');
export const ProductDetail = z.object({
  id: Id, slug: z.string(), name: z.string(), description: z.string(), category: Group, fabric: Group, occasions: z.array(Group),
  pricePaise: Paise, mrpPaise: Paise, workType: z.string(), washCare: z.string(), lengthCm: z.number().nullable(),
  blouseIncluded: z.boolean(), blouseLengthCm: z.number().nullable(), blouseNote: z.string(), videoUrl: z.string().nullable(),
  images: z.array(z.object({ url: z.string(), alt: z.string(), colour: z.string().nullable() })), variants: z.array(PublicVariant),
  isSample: z.boolean(), rating: z.number().nullable(), reviewCount: z.number(), reviews: z.array(PublicReview),
  metaTitle: z.string(), metaDescription: z.string(), related: z.array(ProductCard),
}).openapi('ProductDetail');

export const VariantInput = z.object({
  id: Id.optional(), sku: z.string().trim().max(60).optional(), colour: text(40, 'Name the colour.'), colourFamily: z.enum(COLOUR_FAMILIES),
  colourHex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Pick a colour.'), size: text(30, 'Enter a size.').default('Free size'),
  stitching: stitching.default('NOT_APPLICABLE'), stock: z.number().int().min(0).max(100_000).default(0),
  lowStockThreshold: z.number().int().min(0).max(1000).nullable().default(null), active: z.boolean().default(true),
}).openapi('VariantInput');
export const ProductInput = z.object({
  name: text(140, 'Enter a name.'), slug: slug.optional(), description: optionalText(6000), categoryId: Id, fabricId: Id, occasionIds: z.array(Id).default([]),
  pricePaise: z.number().int().min(100, 'Enter a selling price.').max(1_000_000_000), mrpPaise: z.number().int().min(100, 'Enter the MRP.').max(1_000_000_000),
  costPaise: z.number().int().min(0).default(0), workType: optionalText(120), washCare: optionalText(400),
  lengthCm: z.number().int().min(50).max(2000).nullable().default(null), blouseIncluded: z.boolean().default(false),
  blouseLengthCm: z.number().int().min(10).max(300).nullable().default(null), blouseNote: optionalText(200), videoUrl: mediaUrl.nullable().default(null),
  status: z.enum(ProductStatus).default('DRAFT'), featured: z.boolean().default(false), newArrival: z.boolean().default(false), trending: z.boolean().default(false),
  metaTitle: optionalText(120), metaDescription: optionalText(300),
  images: z.array(z.object({ url: mediaUrl, alt: optionalText(200), colour: z.string().nullable().default(null) })).max(20).default([]),
  variants: z.array(VariantInput).min(1, 'Add at least one colour.').max(80),
}).refine((p) => p.mrpPaise >= p.pricePaise, { path: ['mrpPaise'], message: 'MRP cannot be lower than the selling price.' })
  .refine((p) => new Set(p.variants.map((v) => `${v.colour.toLowerCase()}|${v.size.toLowerCase()}|${v.stitching}`)).size === p.variants.length, { path: ['variants'], message: 'Two rows have the same colour and size.' })
  .openapi('ProductInput');

export const AdminVariant = PublicVariant.omit({ lowStock: true }).extend({ colourFamily: z.string(), lowStockThreshold: z.number().nullable(), active: z.boolean() }).openapi('AdminVariant');
export const AdminProduct = z.object({
  id: Id, slug: z.string(), name: z.string(), description: z.string(), categoryId: Id, fabricId: Id, occasionIds: z.array(Id),
  pricePaise: Paise, mrpPaise: Paise, costPaise: Paise, workType: z.string(), washCare: z.string(), lengthCm: z.number().nullable(),
  blouseIncluded: z.boolean(), blouseLengthCm: z.number().nullable(), blouseNote: z.string(), videoUrl: z.string().nullable(), status: z.enum(ProductStatus),
  featured: z.boolean(), newArrival: z.boolean(), trending: z.boolean(), isSample: z.boolean(), metaTitle: z.string(), metaDescription: z.string(),
  images: z.array(z.object({ url: z.string(), alt: z.string(), colour: z.string().nullable() })), variants: z.array(AdminVariant),
}).openapi('AdminProduct');
export const AdminProductRow = z.object({
  id: Id, slug: z.string(), name: z.string(), image: z.string().nullable(), category: z.string(), fabric: z.string(), pricePaise: Paise, mrpPaise: Paise,
  stock: z.number(), variantCount: z.number(), status: z.enum(ProductStatus), featured: z.boolean(), newArrival: z.boolean(), trending: z.boolean(), isSample: z.boolean(), updatedAt: When,
}).openapi('AdminProductRow');
export const InventoryRow = z.object({
  variantId: Id, productId: Id, name: z.string(), image: z.string().nullable(), sku: z.string(), colour: z.string(), size: z.string(), stitching,
  stock: z.number(), threshold: z.number(), customThreshold: z.number().nullable(), state: z.enum(['in', 'low', 'out']), waiting: z.number(),
}).openapi('InventoryRow');
export const Movement = z.object({
  id: Id, delta: z.number(), balanceAfter: z.number(), reason: z.enum(StockReason), note: z.string(), orderNumber: z.string().nullable(), adminName: z.string().nullable(), createdAt: When,
}).openapi('StockMovement');
