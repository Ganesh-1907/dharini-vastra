import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { Client } from 'pg';

/** Prepares one migrated database, then a private copy per worker so test files can run side by side. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL must point to a database whose name ends in _test');
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  const name = new URL(url).pathname.slice(1);
  const maintenance = new URL(url);
  maintenance.pathname = '/postgres';
  const client = new Client({ connectionString: maintenance.href });
  await client.connect();
  try {
    for (let i = 1; i <= 4; i++) {
      await client.query(`DROP DATABASE IF EXISTS "${name}_${i}" WITH (FORCE)`);
      await client.query(`CREATE DATABASE "${name}_${i}" TEMPLATE "${name}"`);
    }
  } finally {
    await client.end();
  }
}
