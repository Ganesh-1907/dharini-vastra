import { type Tx } from '../db.js';

/** Locks one order until the transaction ends. Always taken before stock and coupon locks. */
export const lockOrder = (tx: Tx, orderId: string) => tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
export const lockPayment = (tx: Tx, paymentId: string) => tx.$queryRaw`SELECT 1 FROM "Payment" WHERE "id" = ${paymentId}::uuid FOR UPDATE`;
export const lockCoupon = (tx: Tx, code: string) => tx.$queryRaw`SELECT 1 FROM "Coupon" WHERE "code" = ${code} FOR UPDATE`;

/** Next number in a yearly series with no gaps, for example DV-2026-000001. */
export async function nextNumber(tx: Tx, prefix: string, year: number): Promise<string> {
  const key = `${prefix}-${year}`;
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "Counter" ("key", "value") VALUES (${key}, 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "Counter"."value" + 1 RETURNING "value"`;
  return `${key}-${String(rows[0]!.value).padStart(6, '0')}`;
}

export const orderDetail = {
  items: { orderBy: { sku: 'asc' }, include: { product: { select: { slug: true } }, review: { select: { id: true, rating: true, status: true } } } },
  history: { orderBy: { createdAt: 'asc' } },
  payments: { orderBy: { createdAt: 'desc' } },
  refunds: { orderBy: { createdAt: 'desc' } },
  returns: { orderBy: { createdAt: 'desc' }, include: { items: true } },
} as const;
