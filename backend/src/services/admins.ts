import argon2 from 'argon2';
import { db } from '../db.js';
import type { Admin, User } from '../generated/prisma/client.js';
import { revokeAll } from '../lib/tokens.js';

/**
 * Two kinds of people can open the admin panel:
 * - team members added in the panel, who have their own password here
 * - customers whose `role` in the User table is ADMIN or SUPER_ADMIN, who use their store login
 */
type Row = Admin & { user: User | null };
const LEVEL = { ADMIN: 'STAFF', SUPER_ADMIN: 'OWNER' } as const;
const ROLE_OF = { STAFF: 'ADMIN', OWNER: 'SUPER_ADMIN' } as const;
const withUser = { user: true } as const;

/** What this person may do right now, or null for no access. The customer account is read every time, so a change there works at once. */
function current(row: Row | null): Row | null {
  if (!row?.active) return null;
  if (!row.userId) return row;
  const u = row.user;
  if (!u || u.role === 'CUSTOMER' || !u.emailVerified || u.blocked || u.deletedAt) return null;
  return { ...row, name: u.name, role: LEVEL[u.role] };
}

/** Gives a customer with an admin role their place in the team list. */
async function link(u: User) {
  if (u.role === 'CUSTOMER' || !u.email || !u.emailVerified || u.deletedAt) return;
  const data = { userId: u.id, name: u.name, email: u.email, role: LEVEL[u.role] };
  const mine = (await db.admin.findUnique({ where: { userId: u.id } })) ?? (await db.admin.findUnique({ where: { email: u.email } }));
  if (!mine) await db.admin.create({ data: { ...data, passwordHash: '!' } });
  else if (mine.userId !== u.id || mine.email !== u.email) await db.admin.update({ where: { id: mine.id }, data });
}

export const adminById = async (id: string) => current(await db.admin.findUnique({ where: { id }, include: withUser }));
export async function adminByEmail(email: string) {
  const user = await db.user.findUnique({ where: { email } });
  if (user) await link(user);
  return current(await db.admin.findUnique({ where: { email }, include: withUser }));
}
export const passwordHashOf = (a: Row) => a.user?.passwordHash ?? a.passwordHash;

/** Saves a new password and logs the person out everywhere. */
export async function setPassword(a: { id: string; userId: string | null }, password: string) {
  const data = { passwordHash: await argon2.hash(password) };
  if (a.userId) {
    await db.user.update({ where: { id: a.userId }, data });
    await revokeAll('user', a.userId);
  } else await db.admin.update({ where: { id: a.id }, data });
  await revokeAll('admin', a.id);
}

export async function team() {
  for (const u of await db.user.findMany({ where: { role: { not: 'CUSTOMER' }, admin: null, emailVerified: true, deletedAt: null } })) await link(u);
  const rows = await db.admin.findMany({ include: withUser, orderBy: { createdAt: 'asc' } });
  // Someone whose role was taken back is a customer again, so they leave the list.
  return rows.filter((r) => r.user?.role !== 'CUSTOMER').map((r) => current(r) ?? { ...r, active: false });
}

export async function changeAdmin(id: string, { name, role, active }: { name?: string; role?: Admin['role']; active?: boolean }): Promise<Admin | null> {
  const row = await db.admin.findUnique({ where: { id } });
  if (!row) return null;
  if (row.userId && (name ?? role)) await db.user.update({ where: { id: row.userId }, data: { name, ...(role && { role: ROLE_OF[role] }) } });
  return db.admin.update({ where: { id }, data: { name, role, active } });
}
