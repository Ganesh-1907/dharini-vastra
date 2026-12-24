import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { db, isUniqueViolation, type Prisma, type Tx } from '../db.js';
import { adjustStock } from '../data/stock.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { slugify } from '../lib/format.js';
import type { z } from '../lib/route.js';
import { type AdminProduct, COLOUR_FAMILIES, ProductInput } from '../schemas/catalogue.js';
import { notifyBackInStock } from './notify.js';

type Input = z.output<typeof ProductInput>;
export const adminProductInclude = { images: { orderBy: { sortOrder: 'asc' } }, variants: { orderBy: { sortOrder: 'asc' } }, occasions: { select: { id: true } } } satisfies Prisma.ProductInclude;
type Row = Prisma.ProductGetPayload<{ include: typeof adminProductInclude }>;
export const toAdminProduct = (p: Row): z.input<typeof AdminProduct> => ({ ...p, occasionIds: p.occasions.map((o) => o.id) });

export async function uniqueSlug(tx: Tx, name: string, exceptId?: string): Promise<string> {
  const base = slugify(name);
  const taken = new Set((await tx.product.findMany({ where: { slug: { startsWith: base }, ...(exceptId && { id: { not: exceptId } }) }, select: { slug: true } })).map((p) => p.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}
async function newSku(tx: Tx, p: { name: string }, v: { colour: string; size: string }): Promise<string> {
  const part = (s: string, n: number) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, n);
  const base = `DV-${part(p.name, 5)}-${part(v.colour, 4)}${/free/i.test(v.size) ? '' : `-${part(v.size, 4)}`}`;
  const taken = new Set((await tx.variant.findMany({ where: { sku: { startsWith: base } }, select: { sku: true } })).map((x) => x.sku));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

export async function saveProductIn(tx: Tx, input: Input, adminId: string, id?: string, reason: 'INITIAL' | 'IMPORT' = 'INITIAL', isSample = false): Promise<string> {
  const { variants, images, occasionIds, slug, ...fields } = input;
  if (input.status === 'PUBLISHED' && !images.length) throw badRequest('Add at least one photo before publishing.', 'photo_required', { images: 'Add at least one photo before publishing.' });
  const before = id ? await tx.product.findUnique({ where: { id }, include: { variants: true } }) : null;
  if (id && !before) throw notFound('This product');
  const data = {
    ...fields, slug: slug && slug !== before?.slug ? await uniqueSlug(tx, slug, id) : before?.slug ?? (await uniqueSlug(tx, input.name)),
    publishedAt: input.status === 'PUBLISHED' ? before?.publishedAt ?? new Date() : before?.publishedAt ?? null,
    // Unmarking gives up the place, so a product marked again starts at the front.
    ...(!input.featured && { featuredOrder: 0 }), ...(!input.newArrival && { newArrivalOrder: 0 }), ...(!input.trending && { trendingOrder: 0 }),
  };
  const occasions = occasionIds.map((o) => ({ id: o }));
  const product = before
    ? await tx.product.update({ where: { id: before.id }, data: { ...data, occasions: { set: occasions } } })
    : await tx.product.create({ data: { ...data, isSample, occasions: { connect: occasions } } });
  await tx.productImage.deleteMany({ where: { productId: product.id } });
  await tx.productImage.createMany({ data: images.map((i, sortOrder) => ({ ...i, sortOrder, productId: product.id })) });

  const keep = new Set(variants.flatMap((v) => (v.id ? [v.id] : [])));
  for (const old of before?.variants ?? []) {
    if (keep.has(old.id)) continue;
    // Past orders point at this row, so it is switched off instead of removed.
    const sold = await tx.orderItem.count({ where: { variantId: old.id } });
    if (!sold) { await tx.variant.delete({ where: { id: old.id } }); continue; }
    if (old.stock) await adjustStock(tx, old.id, -old.stock, { reason: 'ADJUSTMENT', note: 'Colour or size removed', adminId });
    await tx.variant.update({ where: { id: old.id }, data: { active: false } });
  }
  for (const [sortOrder, v] of variants.entries()) {
    const { id: variantId, stock, sku, ...rest } = v;
    if (variantId) {
      if (!before?.variants.some((x) => x.id === variantId)) throw badRequest('One of the colours belongs to another product.');
      await tx.variant.update({ where: { id: variantId }, data: { ...rest, sortOrder, ...(sku && { sku }) } });
    } else {
      const same = await tx.variant.findUnique({ where: { productId_colour_size_stitching: { productId: product.id, colour: v.colour, size: v.size, stitching: v.stitching } } });
      const saved = same
        ? await tx.variant.update({ where: { id: same.id }, data: { ...rest, sortOrder } })
        : await tx.variant.create({ data: { ...rest, sortOrder, productId: product.id, sku: sku || (await newSku(tx, input, v)) } });
      if (stock) await adjustStock(tx, saved.id, stock, { reason, note: reason === 'IMPORT' ? 'CSV import' : 'Opening stock', adminId });
    }
  }
  return product.id;
}
export async function saveProduct(input: Input, adminId: string, id?: string): Promise<string> {
  try {
    return await db.$transaction((tx) => saveProductIn(tx, input, adminId, id));
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('That SKU is already used by another item.', 'sku_taken');
    throw e;
  }
}

/** Products with orders are archived so old orders stay readable. */
export async function removeProducts(ids: string[]) {
  let deleted = 0;
  let archived = 0;
  for (const id of ids) {
    const sold = await db.orderItem.count({ where: { productId: id } });
    if (sold) { await db.product.update({ where: { id }, data: { status: 'ARCHIVED', featured: false, newArrival: false, trending: false } }); archived++; }
    else { await db.product.delete({ where: { id } }); deleted++; }
  }
  return { deleted, archived };
}

export async function duplicateProduct(id: string, adminId: string) {
  const p = await db.product.findUnique({ where: { id }, include: adminProductInclude });
  if (!p) throw notFound('This product');
  const input = ProductInput.parse({
    ...toAdminProduct(p), name: `${p.name} copy`.slice(0, 140), slug: undefined, status: 'DRAFT', featured: false, newArrival: false, trending: false,
    variants: p.variants.map((v) => ({ ...v, id: undefined, sku: undefined, stock: 0 })),
  });
  return saveProduct(input, adminId);
}

export async function changeStock(variantId: string, change: { delta?: number; setTo?: number }, note: string, adminId: string) {
  const balance = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ stock: number }[]>`SELECT "stock" FROM "Variant" WHERE "id" = ${variantId}::uuid FOR UPDATE`;
    if (!rows[0]) throw notFound('This item');
    const delta = change.setTo === undefined ? change.delta ?? 0 : change.setTo - rows[0].stock;
    if (!delta) return { before: rows[0].stock, after: rows[0].stock };
    const after = await adjustStock(tx, variantId, delta, { reason: 'ADJUSTMENT', note, adminId });
    if (after === null) throw badRequest(`Only ${rows[0].stock} in stock, so you cannot remove ${-delta}.`, 'not_enough');
    return { before: rows[0].stock, after };
  });
  if (balance.before === 0 && balance.after > 0) await notifyBackInStock(variantId);
  return balance.after;
}

