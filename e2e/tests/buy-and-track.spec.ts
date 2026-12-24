import path from 'node:path';
import { expect, test } from '@playwright/test';
import { ROOT } from '../env.ts';
import { addAddress, api, enterTestCode, fulfil, orderIdFrom, ownerWindow, stockOf, toPayment } from './actions.ts';
import { admin, adminPaths, shop, shopPaths } from './selectors.ts';

/** The definition of done, from an empty shelf to a delivered saree. */
test('owner adds a saree, a new customer buys and tracks it, and stock falls by one', async ({ page, browser, request }) => {
  test.setTimeout(180_000);
  const name = `Browser test silk ${Date.now()}`;
  const slug = name.toLowerCase().replaceAll(' ', '-');

  const ownerPage = await ownerWindow(browser);
  await test.step('owner adds a saree with a photo', async () => {
    await ownerPage.goto(adminPaths.newProduct);
    const a = admin(ownerPage);
    await a.productName.fill(name);
    await a.category.selectOption({ label: 'Silk sarees' });
    await a.fabric.selectOption({ label: 'Mysore silk' });
    await a.price.fill('6500');
    await a.mrp.fill('7200');
    await a.photo.setInputFiles(path.join(ROOT, 'logo.png'));
    await expect(a.uploadedPhoto).toBeVisible();
    await a.colour.fill('Peacock');
    await a.colourFamily.selectOption({ label: 'Blue' });
    await a.quantity.fill('3');
    await a.publishStatus.selectOption({ label: 'Published' });
    const saved = ownerPage.waitForResponse((r) => r.url().endsWith('/admin/products') && r.request().method() === 'POST');
    await a.saveProduct.click();
    expect((await saved).status()).toBe(200);
    expect(await stockOf(request, slug)).toBe(3);
  });

  const s = shop(page);
  await test.step('customer registers with the on-screen test code', async () => {
    await page.goto(shopPaths.register);
    await s.name.fill('Asha Rao');
    await s.identifier.fill(`asha${Date.now()}@example.com`);
    await s.password.fill('SilkSaree9');
    await s.createAccount.click();
    await enterTestCode(page);
    await expect(page).not.toHaveURL(/register|verify/);
  });

  await test.step('customer wishlists it and adds it to the cart', async () => {
    await page.goto(shopPaths.product(slug));
    await expect(page.getByRole('heading', { name })).toBeVisible();
    const hearted = page.waitForResponse((r) => r.url().includes('/me/wishlist/') && r.request().method() === 'PUT');
    await s.addToWishlist.click();
    expect((await hearted).ok()).toBe(true);
    await page.goto(shopPaths.wishlist);
    await expect(page.getByText(name).first()).toBeVisible();
    await page.goto(shopPaths.product(slug));
    const added = page.waitForResponse((r) => r.url().endsWith('/cart/items') && r.request().method() === 'POST');
    await s.addToCart.click();
    expect((await added).ok()).toBe(true);
  });

  let number = '';
  await test.step('customer pays with a test payment', async () => {
    await page.goto(shopPaths.checkout);
    await addAddress(page);
    await toPayment(page);
    await s.payOnline.check();
    await s.placeOrder.click();
    await s.testPaySuccess.click();
    await expect(s.orderNumber).toBeVisible({ timeout: 20_000 });
    number = /DV-\d{4}-\d{6}/.exec((await s.orderNumber.textContent())!)![0];
    expect(await stockOf(request, slug)).toBe(2);
  });

  await test.step('owner moves it through every status while the customer watches', async () => {
    const id = await orderIdFrom(request, number);
    await fulfil(ownerPage, id, async (shown) => {
      await page.goto(shopPaths.order(id));
      await expect(s.status(shown)).toBeVisible();
    });
    await expect(page.getByText('TC123456').first()).toBeVisible();
    expect(await stockOf(request, slug)).toBe(2);
  });
  await ownerPage.context().close();
});

test('the public API and the site agree that the store is open', async ({ page, request }) => {
  const home = await api(request, 'get', '/home');
  await page.goto(shopPaths.home);
  await expect(page.getByRole('heading', { name: home.hero[0].title })).toBeVisible();
});
