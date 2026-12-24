import { CheckoutState, CouponType, OrderStatus, PaymentMethod, PaymentStatus, RefundStatus, ReturnStatus, ReturnType, ReviewStatus } from '../db.js';
import { z } from '../lib/route.js';
import { stitching } from './catalogue.js';
import { Id, optionalText, Paise, phone, pincode, text, When } from './common.js';

export const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'] as const;
export const AddressInput = z.object({
  name: text(80, 'Enter the full name.'), phone, line1: text(160, 'Enter the house number and street.'), line2: optionalText(160), landmark: optionalText(100),
  city: text(80, 'Enter the city.'), state: z.enum(STATES, 'Choose a state.'), pincode, isDefault: z.boolean().default(false),
}).openapi('AddressInput');
export const AddressSnapshot = z.object({
  name: z.string(), phone: z.string(), line1: z.string(), line2: z.string(), landmark: z.string(), city: z.string(), state: z.string(), pincode: z.string(),
}).openapi('AddressSnapshot');
export const Address = AddressSnapshot.extend({ id: Id, isDefault: z.boolean() }).openapi('Address');

export const CartLine = z.object({
  variantId: Id, productId: Id, slug: z.string(), name: z.string(), isSample: z.boolean(), colour: z.string(), colourHex: z.string(), size: z.string(), stitching,
  image: z.string().nullable(), unitPricePaise: Paise, unitMrpPaise: Paise, quantity: z.number(), saved: z.boolean(), available: z.number(), maxQuantity: z.number(),
  problem: z.enum(['out_of_stock', 'not_enough']).nullable(),
}).openapi('CartLine');
export const Delivery = z.object({
  serviceable: z.boolean(), chargePaise: Paise, freeAbovePaise: Paise.nullable(), codAvailable: z.boolean(), codFeePaise: Paise, codMaxPaise: Paise, minDays: z.number(), maxDays: z.number(),
}).openapi('Delivery');
export const Totals = z.object({
  subtotalPaise: Paise, mrpTotalPaise: Paise, discountPaise: Paise, shippingPaise: Paise, codFeePaise: Paise, taxPaise: Paise, totalPaise: Paise,
  couponError: z.string().nullable(), delivery: z.union([Delivery, z.null()]), freeAbovePaise: Paise.nullable(),
}).openapi('Totals');
export const CartView = z.object({ lines: z.array(CartLine), couponCode: z.string().nullable(), quote: Totals }).openapi('Cart');
export const CartItemsInput = z.array(z.object({ variantId: Id, quantity: z.number().int().min(1).max(10), saved: z.boolean().default(false) })).max(50);

export const HistoryStep = z.object({ status: z.enum(OrderStatus), note: z.string(), createdAt: When }).openapi('HistoryStep');
export const OrderItemView = z.object({
  id: Id, productId: Id.nullable(), slug: z.string().nullable(), variantId: Id.nullable(), name: z.string(), sku: z.string(), colour: z.string(), size: z.string(), stitching, image: z.string().nullable(),
  unitPricePaise: Paise, quantity: z.number(), discountPaise: Paise, totalPaise: Paise, review: z.object({ rating: z.number(), status: z.enum(ReviewStatus) }).nullable(),
}).openapi('OrderItem');
export const ReturnSummary = z.object({
  id: Id, type: z.enum(ReturnType), status: z.enum(ReturnStatus), reason: z.string(), adminNote: z.string(), replacementOrderId: Id.nullable(), createdAt: When,
}).openapi('ReturnSummary');
export const OrderRow = z.object({
  id: Id, number: z.string(), status: z.enum(OrderStatus), placedAt: When, totalPaise: Paise, itemCount: z.number(),
  items: z.array(z.object({ productId: Id.nullable(), name: z.string(), image: z.string().nullable(), colour: z.string(), quantity: z.number() })),
}).openapi('OrderRow');
export const OrderDetail = z.object({
  id: Id, number: z.string().nullable(), checkoutState: z.enum(CheckoutState), status: z.enum(OrderStatus), paymentMethod: z.enum(PaymentMethod),
  paymentStatus: z.enum(PaymentStatus).nullable(), reservedUntil: When.nullable(), placedAt: When.nullable(), deliveredAt: When.nullable(),
  subtotalPaise: Paise, mrpTotalPaise: Paise, discountPaise: Paise, shippingPaise: Paise, codFeePaise: Paise, taxPaise: Paise, totalPaise: Paise, couponCode: z.string().nullable(),
  address: AddressSnapshot, courierName: z.string().nullable(), trackingNumber: z.string().nullable(), trackingUrl: z.string().nullable(), cancelReason: z.string().nullable(),
  items: z.array(OrderItemView), history: z.array(HistoryStep), returns: z.array(ReturnSummary),
  refunds: z.array(z.object({ id: Id, amountPaise: Paise, status: z.enum(RefundStatus), createdAt: When })),
  canCancel: z.boolean(), returnUntil: When.nullable(), exchangeEnabled: z.boolean(), hasInvoice: z.boolean(), exchangeOfId: Id.nullable(),
}).openapi('OrderDetail');
export const PaymentSession = z.object({
  provider: z.enum(['mock', 'razorpay']), publicKey: z.string(), providerOrderId: z.string(), amountPaise: Paise, reservedUntil: When.nullable(),
  customer: z.object({ name: z.string(), email: z.string().nullable(), phone: z.string().nullable() }),
}).openapi('PaymentSession');
export const Tracking = z.object({
  number: z.string(), status: z.enum(OrderStatus), placedAt: When, history: z.array(HistoryStep), courierName: z.string().nullable(), trackingNumber: z.string().nullable(), trackingUrl: z.string().nullable(),
  city: z.string(), items: z.array(z.object({ name: z.string(), image: z.string().nullable(), colour: z.string(), quantity: z.number() })),
}).openapi('Tracking');

