import { describe, expect, it } from 'vitest';
import { rupees, startOfIndiaDay } from '../src/lib/format.js';
import { canMove, TRANSITIONS } from '../src/lib/order-status.js';
import { allocate, couponDiscount, includedTax, priceOrder, rateFor } from '../src/lib/pricing.js';

const slabs = [{ uptoPaise: 2500_00, rateBps: 500 }, { uptoPaise: null, rateBps: 1800 }];
const base = { coupon: null, delivery: { chargePaise: 99_00, freeAbovePaise: 2999_00 }, codFeePaise: 0, slabs };

describe('pricing', () => {
  it('takes tax out of an inclusive price', () => {
    expect(includedTax(105_00, 500)).toBe(5_00);
    expect(includedTax(0, 500)).toBe(0);
  });
  it('picks the tax rate from the price after discount', () => {
    expect(rateFor(2500_00, slabs)).toBe(500);
    expect(rateFor(2500_01, slabs)).toBe(1800);
    const r = priceOrder({
      ...base, lines: [{ unitPricePaise: 2600_00, unitMrpPaise: 2600_00, quantity: 1 }], coupon: { type: 'FLAT', value: 200_00, maxDiscountPaise: null, minOrderPaise: 0 },
    });
    expect(r.lines[0]!.taxRateBps).toBe(500);
  });
  it('splits a discount without losing a paisa', () => {
    for (const [amount, weights] of [[100, [1, 1, 1]], [999, [333, 1, 77, 5]], [7, [0, 5, 5]]] as const)
      expect(allocate(amount, [...weights]).reduce((a, b) => a + b, 0)).toBe(amount);
    expect(allocate(5, [0, 0])).toEqual([0, 0]);
  });
  it('charges delivery below the free limit, counted after the coupon', () => {
    const lines = [{ unitPricePaise: 3000_00, unitMrpPaise: 3500_00, quantity: 1 }];
    expect(priceOrder({ ...base, lines }).shippingPaise).toBe(0);
    expect(priceOrder({ ...base, lines, coupon: { type: 'PERCENT', value: 10, maxDiscountPaise: null, minOrderPaise: 0 } }).shippingPaise).toBe(99_00);
  });
  it('adds up: items minus discount plus charges equals total', () => {
    const r = priceOrder({
      ...base, codFeePaise: 30_00, coupon: { type: 'PERCENT', value: 7, maxDiscountPaise: null, minOrderPaise: 0 },
      lines: [{ unitPricePaise: 333_33, unitMrpPaise: 400_00, quantity: 3 }, { unitPricePaise: 1234_56, unitMrpPaise: 1300_00, quantity: 1 }],
    });
    expect(r.totalPaise).toBe(r.lines.reduce((a, l) => a + l.totalPaise, 0) + r.shippingPaise + r.codFeePaise);
    expect(r.taxPaise).toBeLessThan(r.totalPaise);
  });
  it('caps percentage coupons and never goes below zero', () => {
    expect(couponDiscount(10000_00, { type: 'PERCENT', value: 20, maxDiscountPaise: 500_00, minOrderPaise: 0 })).toBe(500_00);
    expect(couponDiscount(100_00, { type: 'FLAT', value: 500_00, maxDiscountPaise: null, minOrderPaise: 0 })).toBe(100_00);
    expect(couponDiscount(100_00, { type: 'FLAT', value: 50_00, maxDiscountPaise: null, minOrderPaise: 200_00 })).toBe(0);
  });
  it('formats rupees the Indian way', () => {
    expect(rupees(125000_00)).toBe('₹1,25,000');
    expect(rupees(99_50)).toBe('₹99.50');
  });
  it('starts the day at midnight in India', () => {
    expect(startOfIndiaDay(new Date('2026-05-01T20:00:00Z')).toISOString()).toBe('2026-05-01T18:30:00.000Z');
    expect(startOfIndiaDay(new Date('2026-05-01T10:00:00Z')).toISOString()).toBe('2026-04-30T18:30:00.000Z');
  });
});

describe('order status rules', () => {
  it('allows the forward path and refuses jumps', () => {
    expect(canMove('PLACED', 'CONFIRMED')).toBe(true);
    expect(canMove('PLACED', 'SHIPPED')).toBe(false);
    expect(canMove('DELIVERED', 'CANCELLED')).toBe(false);
    expect(canMove('CONFIRMED', 'PLACED')).toBe(false);
    expect(TRANSITIONS.REFUNDED).toEqual([]);
  });
});
