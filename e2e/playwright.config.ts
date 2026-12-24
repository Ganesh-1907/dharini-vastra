import { defineConfig } from '@playwright/test';
import { ADMIN, API, ROOT, SHOP } from './env.ts';

const site = (dir: string, port: number, url: string) => ({
  command: `npx vite build --outDir ../e2e/.sites/${dir} --emptyOutDir --logLevel error && npx vite preview --outDir ../e2e/.sites/${dir} --port ${port} --strictPort --host localhost`, cwd: `${ROOT}/${dir}`, url, env: { VITE_API_URL: API, VITE_USER_URL: SHOP, VITE_SITE_URL: SHOP }, reuseExistingServer: false, timeout: 60_000,
});

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  // One shared database, and the steps of each story depend on each other.
  workers: 1,
  reporter: [['list']],
  use: {
    // Set CHROMIUM_PATH to use a browser that is already on this computer.
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
    actionTimeout: 10_000, baseURL: SHOP, locale: 'en-IN', timezoneId: 'Asia/Kolkata', screenshot: 'only-on-failure', trace: 'retain-on-failure', reducedMotion: 'reduce' },
  projects: [
    { name: 'shop', testMatch: /.*\.spec\.ts/ },
    { name: 'screens', testMatch: /screens\.shots\.ts/ },
  ],
  webServer: [
    { command: 'node --experimental-strip-types start-api.ts', cwd: `${ROOT}/e2e`, url: `${API}/health`, reuseExistingServer: false, timeout: 120_000, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 } },
    site('user', 5190, SHOP),
    site('admin', 5191, ADMIN),
  ],
});
