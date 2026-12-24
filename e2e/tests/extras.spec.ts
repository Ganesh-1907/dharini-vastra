import { expect, test } from '@playwright/test';
import { adminPaths, shopPaths } from './selectors.ts';
import { logInCustomer, ownerToken, ownerWindow, quickOrder } from './actions.ts';

const COTTON = 'sample-weekday-cotton';

test('product page: PIN check, recently viewed, and a message when stock returns', async ({ page }) => {
  await page.goto(shopPaths.product(COTTON));
  await page.getByLabel('PIN code').fill('12');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByText('Enter a valid 6-digit PIN code.')).toBeVisible();
  await page.getByLabel('PIN code').fill('570001');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByText(/^Arrives/)).toBeVisible();
  await expect(page.getByText(/Cash on delivery is/)).toBeVisible();

  const gone = 'sample-evening-georgette';
  await page.goto(shopPaths.product(gone));
  const recent = page.locator('section', { has: page.getByRole('heading', { name: 'Recently viewed' }) });
  await expect(recent.getByRole('link', { name: /weekday cotton/i }).first()).toBeVisible();

  await page.getByRole('radio', { name: /midnight/i }).check({ force: true });
  await page.getByLabel(/email or mobile/i).fill('waiting@example.com');
  await page.getByRole('button', { name: 'Notify me' }).click();
  await expect(page.getByText(/We will tell you at waiting@example.com/)).toBeVisible();
});

test('wishlist and cart: save, move to cart, save for later, bring back', async ({ page }) => {
  await logInCustomer(page);
  await page.goto(shopPaths.product('sample-silk-half-saree'));
  const saved = page.waitForResponse((r) => r.url().includes('/me/wishlist/') && r.request().method() === 'PUT');
  await page.getByRole('main').getByRole('button', { name: /wishlist/i }).first().click();
  expect((await saved).ok()).toBe(true);
  await page.goto(shopPaths.wishlist);
  await page.getByRole('main').getByRole('listitem').filter({ hasText: /silk half saree/i }).getByRole('button', { name: 'Move to cart' }).click();
  // More than one colour or size, so the page asks which one.
  const ask = page.getByRole('dialog');
  await ask.getByRole('radio').or(ask.getByRole('button', { name: /stitched|, |size/i })).and(ask.locator(':enabled')).first().click();
  const add = ask.getByRole('button', { name: /add to cart|move to cart/i });
  if (await add.isVisible()) await add.click();
  await expect(page.getByText(/moved to your cart/i)).toBeVisible();

  await page.goto(shopPaths.cart);
  const line = page.getByRole('listitem').filter({ hasText: /silk half saree/i });
  await line.getByRole('button', { name: 'Save for later' }).click();
  await line.getByRole('button', { name: /move to cart/i }).click();
  await expect(line.getByRole('button', { name: 'Save for later' })).toBeVisible();
});

test('a past order: invoice, notifications, order again', async ({ page, request }) => {
  const order = await quickOrder(request, COTTON, true);
  await logInCustomer(page);
  await page.goto(shopPaths.order(order.id));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download invoice' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);

  await page.getByRole('button', { name: 'Order again' }).click();
  await expect(page.getByRole('dialog').getByText(/weekday cotton/i).first()).toBeVisible();

  await page.goto('/account/notifications');
  await expect(page.getByText(new RegExp(order.number)).first()).toBeVisible();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toHaveCount(0);
});

test('exchange: the customer picks another colour and the owner sends a replacement', async ({ page, browser, request }) => {
  const slug = 'sample-temple-border-silk';
  const order = await quickOrder(request, slug, true);
  await logInCustomer(page);
  await page.goto(shopPaths.order(order.id));
  await page.getByRole('button', { name: /return or exchange/i }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByText('Exchange', { exact: true }).click();
  await sheet.getByRole('checkbox', { name: /temple border/i }).check();
  const choice = sheet.getByLabel('Exchange for');
  await choice.selectOption(await choice.locator('option:not([disabled])').first().getAttribute('value'));
  await sheet.getByLabel(/what is the reason/i).selectOption({ index: 1 });
  await sheet.getByRole('button', { name: 'Request exchange' }).click();
  await expect(page.getByText(/exchange, asked for on/i)).toBeVisible();

  const owner = await ownerWindow(browser);
  await owner.goto(adminPaths.returns);
  for (const [button, step] of [[/^approve/i, 'decide'], [/^mark as received$/i, 'receive'], [/^send replacement$/i, 'replace']] as const) {
    const done = owner.waitForResponse((r) => r.url().includes('/admin/returns/') && r.request().method() === 'POST');
    await owner.getByRole('main').getByRole('button', { name: button }).first().click();
    const dialog = owner.getByRole('dialog');
    if (await dialog.waitFor({ timeout: 1500 }).then(() => true, () => false)) await dialog.getByRole('button', { name: /approve|received|replacement|exchange/i }).last().click();
    expect((await done).ok(), step).toBe(true);
  }
  await expect(owner).toHaveURL(new RegExp(`/orders/(?!${order.id})`));
  await expect(owner.getByRole('heading', { name: /DV-/ })).toBeVisible();
  await owner.context().close();
});

test('owner collects cash only once delivered, and the audit log shows it', async ({ browser, request }) => {
  const waiting = await quickOrder(request, COTTON);
  const done = await quickOrder(request, COTTON, true);
  await ownerToken(request);
  const owner = await ownerWindow(browser);
  await owner.goto(adminPaths.payments);
  const row = (n: string) => owner.getByRole('row', { name: new RegExp(n) });
  await expect(row(waiting.number)).toBeVisible();
  await expect(row(waiting.number).getByRole('button', { name: /mark cash collected/i })).toHaveCount(0);
  await row(done.number).getByRole('button', { name: /mark cash collected/i }).click();
  await owner.getByRole('dialog').getByRole('button', { name: /mark cash collected/i }).click();
  await expect(row(done.number).getByRole('button', { name: /mark cash collected/i })).toHaveCount(0);

  await owner.getByRole('link', { name: 'Audit log' }).click();
  await expect(owner.getByRole('heading', { name: 'Audit log' })).toBeVisible();
  await expect(owner.getByText(/cash/i).first()).toBeVisible();
  await owner.context().close();
});