// CSV: one line per colour and size. Lines with the same handle are one product.
const COLUMNS = ['handle', 'name', 'description', 'category', 'fabric', 'occasions', 'price', 'mrp', 'cost', 'work_type', 'wash_care', 'length_cm', 'blouse_included', 'blouse_length_cm', 'blouse_note', 'status', 'featured', 'new_arrival', 'trending', 'sku', 'colour', 'colour_family', 'colour_hex', 'size', 'stitching', 'quantity', 'images'] as const;
type CsvRow = Record<(typeof COLUMNS)[number], string>;
/** Stops a spreadsheet from running text such as =HYPERLINK(...) as a formula. */
export const safeCell = (v: unknown) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
export const toCsv = (columns: readonly string[], rows: Record<string, unknown>[]) =>
  '\uFEFF' + stringify(rows.map((r) => Object.fromEntries(columns.map((c) => [c, safeCell(r[c] ?? '')]))), { header: true, columns: [...columns] });

export async function exportProducts() {
  const all = await db.product.findMany({ where: { status: { not: 'ARCHIVED' } }, include: { ...adminProductInclude, occasions: true, category: true, fabric: true }, orderBy: { createdAt: 'asc' } });
  return toCsv(COLUMNS, all.flatMap((p) => p.variants.filter((v) => v.active).map((v) => ({
    handle: p.slug, name: p.name, description: p.description, category: p.category.slug, fabric: p.fabric.slug, occasions: p.occasions.map((o) => o.slug).join('|'),
    price: p.pricePaise / 100, mrp: p.mrpPaise / 100, cost: p.costPaise / 100, work_type: p.workType, wash_care: p.washCare, length_cm: p.lengthCm ?? '', blouse_included: p.blouseIncluded ? 'yes' : 'no',
    blouse_length_cm: p.blouseLengthCm ?? '', blouse_note: p.blouseNote, status: p.status.toLowerCase(), featured: p.featured ? 'yes' : 'no', new_arrival: p.newArrival ? 'yes' : 'no', trending: p.trending ? 'yes' : 'no',
    sku: v.sku, colour: v.colour, colour_family: v.colourFamily, colour_hex: v.colourHex, size: v.size, stitching: v.stitching.toLowerCase(), quantity: v.stock, images: p.images.map((i) => i.url).join('|'),
  }))));
}

