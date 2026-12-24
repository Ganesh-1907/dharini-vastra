export const rupees = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const percentOff = (price: number, mrp: number) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);
const zone = { timeZone: 'Asia/Kolkata' } as const;
export const date = (iso: string | Date) => new Date(iso).toLocaleDateString('en-IN', { ...zone, day: 'numeric', month: 'short', year: 'numeric' });
export const dateTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { ...zone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
/** Earliest and latest arrival for a delivery estimate. */
export const arrival = (min: number, max: number) => {
  const d = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-IN', { ...zone, day: 'numeric', month: 'short' });
  return min === max ? d(min) : `${d(min)} to ${d(max)}`;
};
export const metres = (cm: number) => `${(cm / 100).toLocaleString('en-IN')} m`;
export const phoneText = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');
export const STATUS: Record<string, string> = {
  PLACED: 'Placed', CONFIRMED: 'Confirmed', PACKED: 'Packed', SHIPPED: 'Shipped', OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled', RETURN_REQUESTED: 'Return requested', RETURNED: 'Returned', REFUNDED: 'Refunded',
};
export const stitchingText = (s: string) => (s === 'STITCHED' ? 'Stitched' : s === 'UNSTITCHED' ? 'Unstitched' : '');
/** "Red, M, stitched": the choice a customer made, without empty parts. */
export const choiceText = (v: { colour: string; size: string; stitching: string }) =>
  [v.colour, /free size/i.test(v.size) ? '' : v.size, stitchingText(v.stitching).toLowerCase()].filter(Boolean).join(', ');
