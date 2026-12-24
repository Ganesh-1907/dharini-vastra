import { expect, test, type Page } from '@playwright/test';
import { api, ownerWindow } from './actions.ts';

let p: Page;
test.beforeEach(async ({ browser }) => { p = await ownerWindow(browser); });
test.afterEach(async () => { await p.context().close(); });
const saved = (path: RegExp, method: string) => p.waitForResponse((r) => path.test(r.url()) && r.request().method() === method && r.ok());
const names = (page: Page, section: string) => page.getByRole('region', { name: section, exact: true }).getByRole('heading', { level: 3 }).allTextContents();

test('trending: add, reorder and take out products from the admin panel', async ({ page }) => {
  await p.goto('/home/trending');
  await p.getByRole('button', { name: 'Add products' }).click();
  const dialog = p.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('crepe');
  await dialog.getByRole('button', { name: 'Search' }).click();
  await Promise.all([saved(/\/admin\/home\/trending/, 'PUT'), dialog.getByRole('button', { name: 'Add Crepe silk' }).click()]);
  await expect(dialog.getByText('Added')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await Promise.all([saved(/\/admin\/home\/trending/, 'PUT'), p.getByRole('button', { name: 'Move Crepe silk down' }).click()]);
  await Promise.all([saved(/\/admin\/home\/trending/, 'PUT'), p.getByRole('button', { name: 'Take Gold zari lattice out' }).click()]);
  await page.goto('/');
  await expect.poll(() => names(page, 'Trending')).toEqual(['Red zari lattice', 'Crepe silk', 'Rose zari lattice', 'Purple zari lattice']);
  await page.getByRole('link', { name: 'See all trending' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Trending' })).toBeVisible();
  await expect(page.getByText('4 items')).toBeVisible();
});

test('a category and a fabric added while adding a saree reach the shop', async ({ page, request }) => {
  await p.goto('/products/new');
  for (const [button, name, field] of [['Add a new category', 'Wedding lehengas', 'Category'], ['Add a new fabric', 'Tissue silk', 'Fabric or weave']] as const) {
    await p.getByRole('button', { name: button }).click();
    await p.getByRole('dialog').getByLabel('Name').fill(name);
    await Promise.all([saved(/\/admin\/groups\//, 'POST'), p.getByRole('dialog').getByRole('button', { name: /^save/i }).click()]);
    await expect(p.getByLabel(field, { exact: true }).locator('option:checked')).toHaveText(name);
  }
  expect((await api(request, 'get', '/site')).categories.at(-1).name).toBe('Wedding lehengas');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Shop by category' }).getByRole('link', { name: 'Wedding lehengas' })).toBeVisible();
  await page.goto('/shop');
  await expect(page.getByRole('checkbox', { name: 'Wedding lehengas' }).first()).toBeAttached();
  await expect(page.getByRole('group', { name: 'Colour' })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Under ₹2,000' }).first().click();
  await expect(page).toHaveURL(/maxPrice=2000/);
  await expect(page.getByRole('status').filter({ hasText: '1 item' })).toBeVisible();
});

test('contact details and social pages from settings show in the footer, but not on the login pages', async ({ page }) => {
  await p.goto('/settings/store');
  await p.getByLabel('Email', { exact: true }).fill('hello@example.com');
  await p.getByLabel('Phone', { exact: true }).fill('+91 98765 43210');
  for (const [label, url] of [['Instagram', 'https://www.instagram.com/example'], ['Facebook', 'https://www.facebook.com/example'], ['YouTube', 'https://www.youtube.com/@example'], ['Twitter (X)', 'https://x.com/example']] as const) await p.getByLabel(label, { exact: true }).fill(url);
  await Promise.all([saved(/\/admin\/settings/, 'PATCH'), p.getByRole('button', { name: /^save/i }).first().click()]);
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('link', { name: 'hello@example.com' })).toHaveAttribute('href', 'mailto:hello@example.com');
  await expect(footer.locator('a[href^="tel:"]')).toBeVisible();
  await expect(footer.getByRole('link', { name: 'YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/@example');
  await expect(footer.getByRole('link', { name: 'Twitter' })).toHaveAttribute('href', 'https://x.com/example');
  for (const path of ['/login', '/register', '/forgot-password']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(footer).toHaveCount(0);
  }
});
