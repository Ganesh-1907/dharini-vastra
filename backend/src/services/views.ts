import { db, type Prisma } from '../db.js';
import { orderDetail } from '../data/orders.js';
import { CUSTOMER_CANCELLABLE, FULFILMENT_STEPS, TRANSITIONS } from '../lib/order-status.js';
import type { z } from '../lib/route.js';
import type { AddressSnapshot, AdminOrder, OrderDetail, OrderRow, Tracking } from '../schemas/orders.js';
import { returnDeadline } from './returns.js';
import { getSetting } from './settings.js';

type FullOrder = Prisma.OrderGetPayload<{ include: typeof orderDetail }>;
/** Cash can be marked as collected only once the parcel has been handed over. */
export const cashDue = (payment: string, order: string) => payment === 'COD_DUE' && ['DELIVERED', 'RETURN_REQUESTED', 'RETURNED'].includes(order);
export const itemPreview = { items: { select: { productId: true, name: true, image: true, colour: true, quantity: true }, orderBy: { sku: 'asc' } } } as const;
type RowOrder = Prisma.OrderGetPayload<{ include: typeof itemPreview }>;
const addressOf = (o: { address: unknown }) => o.address as z.output<typeof AddressSnapshot>;

export const toOrderRow = (o: RowOrder): z.input<typeof OrderRow> => ({
  id: o.id, number: o.number!, status: o.status, placedAt: o.placedAt!, totalPaise: o.totalPaise, items: o.items, itemCount: o.items.reduce((a, i) => a + i.quantity, 0),
});
const common = (o: FullOrder) => ({
  ...o, address: addressOf(o), paymentStatus: o.payments[0]?.status ?? null, hasInvoice: o.invoiceNumber !== null && o.paymentMethod !== 'NONE',
  items: o.items.map((i) => ({ ...i, slug: i.product?.slug ?? null })),
});
export async function toOrderDetail(o: FullOrder): Promise<z.input<typeof OrderDetail>> {
  const { exchangeEnabled } = await getSetting('returns');
  const deadline = o.checkoutState === 'COMPLETE' ? await returnDeadline(o) : null;
  return {
    ...common(o), exchangeEnabled, canCancel: o.checkoutState === 'COMPLETE' && CUSTOMER_CANCELLABLE.includes(o.status),
    returnUntil: deadline && deadline > new Date() ? deadline : null,
  };
}
export const toTracking = (o: RowOrder & { history: FullOrder['history'] }): z.input<typeof Tracking> => ({
  ...o, number: o.number!, placedAt: o.placedAt!, city: addressOf(o).city,
  // Notes can hold a customer's own words, so tracking by order number shows only the steps.
  history: o.history.map((h) => ({ ...h, note: '' })),
});
export async function toAdminOrder(id: string): Promise<z.input<typeof AdminOrder> | null> {
  const o = await db.order.findFirst({ where: { id, checkoutState: 'COMPLETE' }, include: { ...orderDetail, user: true, notes: { orderBy: { createdAt: 'desc' } } } });
  if (!o) return null;
  return {
    ...common(o), number: o.number!, customer: o.user, timeline: o.history, notes: o.notes,
    payments: o.payments.map((p) => ({ ...p, orderNumber: o.number, cashDue: cashDue(p.status, o.status), customer: o.user.name })),
    nextStatuses: o.status === 'RETURN_REQUESTED' ? [] : TRANSITIONS[o.status].filter((s) => s === 'CANCELLED' || (FULFILMENT_STEPS as readonly string[]).includes(s)),
  };
}
