import { Router } from 'express';
import { db, isUniqueViolation, ProductStatus, type Prisma } from '../db.js';
import { shelfOrder, SHELVES, type ShelfKey } from '../data/products.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { slugify } from '../lib/format.js';
import { fileRoute, route, z } from '../lib/route.js';
import { AdminProduct, AdminProductRow, Group, GroupInput, InventoryRow, Movement, ProductInput } from '../schemas/catalogue.js';
import { flag, Id, IdParams, Ok, ok, paged, PageQuery, slice, text } from '../schemas/common.js';
import { audit } from '../services/audit.js';
import { saveImage, saveVideo, uploadCsv, uploadImages, uploadVideo } from '../services/media.js';
import { adminProductInclude, changeStock, duplicateProduct, exportProducts, importProducts, removeProducts, saveProduct, toAdminProduct } from '../services/products.js';
import { getSetting } from '../services/settings.js';

export const adminProducts = Router();
const tag = 'Admin products';
const rowInclude = { category: true, fabric: true, images: { orderBy: { sortOrder: 'asc' }, take: 1 }, variants: { where: { active: true } } } satisfies Prisma.ProductInclude;
const toRow = (p: Prisma.ProductGetPayload<{ include: typeof rowInclude }>) => ({
  ...p, category: p.category.name, fabric: p.fabric.name, image: p.images[0]?.url ?? null, stock: p.variants.reduce((a, v) => a + v.stock, 0), variantCount: p.variants.length,
});
const get = async (id: string) => {
  const p = await db.product.findUnique({ where: { id }, include: { ...adminProductInclude, variants: { where: { active: true }, orderBy: { sortOrder: 'asc' } } } });
  if (!p) throw notFound('This product');
  return toAdminProduct(p);
};

