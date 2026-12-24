import { Router } from 'express';
import { ContentType, db } from '../db.js';
import { badRequest, notFound } from '../lib/errors.js';
import { fileRoute, route, z } from '../lib/route.js';
import { mediaUrl } from '../schemas/catalogue.js';
import { Id, IdParams, Ok, ok, optionalText, paged, PageQuery, slice, text, When } from '../schemas/common.js';
import { audit } from '../services/audit.js';
import { toCsv } from '../services/products.js';
import { getSetting, saveSetting, SETTINGS, type SettingKey } from '../services/settings.js';

export const adminContent = Router();
const AdminBlock = z.object({
  id: Id, type: z.enum(ContentType), slug: z.string().nullable(), title: z.string(), subtitle: z.string(), body: z.string(), image: z.string().nullable(), imageAlt: z.string(), focusX: z.number(),
  linkLabel: z.string(), linkHref: z.string(), sortOrder: z.number(), active: z.boolean(), isDraft: z.boolean(), updatedAt: When,
}).openapi('AdminContentBlock');
const BlockInput = z.object({
  title: text(160, 'Enter a title.'), subtitle: optionalText(300), body: optionalText(30_000), image: mediaUrl.nullable().default(null), imageAlt: optionalText(200), focusX: z.number().int().min(0).max(100).default(50),
  linkLabel: optionalText(40), linkHref: z.string().trim().max(300).regex(/^$|^\/(?!\/)|^https:\/\//, 'Start links with / or https://').default(''), active: z.boolean().default(true), isDraft: z.boolean().default(false),
}).openapi('ContentBlockInput');
const list = (type: ContentType) => db.contentBlock.findMany({ where: { type }, orderBy: { sortOrder: 'asc' } });
const tag = 'Content';

route(adminContent, { method: 'get', path: '/admin/content', tag, summary: 'Slides, banners, lookbook, story or pages', auth: 'owner', query: z.object({ type: z.enum(ContentType) }), response: z.array(AdminBlock) }, ({ query }) => list(query.type));
route(adminContent, { method: 'post', path: '/admin/content', tag, summary: 'Add a block', auth: 'owner', body: BlockInput.extend({ type: z.enum(['HERO', 'BANNER', 'LOOKBOOK', 'STORY']) }), response: z.array(AdminBlock) }, async ({ admin, body, req }) => {
  const sortOrder = await db.contentBlock.count({ where: { type: body.type } });
  const b = await db.contentBlock.create({ data: { ...body, sortOrder } });
  await audit(admin, req, `Added ${body.type.toLowerCase()} content`, 'Content', b.id, { title: b.title });
  return list(body.type);
});
route(adminContent, { method: 'put', path: '/admin/content/:id', tag, summary: 'Change a block', auth: 'owner', params: IdParams, body: BlockInput, response: z.array(AdminBlock) }, async ({ admin, params, body, req }) => {
  if (!(await db.contentBlock.count({ where: { id: params.id } }))) throw notFound('This content');
  const b = await db.contentBlock.update({ where: { id: params.id }, data: body });
  await audit(admin, req, `Changed ${b.type.toLowerCase()} content`, 'Content', b.id, { title: b.title });
  return list(b.type);
});
route(adminContent, { method: 'post', path: '/admin/content/order', tag, summary: 'Reorder blocks', auth: 'owner', body: z.object({ type: z.enum(ContentType), ids: z.array(Id).max(200) }), response: z.array(AdminBlock) }, async ({ body }) => {
  await db.$transaction(body.ids.map((id, sortOrder) => db.contentBlock.updateMany({ where: { id, type: body.type }, data: { sortOrder } })));
  return list(body.type);
});
route(adminContent, { method: 'delete', path: '/admin/content/:id', tag, summary: 'Remove a block', auth: 'owner', params: IdParams, response: Ok }, async ({ admin, params, req }) => {
  const b = await db.contentBlock.findUnique({ where: { id: params.id } });
  if (!b) throw notFound('This content');
  if (b.type === 'PAGE') throw badRequest('Pages are linked from the store. Hide this page instead of deleting it.');
  await db.contentBlock.delete({ where: { id: b.id } });
  await audit(admin, req, `Removed ${b.type.toLowerCase()} content`, 'Content', b.id, { title: b.title });
  return ok;
});

// Settings
const AllSettings = z.object(SETTINGS).openapi('Settings');
const all = async () => ({
  store: await getSetting('store'), shipping: await getSetting('shipping'), tax: await getSetting('tax'), returns: await getSetting('returns'), inventory: await getSetting('inventory'), home: await getSetting('home'),
});
route(adminContent, { method: 'get', path: '/admin/settings', tag: 'Settings', summary: 'All settings', auth: 'owner', response: AllSettings }, all);
route(adminContent, { method: 'patch', path: '/admin/settings', tag: 'Settings', summary: 'Save one or more groups of settings', auth: 'owner', body: AllSettings.partial(), response: AllSettings }, async ({ admin, body, req }) => {
  const s = body.shipping;
  if (s && [s, ...s.zones].some((z) => z.minDays > z.maxDays)) throw badRequest('The fastest delivery time cannot be longer than the slowest.');
  for (const key of Object.keys(body) as SettingKey[]) if (body[key]) await saveSetting(key, body[key] as never);
  await audit(admin, req, 'Changed settings', 'Settings', Object.keys(body).join(','), body);
  return all();
});

const LogRow = z.object({ id: Id, adminName: z.string(), action: z.string(), entity: z.string(), entityId: z.string(), details: z.any().nullable(), ip: z.string(), createdAt: When }).openapi('AuditLog');
route(adminContent, { method: 'get', path: '/admin/audit', tag: 'Settings', summary: 'What admins have done', auth: 'owner', query: PageQuery.extend({ q: z.string().max(100).optional() }), response: paged(LogRow).openapi('AuditPage') }, async ({ query: q }) => {
  const has = { contains: q.q?.trim() ?? '', mode: 'insensitive' } as const;
  const where = q.q ? { OR: [{ action: has }, { adminName: has }, { entity: has }] } : {};
  const [items, total] = await Promise.all([db.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...slice(q) }), db.auditLog.count({ where })]);
  return { items, total, page: q.page, pageSize: q.pageSize };
});
fileRoute(adminContent, { path: '/admin/newsletter.csv', tag: 'Content', summary: 'Newsletter emails', auth: 'owner', contentType: 'text/csv' }, async () => ({
  filename: 'dharini-newsletter.csv', data: toCsv(['email', 'joined'], (await db.newsletterSubscriber.findMany({ orderBy: { createdAt: 'desc' } })).map((s) => ({ email: s.email, joined: s.createdAt.toISOString() }))),
}));