export async function importProducts(file: Buffer, adminId: string) {
  let rows: CsvRow[];
  try {
    rows = parse(file, { columns: (h: string[]) => h.map((c) => c.trim().toLowerCase()), bom: true, trim: true, skip_empty_lines: true, relax_column_count: true });
  } catch (e) {
    throw badRequest(`The file could not be read as CSV. ${e instanceof Error ? e.message : ''}`, 'bad_csv');
  }
  if (!rows.length) throw badRequest('The file has no products.', 'bad_csv');
  if (rows.length > 2000) throw badRequest('Import up to 2,000 lines at a time.', 'bad_csv');
  const missing = ['handle', 'name', 'category', 'fabric', 'price', 'mrp', 'colour', 'quantity'].filter((c) => !(c in rows[0]!));
  if (missing.length) throw badRequest(`These columns are missing: ${missing.join(', ')}.`, 'bad_csv');
  const [categories, fabrics, occasions] = await Promise.all([db.category.findMany(), db.fabric.findMany(), db.occasion.findMany()]);
  const errors: { line: number; message: string }[] = [];
  const find = <T extends { slug: string; name: string }>(list: T[], v: string) => list.find((x) => x.slug === v.toLowerCase() || x.name.toLowerCase() === v.toLowerCase());
  const yes = (v?: string) => /^(yes|true|1)$/i.test(v ?? '');
  const num = (v?: string) => (v ? Number(v.replace(/[₹,\s]/g, '')) : NaN);
  const plain = (v?: string) => (v ?? '').replace(/^'(?=[=+\-@])/, '');
  const groups = new Map<string, { line: number; row: CsvRow }[]>();
  rows.forEach((row, i) => { const k = slugify(row.handle || row.name); groups.set(k, [...(groups.get(k) ?? []), { line: i + 2, row }]); });
  const ready: { handle: string; input: Input }[] = [];
  for (const [handle, lines] of groups) {
    const { row: r, line } = lines[0]!;
    const category = find(categories, r.category);
    const fabric = find(fabrics, r.fabric);
    if (!category) errors.push({ line, message: `Category "${r.category}" does not exist.` });
    if (!fabric) errors.push({ line, message: `Fabric "${r.fabric}" does not exist.` });
    const occ = (r.occasions ?? '').split('|').filter(Boolean).map((o) => find(occasions, o.trim()) ?? o);
    for (const o of occ) if (typeof o === 'string') errors.push({ line, message: `Occasion "${o}" does not exist.` });
    const parsed = ProductInput.safeParse({
      name: plain(r.name), description: plain(r.description), categoryId: category?.id, fabricId: fabric?.id, occasionIds: occ.flatMap((o) => (typeof o === 'string' ? [] : [o.id])),
      pricePaise: Math.round(num(r.price) * 100), mrpPaise: Math.round(num(r.mrp) * 100), costPaise: r.cost ? Math.round(num(r.cost) * 100) : 0, workType: plain(r.work_type), washCare: plain(r.wash_care),
      lengthCm: r.length_cm ? num(r.length_cm) : null, blouseIncluded: yes(r.blouse_included), blouseLengthCm: r.blouse_length_cm ? num(r.blouse_length_cm) : null, blouseNote: plain(r.blouse_note),
      status: (r.status || 'draft').toUpperCase(), featured: yes(r.featured), newArrival: yes(r.new_arrival), trending: yes(r.trending), images: (r.images ?? '').split('|').filter(Boolean).map((url) => ({ url })),
      variants: lines.map(({ row: v }) => ({
        sku: v.sku || undefined, colour: plain(v.colour), colourFamily: COLOUR_FAMILIES.find((f) => f.toLowerCase() === (v.colour_family || v.colour).toLowerCase()) ?? 'Multicolour',
        colourHex: v.colour_hex || '#8A6A5C', size: v.size || 'Free size', stitching: (v.stitching || 'not_applicable').toUpperCase().replace(/\s/g, '_'), stock: num(v.quantity),
      })),
    });
    if (parsed.success) ready.push({ handle, input: parsed.data });
    else for (const i of parsed.error.issues) {
      if (['categoryId', 'fabricId'].includes(String(i.path[0]))) continue;
      errors.push({ line: i.path[0] === 'variants' && typeof i.path[1] === 'number' ? lines[i.path[1]]!.line : line, message: `${i.path.filter((p) => typeof p === 'string').join(' ')}: ${i.message}` });
    }
  }
  if (errors.length) return { created: 0, updated: 0, errors: errors.slice(0, 50) };
  let created = 0;
  let updated = 0;
  try {
    await db.$transaction(async (tx) => {
      for (const { handle, input } of ready) {
        const old = await tx.product.findUnique({ where: { slug: handle }, include: { variants: true } });
        if (old) {
          // Match by colour and size, and set the counted quantity through the stock history.
          const variants = input.variants.map((v) => ({ ...v, id: old.variants.find((o) => o.sku === v.sku || (o.colour === v.colour && o.size === v.size && o.stitching === v.stitching))?.id }));
          await saveProductIn(tx, { ...input, variants: [...variants, ...old.variants.filter((o) => o.active && !variants.some((v) => v.id === o.id)).map((o) => ({ ...o, colourFamily: o.colourFamily as (typeof COLOUR_FAMILIES)[number] }))] }, adminId, old.id, 'IMPORT');
          for (const v of variants) {
            const was = old.variants.find((o) => o.id === v.id);
            if (was && was.stock !== v.stock) await adjustStock(tx, was.id, v.stock - was.stock, { reason: 'IMPORT', note: 'CSV import', adminId });
          }
          updated++;
        } else {
          await saveProductIn(tx, { ...input, slug: handle }, adminId, undefined, 'IMPORT');
          created++;
        }
      }
    }, { timeout: 120_000 });
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('A SKU in the file is already used by another product. Nothing was imported.', 'sku_taken');
    throw e;
  }
  return { created, updated, errors: [] };
}