route(adminProducts, {
  method: 'get', path: '/admin/products', tag, summary: 'List products', auth: 'staff',
  query: PageQuery.extend({ q: z.string().max(100).optional(), status: z.enum(ProductStatus).optional(), category: Id.optional(), sample: flag }), response: paged(AdminProductRow).extend({ sampleCount: z.number() }).openapi('AdminProductPage'),
}, async ({ query: q }) => {
  const has = { contains: q.q?.trim() ?? '', mode: 'insensitive' } as const;
  const where: Prisma.ProductWhereInput = {
    status: q.status ?? { not: 'ARCHIVED' }, ...(q.category && { categoryId: q.category }), ...(q.sample !== undefined && { isSample: q.sample }),
    ...(q.q && { OR: [{ name: has }, { variants: { some: { sku: has } } }, { fabric: { name: has } }] }),
  };
  const [rows, total, sampleCount] = await Promise.all([
    db.product.findMany({ where, include: rowInclude, orderBy: { updatedAt: 'desc' }, ...slice(q) }),
    db.product.count({ where }), db.product.count({ where: { isSample: true, status: { not: 'ARCHIVED' } } }),
  ]);
  return { total, sampleCount, page: q.page, pageSize: q.pageSize, items: rows.map(toRow) };
});
fileRoute(adminProducts, { path: '/admin/products/export.csv', tag, summary: 'Download all products as CSV', auth: 'staff', contentType: 'text/csv' }, async () => ({ filename: 'dharini-products.csv', data: await exportProducts() }));
route(adminProducts, {
  method: 'post', path: '/admin/products/import', tag, summary: 'Add or update products from CSV', auth: 'staff', before: [uploadCsv], multipart: true,
  body: z.any().openapi({ type: 'object', properties: { file: { type: 'string', format: 'binary' } } }), response: z.object({ created: z.number(), updated: z.number(), errors: z.array(z.object({ line: z.number(), message: z.string() })) }).openapi('ImportResult'),
}, async ({ admin, req }) => {
  if (!req.file) throw badRequest('Choose a CSV file.');
  const r = await importProducts(req.file.buffer, admin.id);
  if (!r.errors.length) await audit(admin, req, 'Imported products', 'Product', '', { created: r.created, updated: r.updated });
  return r;
});
route(adminProducts, {
  method: 'post', path: '/admin/products/bulk', tag, summary: 'Change many products at once', auth: 'staff',
  body: z.object({ ids: z.array(Id).min(1).max(200), action: z.enum(['publish', 'unpublish', 'feature', 'unfeature', 'new', 'not-new', 'trend', 'untrend', 'delete', 'price-percent']), percent: z.number().min(-90).max(500).optional() }),
  response: z.object({ changed: z.number(), message: z.string() }),
}, async ({ admin, body, req }) => {
  const where = { id: { in: body.ids } };
  let changed: number;
  let message: string;
  if (body.action === 'delete') {
    const r = await removeProducts(body.ids);
    changed = r.deleted + r.archived;
    message = `${r.deleted} deleted${r.archived ? `, ${r.archived} archived because they have orders` : ''}`;
  } else if (body.action === 'price-percent') {
    if (!body.percent) throw badRequest('Enter a percentage.');
    const rows = await db.product.findMany({ where });
    const next = (p: number) => Math.max(100, Math.round((p * (100 + body.percent!)) / 100 / 100) * 100);
    await db.$transaction(rows.map((p) => db.product.update({ where: { id: p.id }, data: { pricePaise: next(p.pricePaise), mrpPaise: Math.max(p.mrpPaise, next(p.pricePaise)) } })));
    changed = rows.length;
    message = `${changed} prices changed`;
  } else {
    if (body.action === 'publish') {
      const bare = await db.product.findFirst({ where: { ...where, images: { none: {} } } });
      if (bare) throw badRequest(`${bare.name} has no photo yet. Add one before publishing.`, 'photo_required');
      await db.product.updateMany({ where: { ...where, publishedAt: null }, data: { publishedAt: new Date() } });
    }
    const data = ({ publish: { status: 'PUBLISHED' }, unpublish: { status: 'DRAFT' }, feature: { featured: true }, unfeature: { featured: false, featuredOrder: 0 }, new: { newArrival: true }, 'not-new': { newArrival: false, newArrivalOrder: 0 }, trend: { trending: true }, untrend: { trending: false, trendingOrder: 0 } } as const)[body.action];
    changed = (await db.product.updateMany({ where, data })).count;
    message = `${changed} products updated`;
  }
  await audit(admin, req, `Bulk ${body.action}`, 'Product', '', { ids: body.ids, percent: body.percent ?? null });
  return { changed, message };
});
route(adminProducts, { method: 'delete', path: '/admin/products/samples', tag, summary: 'Delete every sample product', auth: 'staff', response: z.object({ deleted: z.number(), archived: z.number() }) }, async ({ admin, req }) => {
  const samples = await db.product.findMany({ where: { isSample: true, status: { not: 'ARCHIVED' } }, select: { id: true } });
  const r = await removeProducts(samples.map((s) => s.id));
  await audit(admin, req, 'Deleted sample products', 'Product', '', r);
  return r;
});
route(adminProducts, { method: 'post', path: '/admin/products', tag, summary: 'Add a product', auth: 'staff', body: ProductInput, response: AdminProduct }, async ({ admin, body, req }) => {
  const id = await saveProduct(body, admin.id);
  await audit(admin, req, 'Added product', 'Product', id, { name: body.name });
  return get(id);
});
route(adminProducts, { method: 'get', path: '/admin/products/:id', tag, summary: 'One product', auth: 'staff', params: IdParams, response: AdminProduct }, ({ params }) => get(params.id));
route(adminProducts, { method: 'put', path: '/admin/products/:id', tag, summary: 'Save a product', auth: 'staff', params: IdParams, body: ProductInput, response: AdminProduct }, async ({ admin, params, body, req }) => {
  await saveProduct(body, admin.id, params.id);
  await audit(admin, req, 'Changed product', 'Product', params.id, { name: body.name, pricePaise: body.pricePaise, status: body.status });
  return get(params.id);
});
route(adminProducts, { method: 'post', path: '/admin/products/:id/duplicate', tag, summary: 'Copy a product as a draft', auth: 'staff', params: IdParams, response: AdminProduct }, async ({ admin, params, req }) => {
  const id = await duplicateProduct(params.id, admin.id);
  await audit(admin, req, 'Duplicated product', 'Product', id, { from: params.id });
  return get(id);
});
route(adminProducts, { method: 'delete', path: '/admin/products/:id', tag, summary: 'Delete, or archive if it has orders', auth: 'staff', params: IdParams, response: z.object({ deleted: z.number(), archived: z.number() }) }, async ({ admin, params, req }) => {
  const p = await get(params.id);
  const r = await removeProducts([params.id]);
  await audit(admin, req, r.archived ? 'Archived product' : 'Deleted product', 'Product', params.id, { name: p.name });
  return r;
});

