/** Pure money arithmetic. Every amount is integer paise and every price includes tax. */
export interface PriceLine { unitPricePaise: number; unitMrpPaise: number; quantity: number }
export interface TaxSlab { uptoPaise: number | null; rateBps: number }
export interface CouponRule { type: 'PERCENT' | 'FLAT'; value: number; maxDiscountPaise: number | null; minOrderPaise: number }
export interface DeliveryRule { chargePaise: number; freeAbovePaise: number | null }

export const includedTax = (grossPaise: number, rateBps: number) =>
  grossPaise - Math.round((grossPaise * 10_000) / (10_000 + rateBps));

export function rateFor(unitPaise: number, slabs: TaxSlab[]): number {
  const sorted = [...slabs].sort((a, b) => (a.uptoPaise ?? Infinity) - (b.uptoPaise ?? Infinity));
  return (sorted.find((s) => unitPaise <= (s.uptoPaise ?? Infinity)) ?? sorted.at(-1))?.rateBps ?? 0;
}

export function couponDiscount(subtotalPaise: number, c: CouponRule): number {
  if (subtotalPaise < c.minOrderPaise) return 0;
  const raw = c.type === 'FLAT' ? c.value : Math.floor((subtotalPaise * c.value) / 100);
  return Math.min(raw, c.maxDiscountPaise ?? Infinity, subtotalPaise);
}

/** Splits an amount in proportion to weights so the parts always add up exactly. */
export function allocate(amount: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total) return weights.map(() => 0);
  const exact = weights.map((w) => (amount * w) / total);
  const parts = exact.map(Math.floor);
  let left = amount - parts.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) if (left-- > 0) parts[i]!++;
  return parts;
}

export function priceOrder(input: {
  lines: PriceLine[]; coupon: CouponRule | null; delivery: DeliveryRule; codFeePaise: number; slabs: TaxSlab[];
}) {
  const gross = input.lines.map((l) => l.unitPricePaise * l.quantity);
  const subtotalPaise = gross.reduce((a, b) => a + b, 0);
  const mrpTotalPaise = input.lines.reduce((a, l) => a + l.unitMrpPaise * l.quantity, 0);
  const discountPaise = input.coupon ? couponDiscount(subtotalPaise, input.coupon) : 0;
  const shares = allocate(discountPaise, gross);
  const lines = input.lines.map((l, i) => {
    const totalPaise = gross[i]! - shares[i]!;
    const taxRateBps = rateFor(Math.round(totalPaise / l.quantity), input.slabs);
    return { ...l, discountPaise: shares[i]!, totalPaise, taxRateBps, taxPaise: includedTax(totalPaise, taxRateBps) };
  });
  const afterDiscount = subtotalPaise - discountPaise;
  const free = input.delivery.freeAbovePaise !== null && afterDiscount >= input.delivery.freeAbovePaise;
  const shippingPaise = free || !lines.length ? 0 : input.delivery.chargePaise;
  const codFeePaise = lines.length ? input.codFeePaise : 0;
  // Delivery is part of the same supply, so it carries the highest rate among the items.
  const chargeRateBps = Math.max(0, ...lines.map((l) => l.taxRateBps));
  const taxPaise = lines.reduce((a, l) => a + l.taxPaise, 0) + includedTax(shippingPaise + codFeePaise, chargeRateBps);
  return {
    lines, subtotalPaise, mrpTotalPaise, discountPaise, shippingPaise, codFeePaise, chargeRateBps, taxPaise,
    totalPaise: afterDiscount + shippingPaise + codFeePaise,
  };
}
export type PricedOrder = ReturnType<typeof priceOrder>;
