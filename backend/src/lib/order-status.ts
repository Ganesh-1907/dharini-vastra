import type { OrderStatus } from '../generated/prisma/enums.js';

/** The only moves an order may make. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PACKED', 'CANCELLED'],
  PACKED: ['SHIPPED', 'CANCELLED'],
  // A parcel that could not be delivered comes back and is cancelled by the store.
  SHIPPED: ['OUT_FOR_DELIVERY', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: ['RETURN_REQUESTED'],
  RETURN_REQUESTED: ['RETURNED', 'DELIVERED'],
  RETURNED: ['REFUNDED'],
  CANCELLED: ['REFUNDED'],
  REFUNDED: [],
};
/** Moves an admin makes by hand. The rest follow from cancelling, returning and refunding. */
export const FULFILMENT_STEPS = ['CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ['PLACED', 'CONFIRMED', 'PACKED'];
export const canMove = (from: OrderStatus, to: OrderStatus) => TRANSITIONS[from].includes(to);

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: 'Placed', CONFIRMED: 'Confirmed', PACKED: 'Packed', SHIPPED: 'Shipped',
  OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
  RETURN_REQUESTED: 'Return requested', RETURNED: 'Returned', REFUNDED: 'Refunded',
};
