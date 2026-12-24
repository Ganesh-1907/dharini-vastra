import request from 'supertest';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { db } from '../src/db.js';
import { admin, app, as, checkout, customer, groups, historyMatches, product, stockOf } from './helpers.js';

const api = as();
const input = async (o: object = {}) => {
  const g = await groups();
  return {
    name: 'Leaf silk', categoryId: g.category.id, fabricId: g.fabric.id, pricePaise: 5000_00, mrpPaise: 6000_00, status: 'PUBLISHED', images: [{ url: '/media/uploads/a-{w}.webp' }],
    variants: [{ colour: 'Green', colourFamily: 'Green', colourHex: '#118833', stock: 4 }], ...o,
  };
};
const upload = (token: string, data: Buffer, path = '/admin/uploads/images', field = 'files') =>
  request(app).post(`/api/v1${path}`).set('Authorization', `Bearer ${token}`).attach(field, data, 'f.jpg');

describe('admin products', () => {
  it('shows a saree added in admin through the public API', async () => {
    const a = await admin('STAFF');
    const p = await a.call('post', '/admin/products', await input());
    expect(p.slug).toBe('leaf-silk');
    const seen = await api('get', '/products/leaf-silk');
    expect(seen.variants[0]).toMatchObject({ colour: 'Green', stock: 4 });
    expect(seen).not.toHaveProperty('costPaise');
    expect(await historyMatches(p.variants[0].id, 0)).toBe(true);
    expect((await a.call('post', '/admin/products', await input())).slug).toBe('leaf-silk-2');
    expect(await db.auditLog.count({ where: { action: 'Added product' } })).toBe(2);
  });
  it('validates price, photos and duplicate colours', async () => {
    const a = await admin();
    const v = { colour: 'Red', colourFamily: 'Red', colourHex: '#ff0000' };
    await a.call('post', '/admin/products', await input({ mrpPaise: 100_00 }), 422);
    await a.call('post', '/admin/products', await input({ images: [] }), 400);
    await a.call('post', '/admin/products', await input({ variants: [v, v] }), 422);
    await a.call('post', '/admin/products', await input({ images: [{ url: 'javascript:alert(1)' }] }), 422);
  });
  it('does not overwrite stock sold while a form was open', async () => {
    const [a, c] = [await admin(), await customer()];
    const p = await a.call('post', '/admin/products', await input());
    await checkout(c, p.variants[0].id);
    await a.call('put', `/admin/products/${p.id}`, { ...p, name: 'Renamed' });
    expect(await stockOf(p.variants[0].id)).toBe(3);
  });
  it('archives products with orders and deletes the rest', async () => {
    const [a, c] = [await admin(), await customer()];
    const [sold, unsold] = [await product(), await product()];
    await checkout(c, sold.variant.id);
    expect(await a.call('delete', `/admin/products/${sold.product.id}`)).toEqual({ deleted: 0, archived: 1 });
    expect(await a.call('delete', `/admin/products/${unsold.product.id}`)).toEqual({ deleted: 1, archived: 0 });
    await api('get', `/products/${sold.product.slug}`, undefined, 404);
  });
  it('deletes all samples in one action and leaves real products', async () => {
    const a = await admin();
    const s = await product();
    await db.product.update({ where: { id: s.product.id }, data: { isSample: true } });
    await product();
    expect(await a.call('delete', '/admin/products/samples')).toEqual({ deleted: 1, archived: 0 });
    expect(await db.product.count()).toBe(1);
  });
  it('duplicates as an unpublished draft with no stock', async () => {
    const a = await admin();
    const p = await a.call('post', '/admin/products', await input());
    const copy = await a.call('post', `/admin/products/${p.id}/duplicate`);
    expect(copy).toMatchObject({ status: 'DRAFT', name: 'Leaf silk copy' });
    expect(copy.variants[0].stock).toBe(0);
  });
  it('changes many at once', async () => {
    const a = await admin();
    const ids = [(await product({ pricePaise: 1000_00 })).product.id, (await product({ pricePaise: 2000_00 })).product.id];
    await a.call('post', '/admin/products/bulk', { ids, action: 'price-percent', percent: 10 });
    expect((await db.product.findMany({ orderBy: { pricePaise: 'asc' } })).map((p) => p.pricePaise)).toEqual([1100_00, 2200_00]);
    await a.call('post', '/admin/products/bulk', { ids, action: 'unpublish' });
    expect((await api('get', '/products')).total).toBe(0);
  });
  it('exports and imports CSV, all or nothing', async () => {
    const a = await admin();
    await a.call('post', '/admin/products', await input({ name: '=cmd() saree' }));
    const csv = (await request(app).get('/api/v1/admin/products/export.csv').set('Authorization', `Bearer ${a.token}`)).text;
    expect(csv).toContain("'=cmd() saree");
    const send = async (text: string) => (await upload(a.token, Buffer.from(text), '/admin/products/import', 'file')).body;
    expect(await send(csv)).toMatchObject({ created: 0, updated: 1, errors: [] });
    expect((await db.product.findFirstOrThrow()).name).toBe('=cmd() saree');
    const head = 'handle,name,category,fabric,price,mrp,colour,quantity,sku\n';
    expect(await send(`${head}a,Good,sarees,cotton,"1,200",1500,Red,3,\nb,Bad,sarees,velvet,1200,1500,Red,3,\n`))
      .toMatchObject({ created: 0, errors: [{ line: 3, message: 'Fabric "velvet" does not exist.' }] });
    expect(await db.product.count()).toBe(1);
    expect(await send(`${head}a,Good,sarees,cotton,"1,200",1500,Red,3,\na,Good,sarees,cotton,1200,1500,Blue,2,\n`)).toMatchObject({ created: 1, errors: [] });
    const v = await db.variant.findFirstOrThrow({ where: { colour: 'Red', product: { slug: 'a' } } });
    await send(`${head}a,Good,sarees,cotton,1200,1500,Red,8,\n`);
    expect(await stockOf(v.id)).toBe(8);
    expect(await historyMatches(v.id, 0)).toBe(true);
  });
  it('resizes real photos and refuses anything else', async () => {
    const a = await admin('STAFF');
    const photo = await sharp({ create: { width: 2400, height: 3000, channels: 3, background: '#880000' } }).jpeg().toBuffer();
    const r = await upload(a.token, photo);
    const file = await request(app).get((r.body.urls[0] as string).replace('{w}', '800'));
    expect(file.headers['content-type']).toBe('image/webp');
    expect((await sharp(file.body as Buffer).metadata()).width).toBe(800);
    expect((await upload(a.token, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).status).toBe(400);
    expect((await upload(a.token, Buffer.from('<?php echo 1;'))).status).toBe(400);
    expect((await upload('', photo)).status).toBe(401);
  });
  it('adjusts stock with a reason and never below zero', async () => {
    const a = await admin('STAFF');
    const { variant } = await product({ stock: 5 });
    const adjust = (b: object, status = 200) => a.call('post', `/admin/inventory/${variant.id}/adjust`, b, status);
    await adjust({ delta: -6, reason: 'Damaged' }, 400);
    await adjust({ delta: -1 }, 422);
    await adjust({ delta: -2, reason: 'Damaged' });
    await adjust({ setTo: 0, reason: 'Marked out of stock' });
    const h = await a.call('get', `/admin/inventory/${variant.id}/movements`);
    expect(h.items.map((m: { delta: number }) => m.delta)).toEqual([-3, -2]);
    expect(h.items[0].adminName).toBe(a.admin.name);
  });
});

describe('browsing', () => {
  it('filters by colour and stock on the same piece, and searches', async () => {
    const both = await product({ pricePaise: 3000_00, variants: [{ colour: 'Red', family: 'Red', stock: 0 }, { colour: 'Navy', family: 'Blue', stock: 2 }] });
    await product({ pricePaise: 8000_00 });
    const list = async (q: string) => (await api('get', `/products?${q}`)).items.map((p: { slug: string }) => p.slug);
    expect(await list('colour=Red')).toHaveLength(2);
    expect(await list('colour=Red&inStock=true')).not.toContain(both.product.slug);
    expect(await list('colour=Blue&inStock=true')).toEqual([both.product.slug]);
    expect(await list('minPrice=5000')).toHaveLength(1);
    expect(await list('minPrice=&maxPrice=')).toHaveLength(2);
    expect(await list('sort=price-high')).toHaveLength(2);
    expect(await list('q=navy%20saris')).toEqual([both.product.slug]);
    expect(await list('q=%25%27%3B--')).toEqual([]);
    expect(await list('fabric=cotton,silk')).toHaveLength(2);
    await api('get', '/products?page=0', undefined, 422);
  });
  it('hides best sellers until there are enough real orders', async () => {
    const [a, c] = [await admin(), await customer()];
    const { variant, product: p } = await product({ stock: 9 });
    await checkout(c, variant.id);
    expect((await api('get', '/home')).bestSellers).toEqual([]);
    await a.call('patch', '/admin/settings', { home: { bestSellerMinOrders: 1 } });
    expect((await api('get', '/home')).bestSellers[0].slug).toBe(p.slug);
  });
  it('fills the home sections in the order the admin chose', async () => {
    const a = await admin('STAFF');
    const [x, y, z] = [(await product()).product, (await product()).product, (await product()).product];
    const put = (ids: string[], status = 200) => a.call('put', '/admin/home/trending', { ids }, status);
    const shown = async () => (await api('get', '/home')).trending.map((p: { id: string }) => p.id);
    expect(await shown()).toEqual([]);
    await put([z.id, x.id, y.id]);
    expect(await shown()).toEqual([z.id, x.id, y.id]);
    await put([y.id, z.id]);
    expect(await shown()).toEqual([y.id, z.id]);
    await db.product.update({ where: { id: y.id }, data: { status: 'DRAFT' } });
    expect(await shown()).toEqual([z.id]);
    expect((await a.call('get', '/admin/home/trending')).map((p: { id: string }) => p.id)).toEqual([y.id, z.id]);
    expect((await api('get', '/products?trending=true')).total).toBe(1);
    await put(['00000000-0000-4000-8000-000000000000'], 404);
    expect(await shown()).toEqual([z.id]);
  });
  it('keeps samples out of the sitemap', async () => {
    const [real, sample] = [await product(), await product()];
    await db.product.update({ where: { id: sample.product.id }, data: { isSample: true } });
    const xml = (await request(app).get('/sitemap.xml')).text ?? '';
    expect(xml).toContain(`/product/${real.product.slug}<`);
    expect(xml).not.toContain(`/product/${sample.product.slug}<`);
  });
  it('gives the dashboard real numbers', async () => {
    const [a, c] = [await admin(), await customer()];
    const { variant } = await product({ stock: 3 });
    const o = await checkout(c, variant.id);
    const gone = await checkout(c, variant.id);
    await c.call('post', `/orders/${gone.id}/cancel`, { reason: 'x' });
    const d = await a.call('get', '/admin/dashboard');
    expect(d.today).toEqual({ salesPaise: o.totalPaise, orders: 1 });
    expect([d.trend.day.length, d.trend.week.length, d.trend.month.length]).toEqual([30, 12, 12]);
    for (const list of Object.values(d.trend) as { salesPaise: number; orders: number }[][]) expect(list.at(-1)).toMatchObject({ salesPaise: o.totalPaise, orders: 1 });
    expect(d.products).toMatchObject({ total: 1, published: 1, samples: 0 });

    // An older order counts in the totals and in one earlier month only.
    await db.order.update({ where: { id: o.id }, data: { placedAt: new Date(Date.now() - 100 * 86_400_000) } });
    const later = await a.call('get', '/admin/dashboard');
    expect([later.today, later.week, later.month].map((s) => s.orders)).toEqual([0, 0, 0]);
    expect(later.allTime).toEqual({ salesPaise: o.totalPaise, orders: 1 });
    const sum = (list: { orders: number }[]) => list.reduce((n, x) => n + x.orders, 0);
    expect([sum(later.trend.day), sum(later.trend.week), sum(later.trend.month)]).toEqual([0, 0, 1]);
  });
});
