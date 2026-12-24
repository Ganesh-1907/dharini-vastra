import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { apiEnv, DATABASE_URL, ROOT } from './env.ts';

/** Makes a fresh, seeded browser-test database, then starts the API on it. The name guard is in env.ts. */
const backend = path.join(ROOT, 'backend');
const { Client } = createRequire(path.join(backend, 'package.json'))('pg') as {
  Client: new (o: { connectionString: string }) => { connect(): Promise<void>; query(sql: string): Promise<unknown>; end(): Promise<void> };
};
const name = new URL(DATABASE_URL).pathname.slice(1);
const maintenance = new URL(DATABASE_URL);
maintenance.pathname = '/postgres';
const client = new Client({ connectionString: maintenance.href });
await client.connect();
try {
  await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await client.query(`CREATE DATABASE "${name}"`);
} finally {
  await client.end();
}

const env = { ...process.env, ...apiEnv };
execFileSync('npx', ['prisma', 'migrate', 'deploy'], { cwd: backend, env, stdio: 'inherit' });
execFileSync('npx', ['tsx', 'prisma/seed.ts'], { cwd: backend, env, stdio: 'inherit' });

// Samples cannot be bought, so here they become ordinary products.
const seeded = new Client({ connectionString: DATABASE_URL });
await seeded.connect();
await seeded.query('UPDATE "Product" SET "isSample" = false');
await seeded.end();

const api = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], { cwd: backend, env, stdio: 'inherit' });
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => api.kill(signal));
api.on('exit', (code) => process.exit(code ?? 0));
