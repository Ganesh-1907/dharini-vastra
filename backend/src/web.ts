import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import express, { Router } from 'express';
import { db } from './db.js';
import { env } from './env.js';
import { rupees } from './lib/format.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const absolute = (url: string) => (url.startsWith('http') ? url : `${url.startsWith('/media/') ? env.API_URL : env.USER_URL}${url}`).replace('{w}', '1200');

export const seo = Router();
seo.get('/sitemap.xml', async (_req, res) => {
  const [products, pages, categories] = await Promise.all([
    db.product.findMany({ where: { status: 'PUBLISHED', isSample: false }, select: { slug: true, updatedAt: true } }),
    db.contentBlock.findMany({ where: { type: 'PAGE', active: true }, select: { slug: true, updatedAt: true } }), db.category.findMany({ where: { active: true }, select: { slug: true } }),
  ]);
  const url = (loc: string, at?: Date) => `<url><loc>${esc(env.USER_URL + loc)}</loc>${at ? `<lastmod>${at.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[
    url('/'), url('/shop'), ...categories.map((c) => url(`/shop?category=${c.slug}`)), ...pages.map((p) => url(`/${p.slug}`, p.updatedAt)), ...products.map((p) => url(`/product/${p.slug}`, p.updatedAt)),
  ].join('')}</urlset>`);
});
seo.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: /account\nDisallow: /checkout\nDisallow: /cart\nSitemap: ${env.USER_URL}/sitemap.xml\n`);
});

/** Serves the built customer site, writing titles, share tags and product data into the page for apps that do not run scripts. */
export function website(dir: string): Router {
  const web = Router();
  const root = path.resolve(dir);
  /** Lets the browser fetch the page code and main fonts straight away, instead of finding them one after another. */
  let hints: Promise<string> | undefined;
  const homeHints = async () => {
    const files = await readdir(path.join(root, 'assets'));
    const code = files.filter((f) => /^Home-[\w-]+\.js$/.test(f)).map((f) => `<link rel="modulepreload" href="/assets/${f}">`);
    const fonts = files.filter((f) => /^(mulish-latin-wght|cormorant-garamond-latin-600)-normal-.*\.woff2$/.test(f)).map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/${f}">`);
    return [...code, ...fonts].join('');
  };
  web.use(express.static(root, {
    index: false,
    setHeaders: (res, file) => { res.setHeader('Cache-Control', /\/assets\//.test(file) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'); },
  }));
  web.get('/{*path}', async (req, res, next) => {
    if (/\.\w+$/.test(req.path)) return next();
    let html = await readFile(path.join(root, 'index.html'), 'utf8');
    let title = '';
    let description = '';
    let image = '';
    let extra = '';
    let status = 200;
    const slug = /^\/product\/([\w-]+)$/.exec(req.path)?.[1];
    if (slug) {
      const p = await db.product.findFirst({ where: { slug, status: 'PUBLISHED' }, include: { images: { orderBy: { sortOrder: 'asc' } }, variants: { where: { active: true } }, fabric: true } });
      if (p) {
        title = `${p.metaTitle || p.name} | Dharini Vastra`;
        description = p.metaDescription || `${p.name}, ${p.fabric.name}, ${rupees(p.pricePaise)}. ${p.description}`.slice(0, 160);
        image = p.images[0] ? absolute(p.images[0].url) : '';
        const data = {
          '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description || p.name, sku: p.variants[0]?.sku, image: p.images.map((i) => absolute(i.url)), brand: { '@type': 'Brand', name: 'Dharini Vastra' },
          offers: { '@type': 'Offer', url: `${env.USER_URL}/product/${p.slug}`, priceCurrency: 'INR', price: (p.pricePaise / 100).toFixed(2), availability: `https://schema.org/${p.variants.some((v) => v.stock > 0) ? 'InStock' : 'OutOfStock'}` },
        };
        // A placeholder listing must not appear in search results as something for sale.
        extra = p.isSample ? '<meta name="robots" content="noindex">' : `<script type="application/ld+json" id="product-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
      } else status = 404;
    } else if (req.path === '/') {
      extra = await (hints ??= homeHints());
      const s = await db.contentBlock.findFirst({ where: { type: 'HERO', active: true }, orderBy: { sortOrder: 'asc' } });
      if (s) {
        const first = { title: s.title, subtitle: s.subtitle, image: s.image, imageAlt: s.imageAlt, focusX: s.focusX, linkLabel: s.linkLabel, linkHref: s.linkHref };
        extra += `<script type="application/json" id="first-slide">${JSON.stringify(first).replace(/</g, '\\u003c')}</script>`;
      }
      if (s?.image?.includes('{w}')) {
        const at = (w: number) => (s.image!.startsWith('/media/') ? env.API_URL : '') + s.image!.replace('{w}', String(w));
        extra += `<link rel="preload" as="image" fetchpriority="high" imagesizes="(orientation: portrait) 55vh, 100vw" imagesrcset="${esc([400, 800, 1200, 1800].map((w) => `${at(w)} ${w}w`).join(', '))}">`;
      }
    } else if (/^\/[\w-]+$/.test(req.path)) {
      const page = await db.contentBlock.findFirst({ where: { type: 'PAGE', slug: req.path.slice(1), active: true } });
      if (page) { title = `${page.title} | Dharini Vastra`; description = page.subtitle; }
    }
    const set = (pattern: RegExp, value: string) => { if (value) html = html.replace(pattern, (_m, a: string, b: string) => a + esc(value) + b); };
    set(/(<title>)[^<]*(<\/title>)/, title);
    set(/(<meta property="og:title" content=")[^"]*(")/, title);
    set(/(<meta name="description" content=")[^"]*(")/, description);
    set(/(<meta property="og:description" content=")[^"]*(")/, description);
    set(/(<meta property="og:image" content=")[^"]*(")/, image);
    html = html.replace('</head>', () => `<link rel="canonical" href="${esc(env.USER_URL + req.path)}"><meta property="og:url" content="${esc(env.USER_URL + req.path)}">${extra}</head>`);
    res.status(status).type('html').setHeader('Cache-Control', 'no-cache').send(html);
  });
  return web;
}
