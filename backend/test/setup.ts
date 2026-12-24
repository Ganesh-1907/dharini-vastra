import 'dotenv/config';
import { afterAll, beforeEach } from 'vitest';

const url = new URL(process.env.TEST_DATABASE_URL ?? 'postgresql://missing/missing');
if (!url.pathname.endsWith('_test')) throw new Error('Tests may only use a database whose name ends in _test');
url.pathname += `_${process.env.VITEST_POOL_ID ?? '1'}`;
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_URL: url.href, PAYMENT_PROVIDER: 'mock', EMAIL_PROVIDER: 'console', SMS_PROVIDER: 'console', PUSH_PROVIDER: 'console', STORAGE_PROVIDER: 'local', WEB_DIST_DIR: '', ADMIN_EMAIL: 'store@example.com',
});

const { db } = await import('../src/db.js');
const { outbox } = await import('../src/providers/outbox.js');

beforeEach(async () => {
  // Ask the server itself which database this is before emptying anything.
  const [here] = await db.$queryRaw<{ name: string }[]>`SELECT current_database()::text AS name`;
  if (!/_test_\d+$/.test(here?.name ?? '')) throw new Error(`Refusing to empty ${here?.name}: not a test database`);
  const tables = await db.$queryRaw<{ t: string }[]>`SELECT tablename::text AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((r) => `"${r.t}"`).join(', ')} CASCADE`);
  outbox.clear();
});
afterAll(() => db.$disconnect());