// Home page sections
const ShelfParams = z.object({ shelf: z.enum(Object.keys(SHELVES) as [ShelfKey, ...ShelfKey[]]) });
const shelf = async (key: ShelfKey) => (await db.product.findMany({ where: { [SHELVES[key].mark]: true, status: { not: 'ARCHIVED' } }, include: rowInclude, orderBy: shelfOrder(key) })).map(toRow);
route(adminProducts, { method: 'get', path: '/admin/home/:shelf', tag, summary: 'Products in one home page section, in order', auth: 'staff', params: ShelfParams, response: z.array(AdminProductRow) }, ({ params }) => shelf(params.shelf));
route(adminProducts, {
  method: 'put', path: '/admin/home/:shelf', tag, summary: 'Choose and order the products in one home page section', auth: 'staff', params: ShelfParams,
  body: z.object({ ids: z.array(Id).max(60, 'Choose up to 60 products.') }), response: z.array(AdminProductRow),
}, async ({ admin, params, body, req }) => {
  const { mark, place } = SHELVES[params.shelf];
  const ids = [...new Set(body.ids)];
  if ((await db.product.count({ where: { id: { in: ids }, status: { not: 'ARCHIVED' } } })) !== ids.length) throw notFound('One of these products');
  await db.$transaction([
    db.product.updateMany({ where: { [mark]: true, id: { notIn: ids } }, data: { [mark]: false, [place]: 0 } }),
    ...ids.map((id, i) => db.product.updateMany({ where: { id }, data: { [mark]: true, [place]: i + 1 } })),
  ]);
  await audit(admin, req, `Changed the ${params.shelf} section`, 'Product', '', { ids });
  return shelf(params.shelf);
});

// Uploads
route(adminProducts, {
  method: 'post', path: '/admin/uploads/images', tag: 'Uploads', summary: 'Upload photos', auth: 'staff', before: [uploadImages], multipart: true,
  body: z.any().openapi({ type: 'object', properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } } }), response: z.object({ urls: z.array(z.string()) }),
}, async ({ req }) => {
  const files = (req.files ?? []) as Express.Multer.File[];
  if (!files.length) throw badRequest('Choose at least one photo.');
  const urls: string[] = [];
  for (const f of files) urls.push(await saveImage(f.buffer, 'uploads'));
  return { urls };
});
route(adminProducts, {
  method: 'post', path: '/admin/uploads/video', tag: 'Uploads', summary: 'Upload a video', auth: 'staff', before: [uploadVideo], multipart: true,
  body: z.any().openapi({ type: 'object', properties: { file: { type: 'string', format: 'binary' } } }), response: z.object({ url: z.string() }),
}, async ({ req }) => {
  if (!req.file) throw badRequest('Choose a video.');
  return { url: await saveVideo(req.file.buffer) };
});

// Inventory
route(adminProducts, {
  method: 'get', path: '/admin/inventory', tag: 'Inventory', summary: 'Stock levels', auth: 'staff', query: PageQuery.extend({ q: z.string().max(100).optional(), state: z.enum(['in', 'low', 'out']).optional() }),
  response: paged(InventoryRow).extend({ counts: z.object({ in: z.number(), low: z.number(), out: z.number() }) }).openapi('InventoryPage'),
}, async ({ query: q }) => {
  const { lowStockThreshold } = await getSetting('inventory');
  const has = { contains: q.q?.trim() ?? '', mode: 'insensitive' } as const;
  const rows = await db.variant.findMany({
    where: { active: true, product: { status: { not: 'ARCHIVED' } }, ...(q.q && { OR: [{ sku: has }, { colour: has }, { product: { name: has } }] }) },
    include: { product: { include: { images: { orderBy: { sortOrder: 'asc' } } } }, _count: { select: { stockAlerts: { where: { notifiedAt: null } } } } }, orderBy: [{ stock: 'asc' }, { sku: 'asc' }],
  });
  const all = rows.map((v) => {
    const threshold = v.lowStockThreshold ?? lowStockThreshold;
    const state = v.stock === 0 ? 'out' as const : v.stock <= threshold ? 'low' as const : 'in' as const;
    return { ...v, variantId: v.id, name: v.product.name, image: (v.product.images.find((i) => i.colour === v.colour) ?? v.product.images[0])?.url ?? null, threshold, customThreshold: v.lowStockThreshold, state, waiting: v._count.stockAlerts };
  });
  const shown = q.state ? all.filter((r) => r.state === q.state) : all;
  const count = (s: string) => all.filter((r) => r.state === s).length;
  const { skip, take } = slice(q);
  return { items: shown.slice(skip, skip + take), total: shown.length, page: q.page, pageSize: q.pageSize, counts: { in: count('in'), low: count('low'), out: count('out') } };
});
route(adminProducts, {
  method: 'post', path: '/admin/inventory/:id/adjust', tag: 'Inventory', summary: 'Add, remove or set stock with a reason', auth: 'staff', params: IdParams,
  body: z.object({ delta: z.number().int().min(-100_000).max(100_000).optional(), setTo: z.number().int().min(0).max(100_000).optional(), reason: text(200, 'Enter a reason.') }).refine((b) => (b.delta === undefined) !== (b.setTo === undefined), 'Enter how many pieces.'), response: z.object({ stock: z.number() }),
}, async ({ admin, params, body, req }) => {
  const stock = await changeStock(params.id, body, body.reason, admin.id);
  await audit(admin, req, 'Adjusted stock', 'Variant', params.id, { ...body, stock });
  return { stock };
});
route(adminProducts, { method: 'patch', path: '/admin/inventory/:id', tag: 'Inventory', summary: 'Set a low-stock level for one item', auth: 'staff', params: IdParams, body: z.object({ lowStockThreshold: z.number().int().min(0).max(1000).nullable() }), response: Ok }, async ({ admin, params, body, req }) => {
  const done = await db.variant.updateMany({ where: { id: params.id }, data: body });
  if (!done.count) throw notFound('This item');
  await audit(admin, req, 'Changed low-stock level', 'Variant', params.id, body);
  return ok;
});
route(adminProducts, { method: 'get', path: '/admin/inventory/:id/movements', tag: 'Inventory', summary: 'Stock history', auth: 'staff', params: IdParams, query: PageQuery, response: paged(Movement).openapi('MovementPage') }, async ({ params, query }) => {
  const where = { variantId: params.id };
  const [rows, total] = await Promise.all([db.stockMovement.findMany({ where, orderBy: { createdAt: 'desc' }, ...slice(query) }), db.stockMovement.count({ where })]);
  const ids = (k: 'orderId' | 'adminId') => [...new Set(rows.flatMap((r) => r[k] ?? []))];
  const [orders, admins] = await Promise.all([db.order.findMany({ where: { id: { in: ids('orderId') } }, select: { id: true, number: true } }), db.admin.findMany({ where: { id: { in: ids('adminId') } }, select: { id: true, name: true } })]);
  return { total, page: query.page, pageSize: query.pageSize, items: rows.map((r) => ({ ...r, orderNumber: orders.find((o) => o.id === r.orderId)?.number ?? null, adminName: admins.find((a) => a.id === r.adminId)?.name ?? null })) };
});

