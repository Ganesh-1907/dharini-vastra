import { db } from '../db.js';
import { env } from '../env.js';
import { log } from '../lib/log.js';
import { email } from '../providers/email.js';
import { push } from '../providers/push.js';
import { sms } from '../providers/sms.js';
import { getSetting } from './settings.js';

const settle = async (what: string, jobs: Promise<unknown>[]) => {
  for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') log.error({ err: r.reason }, `${what} failed`);
};

/** Saves an in-app notification and also sends email, SMS and push. A failed message never fails the order. */
export async function notifyUser(userId: string, title: string, body: string, orderId?: string) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { pushTokens: true } });
  if (!user || user.deletedAt) return;
  await db.notification.create({ data: { userId, title, body, orderId } });
  const link = orderId ? `\n\n${env.USER_URL}/account/orders/${orderId}` : '';
  const jobs: Promise<unknown>[] = [];
  if (user.email) jobs.push(email.send(user.email, `${title} | Dharini Vastra`, `Hello ${user.name},\n\n${body}${link}\n\nDharini Vastra`));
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
    return w.contact.includes('@') ? email.send(w.contact, `${w.variant.product.name} is back in stock`, text) : sms.sendMessage(w.contact, text);
  }));
}

export async function alertLowStock(variantIds: string[]) {
  const { lowStockThreshold, alertEmail } = await getSetting('inventory');
  if (!alertEmail) return;
  const rows = await db.variant.findMany({ where: { id: { in: variantIds } }, include: { product: true } });
  const low = rows.filter((v) => v.stock <= (v.lowStockThreshold ?? lowStockThreshold));
  if (low.length) {
    await settle('low stock email', [email.send(alertEmail, 'Low stock at Dharini Vastra',
      low.map((v) => `${v.product.name}, ${v.colour}, ${v.size} (${v.sku}): ${v.stock} left`).join('\n'))]);
  }
}
