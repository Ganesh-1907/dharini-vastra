import argon2 from 'argon2';
import { db } from '../src/db.js';
import { env } from '../src/env.js';

/** Creates the first owner from .env. Never changes an account that already exists. */
export async function seedAdmin() {
  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  if (!email || env.ADMIN_PASSWORD.length < 8) throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 8 characters in backend/.env');
  if (await db.admin.findUnique({ where: { email } })) return console.log(`Owner ${email} already exists. Nothing changed.`);
  await db.admin.create({ data: { name: env.ADMIN_NAME, email, role: 'OWNER', passwordHash: await argon2.hash(env.ADMIN_PASSWORD) } });
  console.log(`Owner ${email} created. The password is the ADMIN_PASSWORD in backend/.env`);
}
if (process.argv[1]?.endsWith('seed-admin.ts')) await seedAdmin().finally(() => db.$disconnect());
