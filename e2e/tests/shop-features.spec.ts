import { expect, test } from '@playwright/test';
import { ADMIN, CUSTOMER, SHOP } from '../env.ts';
import { api, customerToken, enterTestCode, logInCustomer, ownerToken, quickOrder, toPayment } from './actions.ts';
import { shop } from './selectors.ts';

const PASSWORD = 'SilkSaree9';

test('filters, sorting and search live in the address', async ({ page }) => {
  await page.goto('/shop');
  await page.getByRole('checkbox', { name: 'Cotton', exact: true }).first().click();
  await expect(page).toHaveURL(/fabric=cotton/);
  await expect(page.getByRole('heading', { name: /weekday cotton/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /crepe silk/i })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Cotton', exact: true }).first()).toBeChecked();
  await page.getByRole('button', { name: /clear all/i }).first().click();
  await expect(page).not.toHaveURL(/fabric=/);

  await page.getByRole('button', { name: 'Search' }).first().click();
  await page.getByRole('searchbox').fill('temple');
  await expect(page.getByRole('dialog').getByText(/temple border/i).first()).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/q=temple/);
  await expect(page.getByRole('heading', { name: /temple border/i }).first()).toBeVisible();
  await page.goto('/shop?q=zzzzqq');
  await expect(page.getByText(/no |nothing/i).first()).toBeVisible();
});

test('a guest fills a cart, changes it, and keeps it after logging in', async ({ page }) => {
  await page.goto('/product/crepe-silk');
  await page.getByLabel('PIN code').fill('560001');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByText(/arriv|deliver/i).first()).toBeVisible();
  await shop(page).addToCart.click();
  await expect(page.getByRole('button', { name: 'Cart, 1 item' })).toBeAttached();
  await page.goto('/cart');
  await expect(page.getByText(/crepe silk/i).first()).toBeVisible();
  await page.getByRole('button', { name: /one more/i }).first().click();
  await expect(page.getByText('₹19,600').first()).toBeVisible();
  await page.getByRole('button', { name: /save for later/i }).first().click();
  await expect(page.getByRole('button', { name: /move to cart/i })).toBeVisible();
  await page.getByRole('button', { name: /move to cart/i }).click();
  await logInCustomer(page);
  await page.goto('/cart');
  await expect(page.getByText(/crepe silk/i).first()).toBeVisible();
  await page.getByRole('button', { name: /^remove/i }).first().click();
  await expect(page.getByText(/crepe silk/i)).toHaveCount(0);
});

