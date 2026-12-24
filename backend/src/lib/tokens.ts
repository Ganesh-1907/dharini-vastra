import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { db } from '../db.js';
import { env } from '../env.js';
import { unauthorised } from './errors.js';

export type Realm = 'user' | 'admin';
const ACCESS_TTL = '15m';
const REFRESH_DAYS: Record<Realm, number> = { user: 60, admin: 7 };
/** Two browser tabs may refresh with the same cookie at the same moment. */
const REUSE_GRACE_MS = 10_000;

const secret = (realm: Realm) =>
  new TextEncoder().encode(realm === 'user' ? env.USER_JWT_SECRET : env.ADMIN_JWT_SECRET);
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const hmac = (key: string, data: string | Buffer) => createHmac('sha256', key).update(data).digest('hex');
export const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
export const randomCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

export const signToken = (audience: string, subject: string, realm: Realm, ttl: string) =>
  new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(subject).setAudience(audience)
    .setIssuedAt().setExpirationTime(ttl).sign(secret(realm));

export async function verifyToken(token: string, audience: string, realm: Realm): Promise<string> {
  try {
    const { payload } = await jwtVerify(token, secret(realm), { audience, algorithms: ['HS256'] });
    if (payload.sub) return payload.sub;
  } catch {
    /* fall through to the same answer for every invalid token */
  }
  throw unauthorised('Your session has expired. Please log in again.');
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  refreshMaxAgeMs: number;
}

export async function issueSession(realm: Realm, subjectId: string, familyId: string = randomUUID()): Promise<Session> {
  const refreshToken = randomBytes(32).toString('base64url');
  const refreshMaxAgeMs = REFRESH_DAYS[realm] * 86_400_000;
  await db.refreshToken.create({
    data: {
      ...(realm === 'user' ? { userId: subjectId } : { adminId: subjectId }),
      familyId,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + refreshMaxAgeMs),
    },
  });
  return { accessToken: await signToken(realm, subjectId, realm, ACCESS_TTL), refreshToken, refreshMaxAgeMs };
}

/** Rotates a refresh token. Replaying an old one ends every session descended from that login. */
export async function rotateSession(realm: Realm, refreshToken: string): Promise<Session & { subjectId: string }> {
  const row = await db.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) } });
  const subjectId = realm === 'user' ? row?.userId : row?.adminId;
  if (!row || !subjectId || row.expiresAt < new Date()) throw unauthorised('Your session has expired. Please log in again.');
  if (row.revokedAt) {
    const familyAlive = await db.refreshToken.count({ where: { familyId: row.familyId, revokedAt: null } });
    if (Date.now() - row.revokedAt.getTime() > REUSE_GRACE_MS || !familyAlive) {
      await db.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      throw unauthorised('Your session has expired. Please log in again.');
    }
  } else {
    await db.refreshToken.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
  }
  return { ...(await issueSession(realm, subjectId, row.familyId)), subjectId };
}

export async function revokeSession(refreshToken: string) {
  const row = await db.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) } });
  if (row) await db.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export const revokeAll = (realm: Realm, subjectId: string) =>
  db.refreshToken.updateMany({
    where: { ...(realm === 'user' ? { userId: subjectId } : { adminId: subjectId }), revokedAt: null },
    data: { revokedAt: new Date() },
  });
