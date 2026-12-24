import { expect, test, type Page } from '@playwright/test';
import { api, ownerToken, ownerWindow, quickOrder } from './actions.ts';

let p: Page;
test.beforeEach(async ({ browser }) => { p = await ownerWindow(browser); });
test.afterEach(async () => { await p.context().close(); });
const dialog = () => p.getByRole('dialog');
const press = (name: RegExp | string) => p.getByRole('button', { name }).first().click();
/** Presses a button and checks that the server accepted the change. */
async function saves(method: string, path: RegExp, action: () => Promise<unknown>) {
  const done = p.waitForResponse((r) => path.test(r.url()) && r.request().method() === method);
  await action();
  const r = await done;
  expect(r.status(), await r.text().catch(() => '')).toBeLessThan(300);
}

test('coupons: add, edit without moving the dates, delete', async ({ request }) => {
  await p.goto('/coupons');
  await press(/add coupon/i);
  await dialog().getByLabel('Code').fill('DIWALI15');
  await dialog().getByLabel('Percentage off').fill('15');
  await dialog().getByLabel('First day').fill('2026-12-01');
  await dialog().getByLabel('Last day').fill('2027-01-31');
  await saves('POST', /\/admin\/coupons$/, () => dialog().getByRole('button', { name: /save coupon/i }).click());
  const find = async () => (await api(request, 'get', '/admin/coupons', await ownerToken(request))).find((c: { code: string }) => c.code === 'DIWALI15');
  const before = await find();
  await p.getByRole('row', { name: /DIWALI15/ }).or(p.getByRole('listitem').filter({ hasText: 'DIWALI15' })).first().getByRole('button', { name: /edit/i }).click();
  await saves('PUT', /\/admin\/coupons\//, () => dialog().getByRole('button', { name: /save coupon/i }).click());
  const after = await find();
  expect([after.startsAt, after.endsAt]).toEqual([before.startsAt, before.endsAt]);
  await press(/delete DIWALI15/i);
  await saves('DELETE', /\/admin\/coupons\//, () => dialog().getByRole('button', { name: /delete coupon/i }).click());
});

test('content: an edited hero slide, group and page reach the store', async ({ page }) => {
  await p.goto('/content/hero');
  await press('Edit');
  await dialog().getByLabel('Title').fill('Silk for the season');
  await saves('PUT', /\/admin\/content\//, () => dialog().getByRole('button', { name: /^save/i }).click());
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Silk for the season' })).toHaveCount(1);

  await p.goto('/groups/fabrics');
  await press(/^add /i);
  await dialog().getByLabel('Name').fill('Tussar');
  await saves('POST', /\/admin\/groups\//, () => dialog().getByRole('button', { name: /^save/i }).click());

  await p.goto('/content/pages');
  await p.getByRole('main').getByRole('link', { name: /returns/i }).first().click();
  await p.getByLabel('Page text').fill('## Seven days\n\nBring it back with its **tags**.');
  await saves('PUT', /\/admin\/content\//, () => press(/save page/i));
  await page.goto('/returns');
  await expect(page.getByRole('heading', { name: 'Seven days' })).toBeVisible();
});

test('settings: every section saves', async ({ request }) => {
  for (const section of ['store', 'shipping', 'tax', 'returns', 'inventory', 'home']) {
    await p.goto(`/settings/${section}`);
    const input = p.locator('main input:not([type=checkbox]):not([type=radio])').first();
    await expect(input).toBeVisible();
    const old = await input.inputValue();
    await input.fill(/^\d+$/.test(old) ? String(Number(old) + 1) : section === 'inventory' ? 'low@example.com' : `${old || 'Dharini'} A`);
    await saves('PATCH', /\/admin\/settings/, () => press(/^save/i));
  }
  expect((await api(request, 'get', '/site')).store.name).toMatch(/ A$/);
});

test('team: owner adds staff, who cannot see owner screens', async ({ browser }) => {
  const email = `staff${Date.now()}@example.com`;
  await p.goto('/team');
  await press(/add (a |team )/i);
  await dialog().getByLabel('Name').fill('Meena Staff');
  await dialog().getByLabel('Email').fill(email);
  await dialog().getByLabel('First password').fill('StaffPass2026');
  await saves('POST', /\/admin\/team/, () => dialog().getByRole('button', { name: /add team member/i }).click());
  const staff = await (await browser.newContext({ baseURL: new URL(p.url()).origin })).newPage();
  await staff.goto('/');
  await staff.getByLabel(/email/i).fill(email);
  await staff.getByLabel(/^password/i).first().fill('StaffPass2026');
  await staff.getByRole('button', { name: /^log in$/i }).click();
  await expect(staff.getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
  await expect(staff.getByRole('link', { name: 'Settings' })).toHaveCount(0);
  await staff.goto('/settings/store');
  await expect(staff.getByLabel('Store name')).toHaveCount(0);
  const again = await (await browser.newContext({ baseURL: new URL(p.url()).origin })).newPage();
  await again.goto('/');
  await again.getByRole('button', { name: 'Forgot your password?' }).click();
  await again.getByLabel('Email').fill(email);
  await again.getByRole('button', { name: 'Send code' }).click();
  await again.getByLabel('6-digit code').fill((await again.getByTestId('test-code').textContent())!);
  await again.getByLabel('New password', { exact: true }).fill('FreshPass2026');
  await again.getByRole('button', { name: 'Save password and log in' }).click();
  await expect(again.getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
  await again.context().close();
  await staff.context().close();
  await p.goto('/audit');
  await expect(p.getByText(/Meena Staff|team/i).first()).toBeVisible();
});

test('products and stock: search, duplicate, CSV out and in, adjust', async () => {
  await p.goto('/products');
  await p.getByLabel('Search products').fill('crepe');
  await p.keyboard.press('Enter');
  await expect(p.getByText(/temple border/i)).toHaveCount(0);
  await saves('POST', /\/duplicate$/, () => press('Duplicate'));
  await p.goto('/products');
  const file = p.waitForEvent('download');
  await press(/download all as csv/i);
  const csv = await (await file).path();
  await press(/import csv/i);
  await dialog().locator('input[type=file]').setInputFiles(csv);
  await saves('POST', /\/admin\/products\/import/, () => dialog().getByRole('button', { name: /^import/i }).click());

  await p.goto('/inventory');
  // A piece that is already in stock, so the sold-out sample stays sold out for other tests.
  await p.getByLabel('Search inventory').fill('crepe');
  await p.keyboard.press('Enter');
  await expect(p.getByText(/evening georgette/i)).toHaveCount(0);
  await press(/^adjust/i);
  await dialog().getByLabel('Pieces').fill('2');
  await dialog().getByLabel('Reason').fill('New stock');
  await saves('POST', /\/adjust$/, () => dialog().getByRole('button', { name: /save stock/i }).click());
});

test('orders: print, correct the courier, add a note, block and unblock the customer', async ({ request }) => {
  const order = await quickOrder(request, 'weekday-cotton');
  const t = await ownerToken(request);
  for (const status of ['CONFIRMED', 'PACKED', 'SHIPPED']) await api(request, 'post', `/admin/orders/${order.id}/status`, t, { status, courierName: 'Wrong', trackingNumber: 'X' });
  await p.goto(`/orders/${order.id}`);
  for (const what of ['invoice', 'packing-slip']) await saves('GET', new RegExp(`/${what}$`), () => press(new RegExp(`print ${what.replace('-', ' ')}`, 'i')));
  await press(/correct details/i);
  await dialog().getByLabel('Tracking number').fill('DTDC-7788');
  await saves('PATCH', /\/courier$/, () => dialog().getByRole('button', { name: /save details/i }).click());
  await expect(p.getByText('DTDC-7788').first()).toBeVisible();
  await p.getByLabel('New note').fill('Called the customer.');
  await saves('POST', /\/notes$/, () => press(/add note/i));
  await expect(p.getByText('Called the customer.')).toBeVisible();

  await p.goto('/customers');
  await p.getByRole('main').getByRole('link').filter({ hasText: /\w/ }).first().click();
  await press(/^block/i);
  await saves('POST', /\/block|\/admin\/customers\//, () => dialog().getByRole('button', { name: /block/i }).last().click());
  await press(/^unblock/i);
  await saves('POST', /\/block|\/admin\/customers\//, () => dialog().getByRole('button', { name: /unblock/i }).last().click());
});

test('reviews: approve', async () => {
  await p.goto('/reviews');
  if (await p.getByRole('button', { name: 'Approve' }).first().isVisible({ timeout: 4000 }).catch(() => false)) await saves('POST', /\/admin\/reviews\//, () => press('Approve'));
  await expect(p.getByRole('heading', { name: 'Reviews' }).first()).toBeVisible();
});
