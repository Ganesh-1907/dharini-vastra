import { Prisma, type StockReason, type Tx } from '../db.js';

export interface StockChange { variantId: string; quantity: number }
interface Meta { reason: StockReason; note?: string; orderId?: string; adminId?: string }

/** Rows are always touched in the same order so two buyers can never deadlock. */
const inOrder = (c: StockChange[]) => [...c].sort((a, b) => a.variantId.localeCompare(b.variantId));

async function move(tx: Tx, variantId: string, delta: number, meta: Meta, onlyActive: boolean): Promise<number | null> {
  const active = onlyActive ? Prisma.sql`AND "active"` : Prisma.empty;
  const rows = await tx.$queryRaw<{ stock: number }[]>`
    UPDATE "Variant" SET "stock" = "stock" + ${delta}
    WHERE "id" = ${variantId}::uuid AND "stock" + ${delta} >= 0 ${active} RETURNING "stock"`;
  if (!rows[0]) return null;
  await tx.stockMovement.create({ data: { variantId, delta, balanceAfter: rows[0].stock, ...meta } });
  return rows[0].stock;
}

/** Takes stock for an order. Returns the first variant that did not have enough, or null when all were taken. */
export async function takeStock(tx: Tx, changes: StockChange[], meta: Meta): Promise<string | null> {
  for (const c of inOrder(changes)) if ((await move(tx, c.variantId, -c.quantity, meta, true)) === null) return c.variantId;
  return null;
}
export async function returnStock(tx: Tx, changes: StockChange[], meta: Meta) {
  for (const c of inOrder(changes)) await move(tx, c.variantId, c.quantity, meta, false);
}
export const adjustStock = (tx: Tx, variantId: string, delta: number, meta: Meta) => move(tx, variantId, delta, meta, false);