export const AdminOrderRow = z.object({
  id: Id, number: z.string(), status: z.enum(OrderStatus), placedAt: When, totalPaise: Paise, itemCount: z.number(), customer: z.string(), city: z.string(),
  paymentMethod: z.enum(PaymentMethod), paymentStatus: z.enum(PaymentStatus).nullable(),
}).openapi('AdminOrderRow');
export const PaymentRow = z.object({
  id: Id, orderId: Id, orderNumber: z.string().nullable(), cashDue: z.boolean().openapi({ description: 'Cash on delivery that can now be marked as collected' }), customer: z.string(), provider: z.string(), providerPaymentId: z.string().nullable(), method: z.string(), amountPaise: Paise, refundedPaise: Paise,
  status: z.enum(PaymentStatus), failureReason: z.string().nullable(), createdAt: When, capturedAt: When.nullable(),
}).openapi('PaymentRow');
export const RefundRow = z.object({
  id: Id, amountPaise: Paise, reason: z.string(), reference: z.string(), status: z.enum(RefundStatus), failureReason: z.string().nullable(), createdBy: z.string(), createdAt: When,
}).openapi('RefundRow');
export const AdminOrder = OrderDetail.omit({ canCancel: true, returnUntil: true, exchangeEnabled: true, refunds: true, number: true }).extend({
  number: z.string(), customer: z.object({ id: Id, name: z.string(), email: z.string().nullable(), phone: z.string().nullable() }), contactPhone: z.string(),
  payments: z.array(PaymentRow), refunds: z.array(RefundRow), notes: z.array(z.object({ id: Id, adminName: z.string(), body: z.string(), createdAt: When })),
  timeline: z.array(HistoryStep.extend({ actor: z.string() })), nextStatuses: z.array(z.enum(OrderStatus)),
}).openapi('AdminOrder');
export const AdminReturn = z.object({
  id: Id, type: z.enum(ReturnType), status: z.enum(ReturnStatus), reason: z.string(), comments: z.string(), refundTo: z.string(), adminNote: z.string(), createdAt: When,
  orderId: Id, orderNumber: z.string(), customer: z.string(), paidByCash: z.boolean(), cashCollected: z.boolean(), suggestedRefundPaise: Paise, replacementOrderId: Id.nullable(),
  items: z.array(z.object({ id: Id, name: z.string(), sku: z.string(), colour: z.string(), size: z.string(), image: z.string().nullable(), quantity: z.number(), restocked: z.boolean(), exchangeFor: z.string().nullable() })),
}).openapi('AdminReturn');
export const CouponInput = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, 'Use 3 to 20 letters and numbers.'), description: optionalText(200), type: z.enum(CouponType), value: z.number().int().min(1, 'Enter a value.'),
  maxDiscountPaise: z.number().int().min(1).nullable().default(null), minOrderPaise: z.number().int().min(0).default(0), usageLimit: z.number().int().min(1).nullable().default(null),
  perUserLimit: z.number().int().min(1).max(100).default(1), startsAt: z.iso.date().nullable().default(null), endsAt: z.iso.date().nullable().default(null), active: z.boolean().default(true),
}).refine((c) => c.type === 'FLAT' || c.value <= 100, { path: ['value'], message: 'A percentage cannot be more than 100.' })
  .refine((c) => !c.startsAt || !c.endsAt || c.startsAt <= c.endsAt, { path: ['endsAt'], message: 'The end date is before the start date.' }).openapi('CouponInput');
export const CouponView = z.object({
  id: Id, code: z.string(), description: z.string(), type: z.enum(CouponType), value: z.number(), maxDiscountPaise: Paise.nullable(), minOrderPaise: Paise, usageLimit: z.number().nullable(),
  perUserLimit: z.number(), usedCount: z.number(), startsAt: When.nullable(), endsAt: When.nullable(), active: z.boolean(),
}).openapi('Coupon');
