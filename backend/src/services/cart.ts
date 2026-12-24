import { db, isUniqueViolation, type Tx } from '../db.js';
import { AppError, notFound } from '../lib/errors.js';
import { priceOrder } from '../lib/pricing.js';
import { checkCoupon } from './coupons.js';
import { deliveryFor, getSetting } from './settings.js';

export const MAX_PER_ITEM = 10;
const variantInclude = { product: { include: { images: { orderBy: { sortOrder: 'asc' } }, category: true, fabric: true } } } as const;

export async function cartOf(userId: string) {
  try {
    return await db.cart.upsert({ where: { userId }, create: { userId }, update: {} });
  } catch (e) {
    if (isUniqueViolation(e)) return db.cart.findUniqueOrThrow({ where: { userId } });
    throw e;
  }
}

export interface CartLineInput { variantId: string; quantity: number; saved?: boolean }

/** Current details, price and problems for a set of cart lines. Unknown variants are dropped. */
export async function describeLines(tx: Tx, lines: CartLineInput[]) {
  const variants = await tx.variant.findMany({ where: { id: { in: lines.map((l) => l.variantId) } }, include: variantInclude });
  const byId = new Map(variants.map((v) => [v.id, v]));
  return lines.flatMap((l) => {
    const v = byId.get(l.variantId);
    if (!v) return [];
    const p = v.product;
    // Samples only show how the shop looks. Nobody can buy one, on the site or through the API.
    const onSale = v.active && p.status === 'PUBLISHED' && !p.isSample;
    const available = onSale ? v.stock : 0;
    const image = p.images.find((i) => i.colour === v.colour) ?? p.images[0];
    return [{
      variantId: v.id, productId: p.id, slug: p.slug, name: p.name, isSample: p.isSample, sku: v.sku, colour: v.colour, colourHex: v.colourHex,
      size: v.size, stitching: v.stitching, image: image?.url ?? null, unitPricePaise: p.pricePaise, unitMrpPaise: p.mrpPaise,
      quantity: l.quantity, saved: l.saved ?? false, available, maxQuantity: Math.min(available, MAX_PER_ITEM),
      problem: available === 0 ? 'out_of_stock' as const : l.quantity > available ? 'not_enough' as const : null,
    }];
  });
}
export type CartLine = Awaited<ReturnType<typeof describeLines>>[number];

export async function quote(tx: Tx, input: { lines: CartLine[]; couponCode?: string | null; pincode?: string | null; userId: string | null; cod?: boolean }) {
  const shipping = await getSetting('shipping', tx);
  const tax = await getSetting('tax', tx);
  const delivery = input.pincode ? await deliveryFor(input.pincode, tx) : null;
  const lines = input.lines.filter((l) => !l.saved && l.problem !== 'out_of_stock');
  const subtotal = lines.reduce((a, l) => a + l.unitPricePaise * l.quantity, 0);
  let coupon = null;
  let couponError: string | null = null;
  if (input.couponCode && lines.length) {
    try {
      coupon = await checkCoupon(tx, input.couponCode, input.userId, subtotal);
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      couponError = e.message;
    }
  }
  const totals = priceOrder({
    lines, coupon, slabs: tax.slabs, codFeePaise: input.cod ? shipping.codFeePaise : 0,
    delivery: { chargePaise: delivery?.chargePaise ?? shipping.defaultChargePaise, freeAbovePaise: shipping.freeAbovePaise },
  });
  return { ...totals, coupon, couponError, delivery, freeAbovePaise: shipping.freeAbovePaise };
}

export async function viewCart(userId: string) {
  const cart = await cartOf(userId);
  const items = await db.cartItem.findMany({ where: { cartId: cart.id }, orderBy: { createdAt: 'asc' } });
  const lines = await describeLines(db, items);
  return { lines, couponCode: cart.couponCode, quote: await quote(db, { lines, couponCode: cart.couponCode, userId }) };
}

export async function setCartItem(userId: string, variantId: string, change: { quantity?: number; add?: number; saved?: boolean }) {
  const cart = await cartOf(userId);
  const [line] = await describeLines(db, [{ variantId, quantity: 1 }]);
  if (!line) throw notFound('This item');
  const existing = await db.cartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId } } });
  const saved = change.saved ?? (change.add ? false : existing?.saved ?? false);
  const base = existing && !existing.saved ? existing.quantity : 0;
  const quantity = change.quantity ?? (change.add ? base + change.add : existing?.quantity ?? 1);
  if (!saved && line.isSample) throw new AppError(409, 'sample', 'This is a sample and is not for sale.');
  if (!saved && line.available === 0) throw new AppError(409, 'out_of_stock', 'This item is out of stock.');
  if (!saved && quantity > line.maxQuantity)
    throw new AppError(409, 'not_enough', line.available < MAX_PER_ITEM
      ? `Only ${line.available} available.` : `You can buy up to ${MAX_PER_ITEM} of one item.`);
  await db.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    create: { cartId: cart.id, variantId, quantity, saved }, update: { quantity, saved },
  });
}

/** Adds a guest cart to the account at login. The larger quantity wins, so logging in twice never doubles it. */
export async function mergeCart(userId: string, items: CartLineInput[]) {
  const cart = await cartOf(userId);
  const lines = await describeLines(db, items);
  for (const l of lines) {
    const existing = await db.cartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId: l.variantId } } });
    const saved = l.saved && (existing?.saved ?? true);
    const wanted = Math.max(l.quantity, existing?.quantity ?? 0);
    const quantity = saved ? wanted : Math.max(1, Math.min(wanted, l.maxQuantity));
    await db.cartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId: l.variantId } },
      create: { cartId: cart.id, variantId: l.variantId, quantity, saved }, update: { quantity, saved },
    });
  }
}
