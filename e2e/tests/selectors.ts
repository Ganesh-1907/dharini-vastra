import type { Locator, Page } from '@playwright/test';

/**
 * Every address and visible name the browser tests rely on.
 * The pages were still being built when this was written, so adjust names HERE, not in the tests.
 */
export const shopPaths = {
  home: '/', shop: '/shop', product: (slug: string) => `/product/${slug}`, cart: '/cart', checkout: '/checkout', login: '/login', register: '/register',
  wishlist: '/wishlist', account: '/account', orders: '/account/orders', order: (id: string) => `/account/orders/${id}`, track: '/track', page: (slug: string) => `/${slug}`,
};
export const adminPaths = {
  login: '/login', dashboard: '/', products: '/products', newProduct: '/products/new', inventory: '/inventory', orders: '/orders', order: (id: string) => `/orders/${id}`,
  returns: '/returns', payments: '/payments', customers: '/customers', content: '/content', coupons: '/coupons', settings: '/settings',
};

const button = (p: Page | Locator, name: RegExp) => p.getByRole('button', { name }).first();
const field = (p: Page | Locator, name: RegExp) => p.getByLabel(name).first();

export const shop = (p: Page) => ({
  // Login and registration
  name: field(p, /^(your |full )?name/i),
  identifier: field(p, /email or mobile/i),
  password: field(p, /^password/i),
  createAccount: button(p, /create account/i),
  logIn: button(p, /^log in$/i),
  /** The labelled note that shows the code while no real messages are sent. */
  testCode: p.getByTestId('test-code'),
  code: field(p, /code/i),
  confirmCode: button(p, /verify|confirm/i),
  // Product
  addToWishlist: button(p, /add .*to wishlist|^wishlist$/i),
  addToCart: button(p, /^add to cart$/i),
  stockNote: p.getByText(/only \d+ left|in stock|out of stock/i).first(),
  // Cart
  coupon: field(p, /coupon/i),
  applyCoupon: button(p, /^apply/i),
  goToCheckout: p.getByRole('link', { name: /check ?out/i }).or(p.getByRole('button', { name: /check ?out/i })).first(),
  // Address
  addressName: field(p, /^(full )?name/i),
  addressPhone: field(p, /mobile/i),
  addressLine: field(p, /house|street|address line 1/i),
  city: field(p, /city/i),
  state: field(p, /state/i),
  pincode: field(p, /pin ?code/i),
  saveAddress: button(p, /save address/i),
  deliverHere: button(p, /^deliver here$/i),
  continueToPay: button(p, /^continue to payment$/i),
  // Payment
  payOnline: p.getByRole('radio', { name: /online|upi/i }).first(),
  payCash: p.getByRole('radio', { name: /cash on delivery/i }).first(),
  placeOrder: button(p, /^place order$|^continue to pay ₹/i),
  testPaySuccess: button(p, /complete test payment/i),
  orderNumber: p.getByText(/DV-\d{4}-\d{6}/).first(),
  // Orders
  cancelOrder: button(p, /cancel order/i),
  reason: field(p, /reason|why/i),
  confirmCancel: button(p.getByRole('dialog'), /cancel order|yes/i),
  returnOrExchange: p.getByRole('button', { name: /return or exchange/i }).or(p.getByRole('link', { name: /return or exchange/i })).first(),
  returnItem: p.getByRole('dialog').getByRole('checkbox').first(),
  refundTo: field(p, /upi/i),
  sendRequest: button(p, /^request return$/i),
  // Tracking
  trackNumber: field(p, /order number/i),
  trackPhone: field(p, /mobile/i),
  sendCode: button(p, /send code|get code/i),
  trackOrder: button(p, /^show my order$/i),
  status: (label: RegExp) => p.getByText(label).first(),
});

export const admin = (p: Page) => ({
  email: field(p, /email/i),
  password: field(p, /^password/i),
  logIn: button(p, /^log in$/i),
  signedIn: p.getByRole('heading', { name: /dashboard|today/i }).first(),
  // Product form
  productName: field(p, /^(product )?name/i),
  category: field(p, /^category/i),
  fabric: field(p, /^fabric/i),
  price: field(p, /selling price|^price/i),
  mrp: field(p, /^mrp/i),
  photo: p.locator('input[type="file"][accept*="image"]').first(),
  uploadedPhoto: p.locator('img[src*="/media/"]').first(),
  colour: field(p, /^colour name$/i),
  colourFamily: field(p, /colour family/i),
  quantity: field(p, /^opening quantity$/i),
  publishStatus: field(p, /^status/i),
  saveProduct: button(p, /^save product$/i),
  // Orders
  nextStep: (label: RegExp) => button(p, label),
  courier: field(p, /courier/i),
  trackingNumber: field(p, /tracking number/i),
  confirmShipped: button(p.getByRole('dialog'), /^mark as/i),
  approve: button(p, /^approve/i),
  received: button(p, /^mark as received$/i),
  refund: button(p, /^refund/i),
  confirmDialog: (label: RegExp) => button(p.getByRole('dialog'), label),
});

/** Button names for each step an order takes in the admin panel. */
export const orderSteps = [
  { button: /^mark as confirmed/i, shown: /confirmed/i },
  { button: /^mark as packed/i, shown: /packed/i },
  { button: /^mark as shipped/i, shown: /shipped/i },
  { button: /^mark as out for delivery/i, shown: /out for delivery/i },
  { button: /^mark as delivered/i, shown: /delivered/i },
];
