import type { z } from 'zod';
import { db, type Prisma } from '../db.js';
import { env } from '../env.js';
import { log } from '../lib/log.js';
import type { MailContent } from '../lib/mail.js';
import { rupees } from '../lib/format.js';
import { sendEmail } from '../providers/email.js';
import { push } from '../providers/push.js';
import { sms } from '../providers/sms.js';
import type { AddressSnapshot } from '../schemas/orders.js';
import { getSetting } from './settings.js';

const settle = async (what: string, jobs: Promise<unknown>[]) => {
  for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') log.error({ err: r.reason }, `${what} failed`);
};

type Placed = Prisma.OrderGetPayload<{ include: { items: true } }>;
const PAYS = { ONLINE: 'Paid online', COD: 'Cash on delivery', NONE: 'Nothing to pay' };
const itemsOf = (o: Placed) => o.items.map((i) => ({ name: i.name, detail: [i.colour, i.size].filter(Boolean).join(', '), quantity: i.quantity, totalPaise: i.unitPricePaise * i.quantity }));
/** The full bill, for the order confirmation. */
function billOf(o: Placed): Partial<MailContent> {
  const a = o.address as unknown as z.output<typeof AddressSnapshot>;
  return {
    facts: [['Order', o.number ?? ''], ['Payment', PAYS[o.paymentMethod]]],
    items: itemsOf(o),
    totals: [
      ['Subtotal', rupees(o.subtotalPaise)],
      ...(o.discountPaise ? [[o.couponCode ? `Discount (${o.couponCode})` : 'Discount', `- ${rupees(o.discountPaise)}`] as [string, string]] : []),
      ['Delivery', o.shippingPaise ? rupees(o.shippingPaise) : 'Free'],
      ...(o.codFeePaise ? [['Cash on delivery fee', rupees(o.codFeePaise)] as [string, string]] : []),
      ['Total', rupees(o.totalPaise)],
    ],
    address: { title: 'Delivery address', lines: [a.name, a.line1, a.line2, a.landmark, `${a.city}, ${a.state} ${a.pincode}`, a.phone].filter((x): x is string => !!x) },
  };
}

/** Saves an in-app notification and also sends email, SMS and push. A failed message never fails the order. */
export async function notifyUser(userId: string, title: string, body: string, orderId?: string, withBill = false) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { pushTokens: true } });
  if (!user || user.deletedAt) return;
  await db.notification.create({ data: { userId, title, body, orderId } });
  const jobs: Promise<unknown>[] = [];
  if (user.email) {
    const order = orderId ? await db.order.findUnique({ where: { id: orderId }, include: { items: true } }) : null;
    jobs.push(sendEmail(user.email, `${title} | Dharini Vastra`, {
      preview: body, heading: title, greeting: `Hello ${user.name},`, text: [body],
      ...(order && (withBill ? billOf(order) : { items: itemsOf(order) })),
      ...(order && { button: { label: 'View your order', url: `${env.USER_URL}/account/orders/${order.id}` } }),
    }));
  }
  if (user.phone && user.phoneVerified) jobs.push(sms.sendMessage(user.phone, `${title}. ${body}`));
  for (const t of user.pushTokens) {
    jobs.push(push.send(t.token, { title, body, path: orderId ? `/account/orders/${orderId}` : '/account/notifications' })
      .then(async (ok) => { if (!ok) await db.pushToken.delete({ where: { token: t.token } }); }));
  }
  await settle('notification', jobs);
}

export async function notifyBackInStock(variantId: string) {
  const waiting = await db.stockAlert.findMany({ where: { variantId, notifiedAt: null }, include: { variant: { include: { product: true } } } });
  if (!waiting.length) return;
  await db.stockAlert.updateMany({ where: { id: { in: waiting.map((w) => w.id) } }, data: { notifiedAt: new Date() } });
  await settle('back in stock message', waiting.map((w) => {
    const link = `${env.USER_URL}/product/${w.variant.product.slug}`;
    const text = `${w.variant.product.name} in ${w.variant.colour} is back in stock at Dharini Vastra. ${link}`;
    return w.contact.includes('@') ? sendEmail(w.contact, `${w.variant.product.name} is back in stock`, {
      preview: `${w.variant.product.name} in ${w.variant.colour} is available again.`, heading: 'Back in stock', text: ['You asked us to tell you when this was available again. It is now.'],
      items: [{ name: w.variant.product.name, detail: w.variant.colour, totalPaise: w.variant.product.pricePaise }],
      button: { label: 'See it in the store', url: link }, note: 'You get this message once, because you asked for it.',
    }) : sms.sendMessage(w.contact, text);
  }));
}

export async function alertLowStock(variantIds: string[]) {
  const { lowStockThreshold, alertEmail } = await getSetting('inventory');
  if (!alertEmail) return;
  const rows = await db.variant.findMany({ where: { id: { in: variantIds } }, include: { product: true } });
  const low = rows.filter((v) => v.stock <= (v.lowStockThreshold ?? lowStockThreshold));
  if (low.length) {
    await settle('low stock email', [sendEmail(alertEmail, 'Low stock at Dharini Vastra', {
      preview: `${low.length} to look at.`, heading: 'Low stock', text: ['These are running out after a recent order.'],
      items: low.map((v) => ({ name: v.product.name, detail: `${v.colour}, ${v.size} (${v.sku}): ${v.stock} left` })), button: { label: 'Open inventory', url: `${env.ADMIN_URL}/inventory` },
    })]);
  }
}

/** Tells the store about a new order. */
export async function alertNewOrder(orderId: string) {
  if (!env.ADMIN_EMAIL) return;
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  await settle('new order email', [sendEmail(env.ADMIN_EMAIL, `New order ${order.number} for ${rupees(order.totalPaise)}`, {
    preview: 'A customer has placed an order.', heading: `New order ${order.number}`, text: ['A customer has placed an order. Please check it and confirm it in the admin panel.'],
    ...billOf(order), button: { label: 'Open the order', url: `${env.ADMIN_URL}/orders/${order.id}` },
  })]);
}
