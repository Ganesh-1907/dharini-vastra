import { Router } from 'express';
import { db, OrderStatus, PaymentMethod, PaymentStatus, ReturnStatus, ReviewStatus, type Prisma } from '../db.js';
import { conflict, notFound } from '../lib/errors.js';
import { formatDate, indiaDate, startOfIndiaDay, startOfIndiaMonth } from '../lib/format.js';
import { FULFILMENT_STEPS } from '../lib/order-status.js';
import { fileRoute, route, z } from '../lib/route.js';
import { revokeAll } from '../lib/tokens.js';
import { DateRange, flag, Id, IdParams, Ok, ok, optionalText, paged, PageQuery, Paise, slice, text, When } from '../schemas/common.js';
import { AdminOrder, AdminOrderRow, AdminReturn, CouponInput, CouponView, PaymentRow } from '../schemas/orders.js';
import { audit } from '../services/audit.js';
import { invoicePdf, packingSlipPdf } from '../services/documents.js';
import { cancelOrder, changeStatus } from '../services/orders.js';
import { toCsv } from '../services/products.js';
import { refundPayment } from '../services/refunds.js';
import { decideReturn, receiveReturn, refundReturn, returnValue, sendReplacement } from '../services/returns.js';
import { getSetting } from '../services/settings.js';
import { cashDue, toAdminOrder } from '../services/views.js';

export const adminOrders = Router();
const COMPLETE = { checkoutState: 'COMPLETE' } as const;
const between = (q: { from?: string; to?: string }) => (q.from || q.to ? { gte: q.from ? indiaDate(q.from) : undefined, lte: q.to ? indiaDate(q.to, true) : undefined } : undefined);
const view = async (id: string) => {
  const o = await toAdminOrder(id);
  if (!o) throw notFound('This order');
  return o;
};
const rowInclude = { user: { select: { name: true } }, items: { select: { quantity: true } }, payments: { orderBy: { createdAt: 'desc' }, take: 1 } } as const;
const toRow = (o: Prisma.OrderGetPayload<{ include: typeof rowInclude }>) => ({
  ...o, number: o.number!, placedAt: o.placedAt!, customer: (o.address as { name: string }).name || o.user.name, city: (o.address as { city: string }).city,
  itemCount: o.items.reduce((a, i) => a + i.quantity, 0), paymentStatus: o.payments[0]?.status ?? null,
});

