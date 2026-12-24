import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const API = 'http://localhost:4110';
export const SHOP = 'http://localhost:5190';
export const ADMIN = 'http://localhost:5191';

export const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgresql://dharini:dharini_local@localhost:5440/dharini_e2e_test';
if (!new URL(DATABASE_URL).pathname.endsWith('_e2e_test')) throw new Error('Browser tests may only use a database whose name ends in _e2e_test');

/** Throwaway values for this local test server only. */
export const OWNER = { email: 'owner@e2e.example.com', password: 'OwnerE2e123' };
/** Created by backend/prisma/seed.ts in development databases. */
export const CUSTOMER = { email: 'customer@example.com', phone: '9000000001', password: 'Customer123' };

export const apiEnv = {
  STORAGE_DIR: 'storage/e2e',
  RATE_LIMITS: 'off', NODE_ENV: 'development', PORT: '4110', DATABASE_URL, API_URL: API, USER_URL: SHOP, ADMIN_URL: ADMIN, EXTRA_ORIGINS: '', WEB_DIST_DIR: '', TRUST_PROXY: '0',
  USER_JWT_SECRET: 'e2e-only-user-secret-0123456789abcdef', ADMIN_JWT_SECRET: 'e2e-only-admin-secret-0123456789abcdef',
  ADMIN_NAME: 'Test Owner', ADMIN_EMAIL: OWNER.email, ADMIN_PASSWORD: OWNER.password,
  PAYMENT_PROVIDER: 'mock', EMAIL_PROVIDER: 'console', SMS_PROVIDER: 'console', PUSH_PROVIDER: 'console', STORAGE_PROVIDER: 'local',
};
