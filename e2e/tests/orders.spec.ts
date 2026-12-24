import { expect, test } from '@playwright/test';
import { CUSTOMER } from '../env.ts';
import { api, customerToken, enterTestCode, logInCustomer, ownerToken, ownerWindow, quickOrder, stockOf, toPayment } from './actions.ts';
import { admin, adminPaths, shop, shopPaths } from './selectors.ts';

const SAREE = 'sample-weekday-cotton';

test('guest tracks an order with its number, mobile number and code', async ({ page, request }) => {
  const order = await quickOrder(request, SAREE);
  await page.goto(shopPaths.track);
  const s = shop(page);
  await s.trackNumber.fill(order.number);
  await s.trackPhone.fill(CUSTOMER.phone);
  await s.sendCode.click();
  await enterTestCode(page, 'trackOrder');
  await expect(page.getByText(order.number).first()).toBeVisible();
  await expect(s.status(/placed/i)).toBeVisible();
});

test('customer uses a coupon, pays cash on delivery, then cancels', async ({ page, request }) => {
  const token = await customerToken(request);
  const { variants } = await api(request, 'get', '/products/sample-crepe-silk');
  const variant = variants.find((v: { stock: number }) => v.stock > 1);
  const before = await stockOf(request, 'sample-crepe-silk');
  await api(request, 'post', '/cart/items', token, { variantId: variant.id });

  await logInCustomer(page);
  await page.goto(shopPaths.cart);
  const s = shop(page);
  await s.coupon.fill('WELCOME10');
  await s.applyCoupon.click();
  await expect(page.getByText(/WELCOME10/).first()).toBeVisible();
  // 10% of ₹9,800
  await expect(page.getByText(/₹980\b/).first()).toBeVisible();

  await s.goToCheckout.click();
  await toPayment(page);
  await s.payCash.check();
  await s.placeOrder.click();
  await expect(s.orderNumber).toBeVisible();
  expect(await stockOf(request, 'sample-crepe-silk')).toBe(before - 1);

  const [latest] = (await api(request, 'get', '/orders', token)).items;
  await page.goto(shopPaths.order(latest.id));
  await s.cancelOrder.click();
  await s.reason.selectOption({ index: 1 });
  await s.confirmCancel.click();
  await expect(s.status(/cancelled/i)).toBeVisible();
  await expect.poll(() => stockOf(request, 'sample-crepe-silk')).toBe(before);
});

test('customer returns a delivered saree and the owner refunds it', async ({ page, browser, request }) => {
  const order = await quickOrder(request, SAREE, true);
  const t = await ownerToken(request);
  const { payments } = await api(request, 'get', `/admin/orders/${order.id}`, t);
  await api(request, 'post', `/admin/payments/${payments[0].id}/collected`, t);
  const before = await stockOf(request, SAREE);

  await logInCustomer(page);
  await page.goto(shopPaths.order(order.id));
  const s = shop(page);
  await s.returnOrExchange.click();
  await s.returnItem.check();
  await s.reason.selectOption({ index: 1 });
  await s.refundTo.fill('asha@upi');
  await s.sendRequest.click();
  await expect(s.status(/return requested/i)).toBeVisible();

  const ownerPage = await ownerWindow(browser);
  await ownerPage.goto(adminPaths.returns);
  const a = admin(ownerPage);
  const answered = (step: string) => ownerPage.waitForResponse((r) => r.url().endsWith(`/${step}`) && r.request().method() === 'POST');
  const press = async (step: string, open: typeof a.approve, confirm: RegExp, fill?: () => Promise<void>) => {
    const done = answered(step);
    await open.click();
    await fill?.();
    if (await ownerPage.getByRole('dialog').isVisible()) await a.confirmDialog(confirm).click();
    expect((await done).ok()).toBe(true);
  };
  await press('decide', a.approve, /approve/i);
  await press('receive', a.received, /^mark as received$/i, () => ownerPage.getByRole('checkbox', { name: /back in stock/i }).check());
  await press('refund', a.refund, /refund/i, () => ownerPage.getByLabel(/reference/i).fill('UPI-TEST-1'));

  await page.reload();
  await expect(s.status(/refunded/i)).toBeVisible();
  expect(await stockOf(request, SAREE)).toBe(before + 1);
  await ownerPage.context().close();
});
