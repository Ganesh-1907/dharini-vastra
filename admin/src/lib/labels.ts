import type { OrderStatus, PaymentMethod, PaymentStatus, ProductStatus, ReturnStatus, ReviewStatus, Role, Stitching } from '@/api/types';

export type Tone = 'plain' | 'good' | 'warn' | 'danger' | 'info';
type Labels<T extends string> = Record<T, { label: string; tone: Tone }>;

export const ORDER_STATUS: Labels<OrderStatus> = {
  PLACED: { label: 'Placed', tone: 'warn' },
  CONFIRMED: { label: 'Confirmed', tone: 'info' },
  PACKED: { label: 'Packed', tone: 'info' },
  SHIPPED: { label: 'Shipped', tone: 'info' },
  OUT_FOR_DELIVERY: { label: 'Out for delivery', tone: 'info' },
  DELIVERED: { label: 'Delivered', tone: 'good' },
  CANCELLED: { label: 'Cancelled', tone: 'plain' },
  RETURN_REQUESTED: { label: 'Return requested', tone: 'warn' },
  RETURNED: { label: 'Returned', tone: 'plain' },
  REFUNDED: { label: 'Refunded', tone: 'plain' },
};
export const PAYMENT_STATUS: Labels<PaymentStatus> = {
  CREATED: { label: 'Not finished', tone: 'plain' },
  CAPTURED: { label: 'Paid', tone: 'good' },
  FAILED: { label: 'Failed', tone: 'danger' },
  COD_DUE: { label: 'Cash due', tone: 'warn' },
  COD_COLLECTED: { label: 'Cash collected', tone: 'good' },
  PARTIALLY_REFUNDED: { label: 'Partly refunded', tone: 'info' },
  REFUNDED: { label: 'Refunded', tone: 'plain' },
  VOID: { label: 'Cancelled', tone: 'plain' },
};
export const REFUND_STATUS: Labels<'PENDING' | 'PROCESSED' | 'FAILED'> = {
  PENDING: { label: 'In progress', tone: 'warn' },
  PROCESSED: { label: 'Refunded', tone: 'good' },
  FAILED: { label: 'Failed', tone: 'danger' },
};
export const RETURN_STATUS: Labels<ReturnStatus> = {
  REQUESTED: { label: 'Needs an answer', tone: 'warn' },
  APPROVED: { label: 'Waiting for the item', tone: 'info' },
  RECEIVED: { label: 'Item received', tone: 'warn' },
  COMPLETED: { label: 'Completed', tone: 'good' },
  REJECTED: { label: 'Rejected', tone: 'plain' },
};
export const REVIEW_STATUS: Labels<ReviewStatus> = {
  PENDING: { label: 'Waiting', tone: 'warn' },
  APPROVED: { label: 'Shown in store', tone: 'good' },
  REJECTED: { label: 'Hidden', tone: 'plain' },
};
export const PRODUCT_STATUS: Labels<ProductStatus> = {
  PUBLISHED: { label: 'Published', tone: 'good' },
  DRAFT: { label: 'Draft', tone: 'warn' },
  ARCHIVED: { label: 'Archived', tone: 'plain' },
};
export const STOCK_STATE: Labels<'in' | 'low' | 'out'> = {
  in: { label: 'In stock', tone: 'good' },
  low: { label: 'Low', tone: 'warn' },
  out: { label: 'Out of stock', tone: 'danger' },
};
export const PAYMENT_METHOD: Record<PaymentMethod, string> = { ONLINE: 'Paid online', COD: 'Cash on delivery', NONE: 'Nothing to pay' };
export const STITCHING: Record<Stitching, string> = { NOT_APPLICABLE: 'Not needed', UNSTITCHED: 'Unstitched', STITCHED: 'Stitched' };
export const ROLE: Record<Role, string> = { OWNER: 'Owner', STAFF: 'Staff' };

export const variantName = (v: { colour: string; size: string; stitching?: Stitching }) =>
  [v.colour, v.size, v.stitching && v.stitching !== 'NOT_APPLICABLE' ? STITCHING[v.stitching].toLowerCase() : ''].filter(Boolean).join(', ');