route(adminOrders, {
  method: 'get', path: '/admin/orders', tag: 'Admin orders', summary: 'Search and filter orders', auth: 'staff',
  query: PageQuery.extend({ q: z.string().max(100).optional(), status: z.enum(OrderStatus).optional(), payment: z.enum(PaymentMethod).optional(), ...DateRange.shape }), response: paged(AdminOrderRow).openapi('AdminOrderPage'),
}, async ({ query: q }) => {
  const has = { contains: q.q?.trim() ?? '', mode: 'insensitive' } as const;
  const where: Prisma.OrderWhereInput = {
    ...COMPLETE, ...(q.status && { status: q.status }), ...(q.payment && { paymentMethod: q.payment }), placedAt: between(q),
    ...(q.q && { OR: [{ number: has }, { contactPhone: has }, { trackingNumber: has }, { user: { OR: [{ name: has }, { email: has }, { phone: has }] } }, { address: { path: ['name'], string_contains: q.q.trim(), mode: 'insensitive' } }] }),
  };
  const [rows, total] = await Promise.all([db.order.findMany({ where, include: rowInclude, orderBy: { placedAt: 'desc' }, ...slice(q) }), db.order.count({ where })]);
  return { items: rows.map(toRow), total, page: q.page, pageSize: q.pageSize };
});
route(adminOrders, { method: 'get', path: '/admin/orders/:id', tag: 'Admin orders', summary: 'Order details', auth: 'staff', params: IdParams, response: AdminOrder }, ({ params }) => view(params.id));
route(adminOrders, {
  method: 'post', path: '/admin/orders/:id/status', tag: 'Admin orders', summary: 'Move an order to its next step', auth: 'staff', params: IdParams,
  body: z.object({ status: z.enum(FULFILMENT_STEPS), note: optionalText(300), courierName: optionalText(80), trackingNumber: optionalText(80), trackingUrl: z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Enter a full link starting with https://' })]).default('') }), response: AdminOrder,
}, async ({ admin, params, body, req }) => {
  const { status, ...extra } = body;
  const now = await db.order.findUnique({ where: { id: params.id }, select: { status: true } });
  if (now?.status === 'RETURN_REQUESTED') throw conflict('Answer the return request first.', 'bad_transition');
  await changeStatus(params.id, status, admin.name, extra);
  await audit(admin, req, `Order marked ${status.toLowerCase().replaceAll('_', ' ')}`, 'Order', params.id, extra);
  return view(params.id);
});
route(adminOrders, {
  method: 'patch', path: '/admin/orders/:id/courier', tag: 'Admin orders', summary: 'Correct the courier details of a parcel on its way', auth: 'staff', params: IdParams,
  body: z.object({ courierName: text(80, 'Enter the courier name.'), trackingNumber: text(80, 'Enter the tracking number.'), trackingUrl: z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Enter a full link starting with https://' })]).default('') }), response: AdminOrder,
}, async ({ admin, params, body, req }) => {
  const done = await db.order.updateMany({ where: { id: params.id, status: { in: ['SHIPPED', 'OUT_FOR_DELIVERY'] } }, data: body });
  if (!done.count) throw conflict('Courier details can be changed only while the parcel is on its way.', 'not_shipped');
  await audit(admin, req, 'Corrected courier details', 'Order', params.id, body);
  return view(params.id);
});
route(adminOrders, { method: 'post', path: '/admin/orders/:id/cancel', tag: 'Admin orders', summary: 'Cancel, restock and refund', auth: 'staff', params: IdParams, body: z.object({ reason: text(300, 'Enter a reason.') }), response: AdminOrder }, async ({ admin, params, body, req }) => {
  await cancelOrder(params.id, body.reason, { actor: admin.name, customer: false });
  await audit(admin, req, 'Cancelled order', 'Order', params.id, body);
  return view(params.id);
});
route(adminOrders, { method: 'post', path: '/admin/orders/:id/notes', tag: 'Admin orders', summary: 'Add an internal note', auth: 'staff', params: IdParams, body: z.object({ body: text(1000, 'Write a note.') }), response: AdminOrder }, async ({ admin, params, body }) => {
  await view(params.id);
  await db.orderNote.create({ data: { orderId: params.id, adminName: admin.name, body: body.body } });
  return view(params.id);
});
fileRoute(adminOrders, { path: '/admin/orders/:id/invoice', tag: 'Admin orders', summary: 'Invoice PDF', auth: 'staff', contentType: 'application/pdf', params: IdParams }, ({ params }) => invoicePdf(params.id));
fileRoute(adminOrders, { path: '/admin/orders/:id/packing-slip', tag: 'Admin orders', summary: 'Packing slip PDF', auth: 'staff', contentType: 'application/pdf', params: IdParams }, ({ params }) => packingSlipPdf(params.id));

// Payments
const PaymentQuery = z.object({ q: z.string().max(100).optional(), status: z.enum(PaymentStatus).optional(), kind: z.enum(['online', 'cod']).optional(), ...DateRange.shape });
const paymentWhere = (q: z.output<typeof PaymentQuery>): Prisma.PaymentWhereInput => {
  const has = { contains: q.q?.trim() ?? '', mode: 'insensitive' } as const;
  return {
    ...(q.status && { status: q.status }), ...(q.kind && { provider: q.kind === 'cod' ? 'cod' : { not: 'cod' } }), createdAt: between(q),
    ...(q.q && { OR: [{ providerPaymentId: has }, { order: { number: has } }, { order: { user: { name: has } } }] }),
  };
};
const paymentInclude = { order: { select: { number: true, status: true, user: { select: { name: true } } } } } as const;
const toPayment = (p: Prisma.PaymentGetPayload<{ include: typeof paymentInclude }>) => ({ ...p, orderNumber: p.order.number, cashDue: cashDue(p.status, p.order.status), customer: p.order.user.name });
route(adminOrders, { method: 'get', path: '/admin/payments', tag: 'Admin payments', summary: 'All payments', auth: 'staff', query: PageQuery.extend(PaymentQuery.shape), response: paged(PaymentRow).extend({ collectedPaise: Paise, refundedPaise: Paise, codDuePaise: Paise }).openapi('PaymentPage') }, async ({ query: q }) => {
  const where = paymentWhere(q);
  const sum = async (extra: Prisma.PaymentWhereInput) => (await db.payment.aggregate({ where: { AND: [where, extra] }, _sum: { amountPaise: true, refundedPaise: true } }))._sum;
  const [rows, total, collected, due] = await Promise.all([
    db.payment.findMany({ where, include: paymentInclude, orderBy: { createdAt: 'desc' }, ...slice(q) }), db.payment.count({ where }),
    sum({ status: { in: ['CAPTURED', 'COD_COLLECTED', 'PARTIALLY_REFUNDED', 'REFUNDED'] } }), sum({ status: 'COD_DUE' }),
  ]);
  return { items: rows.map(toPayment), total, page: q.page, pageSize: q.pageSize, collectedPaise: collected.amountPaise ?? 0, refundedPaise: collected.refundedPaise ?? 0, codDuePaise: due.amountPaise ?? 0 };
});
fileRoute(adminOrders, { path: '/admin/payments/export.csv', tag: 'Admin payments', summary: 'Payments as CSV', auth: 'staff', contentType: 'text/csv', query: PaymentQuery }, async ({ query }) => {
  const rows = (await db.payment.findMany({ where: paymentWhere(query), include: paymentInclude, orderBy: { createdAt: 'desc' }, take: 50_000 })).map(toPayment);
  return {
    filename: 'dharini-payments.csv',
    data: toCsv(['date', 'order', 'customer', 'gateway', 'payment_id', 'method', 'amount', 'refunded', 'status'], rows.map((p) => ({
      date: formatDate(p.createdAt), order: p.orderNumber ?? 'not completed', customer: p.customer, gateway: p.provider, payment_id: p.providerPaymentId, method: p.method, amount: p.amountPaise / 100, refunded: p.refundedPaise / 100, status: p.status.toLowerCase(),
    }))),
  };
});
route(adminOrders, { method: 'post', path: '/admin/payments/:id/collected', tag: 'Admin payments', summary: 'Mark cash on delivery as collected', auth: 'staff', params: IdParams, response: Ok }, async ({ admin, params, req }) => {
  const done = await db.payment.updateMany({ where: { id: params.id, status: 'COD_DUE', order: { status: { in: ['DELIVERED', 'RETURN_REQUESTED', 'RETURNED'] } } }, data: { status: 'COD_COLLECTED', capturedAt: new Date() } });
  if (!done.count) throw conflict('Cash can be marked collected once the order is delivered.', 'not_delivered');
  await audit(admin, req, 'Marked cash collected', 'Payment', params.id);
  return ok;
});
route(adminOrders, { method: 'post', path: '/admin/payments/:id/refund', tag: 'Admin payments', summary: 'Refund all or part of a payment', auth: 'staff', params: IdParams, body: z.object({ amountPaise: z.number().int().min(1, 'Enter an amount.'), reason: text(200, 'Enter a reason.'), reference: optionalText(100) }), response: Ok }, async ({ admin, params, body, req }) => {
  const r = await refundPayment({ ...body, paymentId: params.id, createdBy: admin.name });
  await audit(admin, req, 'Refunded payment', 'Payment', params.id, { ...body, result: r.status });
  if (r.status === 'FAILED') throw conflict(`The refund did not go through: ${r.failureReason}`, 'refund_failed');
  return ok;
});

// Returns
route(adminOrders, { method: 'get', path: '/admin/returns', tag: 'Admin returns', summary: 'Return and exchange requests', auth: 'staff', query: PageQuery.extend({ status: z.enum(ReturnStatus).optional() }), response: paged(AdminReturn).openapi('ReturnPage') }, async ({ query: q }) => {
  const where = { ...(q.status && { status: q.status }) };
  const [rows, total] = await Promise.all([
    db.returnRequest.findMany({ where, include: { user: true, items: { include: { orderItem: true } }, order: { include: { payments: true } } }, orderBy: { createdAt: 'desc' }, ...slice(q) }), db.returnRequest.count({ where }),
  ]);
  const wanted = await db.variant.findMany({ where: { id: { in: rows.flatMap((r) => r.items.flatMap((i) => i.exchangeVariantId ?? [])) } } });
  return {
    total, page: q.page, pageSize: q.pageSize,
    items: await Promise.all(rows.map(async (r) => ({
      ...r, orderNumber: r.order.number!, customer: r.user.name, paidByCash: r.order.paymentMethod === 'COD', cashCollected: r.order.payments.some((p) => ['COD_COLLECTED', 'PARTIALLY_REFUNDED'].includes(p.status)), suggestedRefundPaise: await returnValue(r.id),
      items: r.items.map((i) => { const v = wanted.find((x) => x.id === i.exchangeVariantId); return { ...i.orderItem, id: i.id, quantity: i.quantity, restocked: i.restocked, exchangeFor: v ? `${v.colour}, ${v.size}${v.stitching === 'NOT_APPLICABLE' ? '' : `, ${v.stitching.toLowerCase()}`}` : null }; }),
    }))),
  };
});
route(adminOrders, { method: 'post', path: '/admin/returns/:id/decide', tag: 'Admin returns', summary: 'Approve or reject', auth: 'staff', params: IdParams, body: z.object({ approve: z.boolean(), note: optionalText(500) }), response: Ok }, async ({ admin, params, body, req }) => {
  await decideReturn(params.id, body.approve, body.note, admin.name);
  await audit(admin, req, body.approve ? 'Approved return' : 'Rejected return', 'Return', params.id, body);
  return ok;
});
route(adminOrders, { method: 'post', path: '/admin/returns/:id/receive', tag: 'Admin returns', summary: 'Mark received and choose what goes back on sale', auth: 'staff', params: IdParams, body: z.object({ restockItemIds: z.array(Id) }), response: Ok }, async ({ admin, params, body, req }) => {
  await receiveReturn(params.id, body.restockItemIds, admin.name, admin.id);
  await audit(admin, req, 'Received return', 'Return', params.id, body);
  return ok;
});
route(adminOrders, { method: 'post', path: '/admin/returns/:id/refund', tag: 'Admin returns', summary: 'Refund a received return', auth: 'staff', params: IdParams, body: z.object({ amountPaise: z.number().int().min(1, 'Enter an amount.'), reference: optionalText(100) }), response: Ok }, async ({ admin, params, body, req }) => {
  await refundReturn(params.id, body.amountPaise, body.reference, admin.name);
  await audit(admin, req, 'Refunded return', 'Return', params.id, body);
  return ok;
});
route(adminOrders, { method: 'post', path: '/admin/returns/:id/replace', tag: 'Admin returns', summary: 'Create the replacement order', auth: 'staff', params: IdParams, response: z.object({ orderId: Id }) }, async ({ admin, params, req }) => {
  const orderId = await sendReplacement(params.id, admin.name, admin.id);
  await audit(admin, req, 'Created replacement order', 'Return', params.id, { orderId });
  return { orderId };
});

// Customers
const Customer = z.object({ id: Id, name: z.string(), email: z.string().nullable(), phone: z.string().nullable(), blocked: z.boolean(), createdAt: When, orderCount: z.number(), spentPaise: Paise }).openapi('Customer');
const spent = async (ids: string[]) => new Map((await db.order.groupBy({ by: ['userId'], where: { userId: { in: ids }, ...COMPLETE, status: { notIn: ['CANCELLED', 'REFUNDED'] } }, _sum: { totalPaise: true } })).map((g) => [g.userId, g._sum.totalPaise ?? 0]));
const orderCount = { _count: { select: { orders: { where: COMPLETE } } } } as const;
route(adminOrders, { method: 'get', path: '/admin/customers', tag: 'Admin customers', summary: 'Customers', auth: 'staff', query: PageQuery.extend({ q: z.string().max(100).optional(), blocked: flag }), response: paged(Customer).openapi('CustomerPage') }, async ({ query: q }) => {
  const has = { contains: q.q?.trim() ?? '', mode: 'insensitive' } as const;
  const where: Prisma.UserWhereInput = { deletedAt: null, ...(q.blocked !== undefined && { blocked: q.blocked }), ...(q.q && { OR: [{ name: has }, { email: has }, { phone: has }] }) };
  const [rows, total] = await Promise.all([db.user.findMany({ where, include: orderCount, orderBy: { createdAt: 'desc' }, ...slice(q) }), db.user.count({ where })]);
  const money = await spent(rows.map((r) => r.id));
  return { items: rows.map((u) => ({ ...u, orderCount: u._count.orders, spentPaise: money.get(u.id) ?? 0 })), total, page: q.page, pageSize: q.pageSize };
});
route(adminOrders, { method: 'get', path: '/admin/customers/:id', tag: 'Admin customers', summary: 'One customer with orders', auth: 'staff', params: IdParams, response: Customer.extend({ orders: z.array(AdminOrderRow) }).openapi('CustomerDetail') }, async ({ params }) => {
  const u = await db.user.findUnique({ where: { id: params.id }, include: orderCount });
  if (!u) throw notFound('This customer');
  const orders = await db.order.findMany({ where: { userId: u.id, ...COMPLETE }, include: rowInclude, orderBy: { placedAt: 'desc' }, take: 100 });
  return { ...u, orderCount: u._count.orders, spentPaise: (await spent([u.id])).get(u.id) ?? 0, orders: orders.map(toRow) };
});
route(adminOrders, { method: 'post', path: '/admin/customers/:id/block', tag: 'Admin customers', summary: 'Block or unblock', auth: 'staff', params: IdParams, body: z.object({ blocked: z.boolean() }), response: Ok }, async ({ admin, params, body, req }) => {
  const done = await db.user.updateMany({ where: { id: params.id, deletedAt: null }, data: body });
  if (!done.count) throw notFound('This customer');
  if (body.blocked) await revokeAll('user', params.id);
  await audit(admin, req, body.blocked ? 'Blocked customer' : 'Unblocked customer', 'User', params.id);
  return ok;
});

// Coupons
const coupons = () => db.coupon.findMany({ orderBy: { createdAt: 'desc' } });
const couponData = ({ startsAt, endsAt, ...c }: z.output<typeof CouponInput>) => ({ ...c, startsAt: startsAt ? indiaDate(startsAt) : null, endsAt: endsAt ? indiaDate(endsAt, true) : null });
const sameCode = async (code: string, id?: string) => { if (await db.coupon.count({ where: { code, ...(id && { id: { not: id } }) } })) throw conflict('That code already exists.', 'code_taken'); };
route(adminOrders, { method: 'get', path: '/admin/coupons', tag: 'Admin coupons', summary: 'Coupons', auth: 'owner', response: z.array(CouponView) }, coupons);
route(adminOrders, { method: 'post', path: '/admin/coupons', tag: 'Admin coupons', summary: 'Add a coupon', auth: 'owner', body: CouponInput, response: z.array(CouponView) }, async ({ admin, body, req }) => {
  await sameCode(body.code);
  const c = await db.coupon.create({ data: couponData(body) });
  await audit(admin, req, 'Added coupon', 'Coupon', c.id, { code: c.code });
  return coupons();
});
route(adminOrders, { method: 'put', path: '/admin/coupons/:id', tag: 'Admin coupons', summary: 'Change a coupon', auth: 'owner', params: IdParams, body: CouponInput, response: z.array(CouponView) }, async ({ admin, params, body, req }) => {
  await sameCode(body.code, params.id);
  const done = await db.coupon.updateMany({ where: { id: params.id }, data: couponData(body) });
  if (!done.count) throw notFound('This coupon');
  await audit(admin, req, 'Changed coupon', 'Coupon', params.id, { code: body.code });
  return coupons();
});
route(adminOrders, { method: 'delete', path: '/admin/coupons/:id', tag: 'Admin coupons', summary: 'Delete an unused coupon', auth: 'owner', params: IdParams, response: z.array(CouponView) }, async ({ admin, params, req }) => {
  if (await db.couponRedemption.count({ where: { couponId: params.id } })) throw conflict('Customers have used this coupon. Switch it off instead.', 'in_use');
  await db.coupon.deleteMany({ where: { id: params.id } });
  await audit(admin, req, 'Deleted coupon', 'Coupon', params.id);
  return coupons();
});

// Reviews
const AdminReview = z.object({ id: Id, product: z.string(), customer: z.string(), rating: z.number(), title: z.string(), body: z.string(), status: z.enum(ReviewStatus), createdAt: When }).openapi('AdminReview');
route(adminOrders, { method: 'get', path: '/admin/reviews', tag: 'Admin reviews', summary: 'Reviews', auth: 'staff', query: PageQuery.extend({ status: z.enum(ReviewStatus).optional() }), response: paged(AdminReview).openapi('ReviewPage') }, async ({ query: q }) => {
  const where = { ...(q.status && { status: q.status }) };
  const [rows, total] = await Promise.all([db.review.findMany({ where, include: { user: true, product: true }, orderBy: { createdAt: 'desc' }, ...slice(q) }), db.review.count({ where })]);
  return { items: rows.map((r) => ({ ...r, product: r.product.name, customer: r.user.name })), total, page: q.page, pageSize: q.pageSize };
});
route(adminOrders, { method: 'post', path: '/admin/reviews/:id', tag: 'Admin reviews', summary: 'Show or hide a review', auth: 'staff', params: IdParams, body: z.object({ status: z.enum(['APPROVED', 'REJECTED']) }), response: Ok }, async ({ admin, params, body, req }) => {
  const done = await db.review.updateMany({ where: { id: params.id }, data: body });
  if (!done.count) throw notFound('This review');
  await audit(admin, req, body.status === 'APPROVED' ? 'Approved review' : 'Hid review', 'Review', params.id);
  return ok;
});

// Dashboard
route(adminOrders, {
  method: 'get', path: '/admin/dashboard', tag: 'Dashboard', summary: 'Sales and stock at a glance', auth: 'staff',
  response: z.object({
    today: z.object({ salesPaise: Paise, orders: z.number() }), month: z.object({ salesPaise: Paise, orders: z.number() }), statuses: z.array(z.object({ status: z.enum(OrderStatus), count: z.number() })),
    pendingReturns: z.number(), pendingReviews: z.number(), stock: z.array(z.object({ variantId: Id, name: z.string(), sku: z.string(), colour: z.string(), stock: z.number() })), lowCount: z.number(), outCount: z.number(),
    recent: z.array(AdminOrderRow), daily: z.array(z.object({ date: z.string(), salesPaise: Paise, orders: z.number() })), fabrics: z.array(z.object({ name: z.string(), salesPaise: Paise })),
    setup: z.object({ storeConfirmed: z.boolean(), taxConfirmed: z.boolean(), draftPages: z.number(), sampleProducts: z.number() }),
  }).openapi('Dashboard'),
}, async () => {
  const real = { ...COMPLETE, status: { not: 'CANCELLED' }, paymentMethod: { not: 'NONE' } } satisfies Prisma.OrderWhereInput;
  const today = startOfIndiaDay();
  const since = new Date(today.getTime() - 29 * 86_400_000);
  const monthStart = startOfIndiaMonth();
  const from = since < monthStart ? since : monthStart;
  const { lowStockThreshold } = await getSetting('inventory');
  const [orders, statuses, pendingReturns, pendingReviews, variants, recent, items, store, tax, draftPages, sampleProducts] = await Promise.all([
    db.order.findMany({ where: { ...real, placedAt: { gte: from } }, select: { placedAt: true, totalPaise: true, refunds: { where: { status: 'PROCESSED' }, select: { amountPaise: true } } } }),
    db.order.groupBy({ by: ['status'], where: COMPLETE, _count: true }), db.returnRequest.count({ where: { status: { in: ['REQUESTED', 'APPROVED', 'RECEIVED'] } } }), db.review.count({ where: { status: 'PENDING' } }),
    db.variant.findMany({ where: { active: true, product: { status: 'PUBLISHED' } }, include: { product: { select: { name: true } } }, orderBy: { stock: 'asc' } }),
    db.order.findMany({ where: COMPLETE, include: rowInclude, orderBy: { placedAt: 'desc' }, take: 8 }),
    db.orderItem.findMany({ where: { order: { ...real, placedAt: { gte: since } } }, select: { totalPaise: true, product: { select: { fabric: { select: { name: true } } } } } }),
    getSetting('store'), getSetting('tax'), db.contentBlock.count({ where: { type: 'PAGE', isDraft: true } }), db.product.count({ where: { isSample: true, status: { not: 'ARCHIVED' } } }),
  ]);
  const net = orders.map((o) => ({ at: o.placedAt!, paise: o.totalPaise - o.refunds.reduce((a, r) => a + r.amountPaise, 0) }));
  const total = (list: typeof net) => ({ salesPaise: list.reduce((a, o) => a + o.paise, 0), orders: list.length });
  const low = variants.filter((v) => v.stock > 0 && v.stock <= (v.lowStockThreshold ?? lowStockThreshold));
  const out = variants.filter((v) => v.stock === 0);
  const byFabric = new Map<string, number>();
  for (const i of items) { const n = i.product?.fabric.name ?? 'Other'; byFabric.set(n, (byFabric.get(n) ?? 0) + i.totalPaise); }
  return {
    today: total(net.filter((o) => o.at >= today)), month: total(net.filter((o) => o.at >= monthStart)), statuses: statuses.map((s) => ({ status: s.status, count: s._count })), pendingReturns, pendingReviews,
    stock: [...out, ...low].slice(0, 8).map((v) => ({ ...v, variantId: v.id, name: v.product.name })), lowCount: low.length, outCount: out.length, recent: recent.map(toRow),
    daily: Array.from({ length: 30 }, (_, i) => {
      const start = new Date(since.getTime() + i * 86_400_000);
      const end = new Date(start.getTime() + 86_400_000);
      return { date: start.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), ...total(net.filter((o) => o.at >= start && o.at < end)) };
    }),
    fabrics: [...byFabric].map(([name, salesPaise]) => ({ name, salesPaise })).sort((a, b) => b.salesPaise - a.salesPaise).slice(0, 6),
    setup: { storeConfirmed: store.detailsConfirmed, taxConfirmed: tax.confirmed, draftPages, sampleProducts },
  };
});
