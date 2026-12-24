import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN, API, CUSTOMER, OWNER, ROOT, SHOP } from '../env.ts';
import { api, customerToken, quickOrder } from './actions.ts';
import { adminPaths, shopPaths } from './selectors.ts';

/** Saves the main screens at phone and desktop widths in both themes to e2e/screenshots. */
const sizes = [{ width: 360, height: 780 }, { width: 1440, height: 900 }];
const themes = ['light', 'dark'] as const;
const PRODUCT = 'temple-border-silk';

/** Scrolls once so lazy pictures load and scroll reveals finish. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    scrollTo(0, 0);
    await document.fonts.ready;
  });
  await page.waitForTimeout(300);
}
async function shoot(page: Page, group: string, base: string, screens: Record<string, string>, label: string) {
  for (const [name, url] of Object.entries(screens)) {
    await page.goto(base + url);
    await settle(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect.soft(overflow, `${group} ${name} at ${label} should not scroll sideways`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: path.join(ROOT, 'e2e/screenshots', group, `${name}-${label}.png`), fullPage: true });
  }
}

for (const size of sizes) {
  for (const theme of themes) {
    const label = `${size.width}-${theme}`;
    test(`shop screens ${label}`, async ({ browser, request }) => {
      test.setTimeout(180_000);
      const order = await quickOrder(request, 'weekday-cotton');
      const { variants } = await api(request, 'get', `/products/${PRODUCT}`);
      await api(request, 'post', '/cart/items', await customerToken(request), { variantId: variants[0].id });
      const context = await browser.newContext({ viewport: size, colorScheme: theme, reducedMotion: 'reduce', locale: 'en-IN' });
      await context.addInitScript((t) => localStorage.setItem('dv-theme', t), theme);
      const page = await context.newPage();
      await shoot(page, 'shop', SHOP, {
        home: shopPaths.home, shop: shopPaths.shop, product: shopPaths.product(PRODUCT), login: shopPaths.login, register: shopPaths.register, track: shopPaths.track, care: shopPaths.page('saree-care'), missing: '/no-such-page/here',
      }, label);
      // The same cookie and note that the login form would leave.
      await page.evaluate(() => localStorage.setItem('dv-has-session', '1'));
      const login = await context.request.post(`${API}/api/v1/auth/login`, { headers: { 'X-Client': 'web' }, data: { identifier: CUSTOMER.email, password: CUSTOMER.password } });
      expect(login.ok()).toBe(true);
      await shoot(page, 'shop', SHOP, {
        cart: shopPaths.cart, checkout: shopPaths.checkout, wishlist: shopPaths.wishlist, account: shopPaths.account, orders: shopPaths.orders, order: shopPaths.order(order.id),
      }, label);
      await context.close();
    });

    test(`admin screens ${label}`, async ({ browser, request }) => {
      test.setTimeout(180_000);
      const order = await quickOrder(request, 'loop-joined-pallu');
      const context = await browser.newContext({ viewport: size, colorScheme: theme, reducedMotion: 'reduce', locale: 'en-IN' });
      await context.addInitScript((t) => localStorage.setItem('dv-admin-theme', t), theme);
      const page = await context.newPage();
      await shoot(page, 'admin', ADMIN, { login: adminPaths.login }, label);
      const login = await context.request.post(`${API}/api/v1/admin/auth/login`, { headers: { 'X-Client': 'web' }, data: OWNER });
      expect(login.ok()).toBe(true);
      await shoot(page, 'admin', ADMIN, {
        dashboard: adminPaths.dashboard, products: adminPaths.products, 'new-product': adminPaths.newProduct, inventory: adminPaths.inventory, orders: adminPaths.orders, order: adminPaths.order(order.id),
        returns: adminPaths.returns, payments: adminPaths.payments, customers: adminPaths.customers, content: adminPaths.content, home: '/home/trending', categories: '/groups/categories', coupons: adminPaths.coupons, settings: adminPaths.settings,
      }, label);
      await context.close();
    });
  }
}
