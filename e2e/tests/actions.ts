import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { ADMIN, API, CUSTOMER, OWNER, SHOP } from '../env.ts';
import { admin, adminPaths, orderSteps, shop, shopPaths } from './selectors.ts';

/** Reads and prepares data through the API where the screen is not what is being tested. */
export async function api(request: APIRequestContext, method: 'get' | 'post' | 'put', path: string, token?: string, data?: object) {
  const r = await request[method](`${API}/api/v1${path}`, { headers: { 'X-Client': 'native', ...(token && { Authorization: `Bearer ${token}` }) }, ...(data && { data }) });
  const body = await r.json();
  if (!r.ok()) throw new Error(`${method} ${path}: ${r.status()} ${JSON.stringify(body)}`);
  return body;
}
let owner: string | undefined;
export const ownerToken = async (request: APIRequestContext) => (owner ??= (await api(request, 'post', '/admin/auth/login', undefined, OWNER)).accessToken as string);
let buyer: string | undefined;
export const customerToken = async (request: APIRequestContext) =>
  (buyer ??= (await api(request, 'post', '/auth/login', undefined, { identifier: CUSTOMER.email, password: CUSTOMER.password })).accessToken as string);

export const stockOf = async (request: APIRequestContext, slug: string): Promise<number> =>
  (await api(request, 'get', `/products/${slug}`)).variants.reduce((a: number, v: { stock: number }) => a + v.stock, 0);

/** An order placed through the API, ready for a story that starts later. */
export async function quickOrder(request: APIRequestContext, slug: string, deliver = false): Promise<{ id: string; number: string }> {
  const token = await customerToken(request);
  const { variants } = await api(request, 'get', `/products/${slug}`);
  await api(request, 'post', '/cart/items', token, { variantId: variants.find((v: { stock: number }) => v.stock > 0).id });
  const [address] = await api(request, 'get', '/me/addresses', token);
  const quote = await api(request, 'post', '/checkout/quote', token, { pincode: address.pincode, paymentMethod: 'COD' });
  const order = await api(request, 'post', '/orders', token, { addressId: address.id, paymentMethod: 'COD', idempotencyKey: crypto.randomUUID(), expectedTotalPaise: quote.totalPaise });
  if (deliver) {
    const t = await ownerToken(request);
    for (const status of ['CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'])
      await api(request, 'post', `/admin/orders/${order.id}/status`, t, { status, courierName: 'Test Courier', trackingNumber: 'T1' });
  }
  return order;
}

export async function logInCustomer(page: Page) {
  await page.goto(shopPaths.login);
  const s = shop(page);
  await s.identifier.fill(CUSTOMER.email);
  await s.password.fill(CUSTOMER.password);
  await s.logIn.click();
  await expect(page).not.toHaveURL(/\/login/);
}
/** A separate browser window for the owner, so both people are signed in at once. */
export async function ownerWindow(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext({ baseURL: ADMIN, locale: 'en-IN', timezoneId: 'Asia/Kolkata', reducedMotion: 'reduce' })).newPage();
  await page.goto(adminPaths.login);
  const a = admin(page);
  await a.email.fill(OWNER.email);
  await a.password.fill(OWNER.password);
  await a.logIn.click();
  await expect(a.signedIn).toBeVisible();
  return page;
}

/** Reads the on-screen code shown in test mode and enters it. */
export async function enterTestCode(page: Page, confirm: 'confirmCode' | 'trackOrder' = 'confirmCode') {
  const s = shop(page);
  const code = /\d{6}/.exec((await s.testCode.textContent()) ?? '')?.[0];
  expect(code, 'the test code should be shown on screen').toBeTruthy();
  await s.code.fill(code!);
  await s[confirm].click();
}

/** From a chosen address to the payment choice. */
export async function toPayment(page: Page) {
  await shop(page).deliverHere.click();
  await shop(page).continueToPay.click();
}

export async function addAddress(page: Page) {
  const s = shop(page);
  await s.addressName.fill('Asha Rao');
  await s.addressPhone.fill('9811122233');
  await s.addressLine.fill('24 Temple Street');
  await s.city.fill('Mysuru');
  await s.state.selectOption({ label: 'Karnataka' });
  await s.pincode.fill('570001');
  await s.saveAddress.click();
}

/** Moves an order through every step in the admin panel, checking the customer sees each one. */
export async function fulfil(ownerPage: Page, orderId: string, afterEach?: (shown: RegExp) => Promise<void>) {
  await ownerPage.goto(adminPaths.order(orderId));
  const a = admin(ownerPage);
  for (const step of orderSteps) {
    const saved = ownerPage.waitForResponse((r) => r.url().endsWith(`/admin/orders/${orderId}/status`) && r.request().method() === 'POST');
    await a.nextStep(step.button).click();
    if (/shipped/i.test(step.button.source)) {
      await a.courier.fill('Test Courier');
      await a.trackingNumber.fill('TC123456');
    }
    await a.confirmShipped.click();
    expect((await saved).ok()).toBe(true);
    await afterEach?.(step.shown);
  }
}
export const orderIdFrom = async (request: APIRequestContext, number: string): Promise<string> =>
  (await api(request, 'get', `/admin/orders?q=${number}`, await ownerToken(request))).items[0].id;
export { SHOP };