// Categories, fabrics and occasions share one shape
const Kind = z.enum(['categories', 'fabrics', 'occasions']);
type Kind = z.output<typeof Kind>;
const table = (k: Kind) => ({ categories: db.category, fabrics: db.fabric, occasions: db.occasion })[k] as typeof db.category;
const groups = (k: Kind) => table(k).findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
const KindParams = z.object({ kind: Kind });
route(adminProducts, { method: 'get', path: '/admin/groups/:kind', tag: 'Content', summary: 'Categories, fabrics or occasions', auth: 'staff', params: KindParams, response: z.array(Group) }, ({ params }) => groups(params.kind));
route(adminProducts, { method: 'post', path: '/admin/groups/:kind', tag: 'Content', summary: 'Add one', auth: 'owner', params: KindParams, body: GroupInput, response: z.array(Group) }, async ({ admin, params, body, req }) => {
  try {
    const g = await table(params.kind).create({ data: { ...body, slug: body.slug ?? slugify(body.name) } });
    await audit(admin, req, `Added to ${params.kind}`, 'Group', g.id, { name: g.name });
  } catch (e) { throw isUniqueViolation(e) ? conflict('That name is already used.') : e; }
  return groups(params.kind);
});
route(adminProducts, { method: 'put', path: '/admin/groups/:kind/:id', tag: 'Content', summary: 'Change one', auth: 'owner', params: KindParams.extend({ id: Id }), body: GroupInput, response: z.array(Group) }, async ({ admin, params, body, req }) => {
  try {
    const done = await table(params.kind).updateMany({ where: { id: params.id }, data: body });
    if (!done.count) throw notFound('This entry');
  } catch (e) { throw isUniqueViolation(e) ? conflict('That web address is already used.') : e; }
  await audit(admin, req, `Changed ${params.kind}`, 'Group', params.id, { name: body.name });
  return groups(params.kind);
});
route(adminProducts, { method: 'delete', path: '/admin/groups/:kind/:id', tag: 'Content', summary: 'Remove one that has no products', auth: 'owner', params: KindParams.extend({ id: Id }), response: z.array(Group) }, async ({ admin, params, req }) => {
  const used = await db.product.count({ where: { categories: { categoryId: params.id }, fabrics: { fabricId: params.id }, occasions: { occasions: { some: { id: params.id } } } }[params.kind] });
  if (used) throw conflict(`${used} products use this. Move them first, or hide it instead.`, 'in_use');
  const done = await table(params.kind).deleteMany({ where: { id: params.id } });
  if (!done.count) throw notFound('This entry');
  await audit(admin, req, `Removed from ${params.kind}`, 'Group', params.id);
  return groups(params.kind);
});