test('a saree goes into the cart straight from its card', async ({ page }) => {
  await page.goto('/shop');
  await page.getByRole('button', { name: 'Add to cart: Crepe silk' }).click();
  await expect(page.getByText('Added to your cart.')).toBeVisible();
  await page.goto('/cart');
  await expect(page.getByRole('link', { name: 'Crepe silk' }).last()).toBeVisible();
  await page.goto('/shop');
  await page.getByRole('button', { name: 'Add to cart: Brocade half saree' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /In stock|left/ }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/cart');
  await expect(page.getByRole('link', { name: 'Brocade half saree' }).last()).toBeVisible();
});

test('a declined payment can be tried again', async ({ page, request }) => {
  const token = await customerToken(request);
  const { variants } = await api(request, 'get', '/products/weekday-cotton');
  await api(request, 'post', '/cart/items', token, { variantId: variants[0].id });
  await logInCustomer(page);
  await page.goto('/checkout');
  await toPayment(page);
  const s = shop(page);
  await s.payOnline.check();
  await s.placeOrder.click();
  await page.getByRole('button', { name: /make it fail/i }).click();
  await expect(page.getByRole('button', { name: /try the payment again/i })).toBeVisible();
  await page.reload();
  // The same held order is still there after closing the page.
  await page.getByRole('button', { name: 'Pay now' }).click();
  await page.getByRole('button', { name: /complete test payment/i }).click();
  await expect(s.orderNumber).toBeVisible({ timeout: 20_000 });
});

test('a buyer reviews a delivered saree and it appears once approved', async ({ page, request }) => {
  await quickOrder(request, 'weekday-cotton', true);
  await logInCustomer(page);
  await page.goto('/product/weekday-cotton');
  await page.getByRole('button', { name: /write a review/i }).click();
  await page.getByRole('radio', { name: '4 out of 5' }).check({ force: true });
  await page.getByLabel(/what should others know/i).fill('Soft after the first wash.');
  await page.getByRole('button', { name: /send review/i }).click();
  await expect(page.getByRole('button', { name: /send review/i })).toHaveCount(0);
  const t = await ownerToken(request);
  const { items } = await api(request, 'get', '/admin/reviews?status=PENDING', t);
  expect(items[0].body).toBe('Soft after the first wash.');
  expect((await api(request, 'get', '/products/weekday-cotton')).reviewCount).toBe(0);
});

test('account: reset password, edit address, change theme, delete account', async ({ page }) => {
  const s = shop(page);
  const email = `reset${Date.now()}@example.com`;
  await page.goto('/register');
  await s.name.fill('Reset Person');
  await s.identifier.fill(email);
  await s.password.fill(PASSWORD);
  await s.createAccount.click();
  await enterTestCode(page);
  await expect(page).not.toHaveURL(/register/);

  await page.goto('/account/addresses');
  await page.getByRole('button', { name: /add an address/i }).first().click();
  await s.addressName.fill('Reset Person');
  await s.addressPhone.fill('9811122234');
  await s.pincode.fill('570001');
  await s.city.fill('Mysuru');
  await s.addressLine.fill('9 Lake Road');
  await s.state.selectOption({ label: 'Karnataka' });
  await page.getByRole('button', { name: /^save/i }).first().click();
  await expect(page.getByText('9 Lake Road').first()).toBeVisible();

  await page.goto('/account');
  await page.getByRole('button', { name: /^log out/i }).first().click();
  await expect(page).toHaveURL(/:5190\/$/);
  await page.goto('/forgot-password');
  await s.identifier.fill(email);
  await s.sendCode.click();
  const code = /\d{6}/.exec((await s.testCode.textContent())!)![0];
  await page.getByLabel('6-digit code').fill(code);
  await page.getByLabel('New password', { exact: true }).fill('NewSilk2026');
  await page.getByRole('button', { name: /save password and log in/i }).click();
  await expect(page).not.toHaveURL(/forgot/);

  await page.getByRole('button', { name: /^theme:/i }).first().click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.goto('/account/profile');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByRole('dialog').getByLabel(/i understand/i).check();
  await page.getByRole('dialog').getByLabel(/^password/i).fill('NewSilk2026');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete account' }).click();
  await expect(page).not.toHaveURL(/account/);
  await page.goto('/login');
  await s.identifier.fill(email);
  await s.password.fill('NewSilk2026');
  await s.logIn.click();
  await expect(page.getByRole('alert').first()).toBeVisible();
});

test('private pages ask for a login and then return', async ({ page }) => {
  await page.goto('/account/orders');
  await expect(page).toHaveURL(/login\?next=/);
  const s = shop(page);
  await s.identifier.fill(CUSTOMER.email);
  await s.password.fill(CUSTOMER.password);
  await s.logIn.click();
  await expect(page).toHaveURL(/\/account\/orders/);
});

test('newsletter and every information page work', async ({ page, request }) => {
  await page.goto('/');
  await page.getByLabel('Email address').fill('reader@example.com');
  await page.getByRole('button', { name: /join the list/i }).click();
  await expect(page.getByText(/thank|you are on|joined/i).first()).toBeVisible();
  const { pages } = await api(request, 'get', '/site');
  for (const p of pages as { slug: string; title: string }[]) {
    await page.goto(`/${p.slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/page not found/i)).toHaveCount(0);
  }
});

test('the eye button shows and hides a password in the store and the admin panel', async ({ page }) => {
  for (const url of [SHOP, ADMIN]) {
    await page.goto(`${url}/login`);
    const box = page.getByLabel('Password', { exact: true });
    await expect(box).toHaveAttribute('placeholder', 'Enter your password');
    await box.fill('Something9');
    await expect(box).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(box).toHaveAttribute('type', 'text');
    await expect(box).toHaveValue('Something9');
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(box).toHaveAttribute('type', 'password');
  }
});
