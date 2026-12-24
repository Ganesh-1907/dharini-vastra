import { type Tx } from '../db.js';
import type { Coupon } from '../generated/prisma/client.js';
import { badRequest } from '../lib/errors.js';
import { rupees } from '../lib/format.js';

/** Throws a message the customer can act on when a coupon cannot be used. */
export async function checkCoupon(tx: Tx, code: string, userId: string | null, subtotalPaise: number): Promise<Coupon> {
  const fail = (m: string) => badRequest(m, 'coupon_invalid', { couponCode: m });
  const c = await tx.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
  const now = new Date();
  if (!c?.active || (c.startsAt && c.startsAt > now)) throw fail('This coupon code is not valid.');
  if (c.endsAt && c.endsAt < now) throw fail('This coupon has expired.');
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) throw fail('This coupon has been fully used.');
  if (subtotalPaise < c.minOrderPaise) throw fail(`Add items worth ${rupees(c.minOrderPaise - subtotalPaise)} more to use this coupon.`);
  if (userId && (await tx.couponRedemption.count({ where: { couponId: c.id, userId } })) >= c.perUserLimit)
    throw fail('You have already used this coupon.');
  return c;
}
