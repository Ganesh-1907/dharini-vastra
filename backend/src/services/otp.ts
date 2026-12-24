import { db, type OtpPurpose } from '../db.js';
import { env, isProduction } from '../env.js';
import { AppError, badRequest } from '../lib/errors.js';
import { hmac, randomCode, safeEqual } from '../lib/tokens.js';
import { email } from '../providers/email.js';
import { sms } from '../providers/sms.js';

const TTL_MS = 10 * 60_000;
const RESEND_MS = 30_000;
const MAX_PER_HOUR = 6;
const MAX_ATTEMPTS = 5;
const digest = (target: string, purpose: OtpPurpose, code: string) => hmac(env.USER_JWT_SECRET, `${target}|${purpose}|${code}`);

/** Creates and sends a code. The code is returned only when messages go to the console in development. */
export async function sendOtp(target: string, purpose: OtpPurpose): Promise<{ devCode: string | null }> {
  const recent = await db.otp.findMany({
    where: { target, purpose, createdAt: { gt: new Date(Date.now() - 3_600_000) } }, orderBy: { createdAt: 'desc' },
  });
  if (recent[0] && !recent[0].consumedAt && Date.now() - recent[0].createdAt.getTime() < RESEND_MS)
    throw new AppError(429, 'otp_wait', 'A code was just sent. Please wait 30 seconds before asking for another.');
  if (recent.length >= MAX_PER_HOUR) throw new AppError(429, 'otp_limit', 'Too many codes requested. Please try again in an hour.');
  const code = randomCode();
  const row = await db.otp.create({ data: { target, purpose, codeHash: digest(target, purpose, code), expiresAt: new Date(Date.now() + TTL_MS) } });
  const isEmail = target.includes('@');
  try {
    if (isEmail) await email.send(target, `${code} is your Dharini Vastra code`, `Your code is ${code}. It works for 10 minutes. Do not share it with anyone.`);
    else await sms.sendOtp(target, code);
  } catch (e) {
    await db.otp.delete({ where: { id: row.id } });
    throw new AppError(502, 'otp_not_sent', 'We could not send the code just now. Please try again in a minute.', { _: String(e) && 'send failed' });
  }
  const consoleOnly = isEmail ? env.EMAIL_PROVIDER === 'console' : env.SMS_PROVIDER === 'console';
  return { devCode: consoleOnly && !isProduction ? code : null };
}

export async function verifyOtp(target: string, purpose: OtpPurpose, code: string) {
  const row = await db.otp.findFirst({ where: { target, purpose, consumedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
  if (!row) throw badRequest('This code has expired. Ask for a new one.', 'otp_expired');
  // Count the attempt first, atomically, so parallel guesses cannot get past the limit.
  const counted = await db.otp.updateMany({ where: { id: row.id, consumedAt: null, attempts: { lt: MAX_ATTEMPTS } }, data: { attempts: { increment: 1 } } });
  if (!counted.count) throw badRequest('Too many wrong codes. Ask for a new one.', 'otp_locked');
  if (!safeEqual(row.codeHash, digest(target, purpose, code))) throw badRequest('That code is not correct.', 'otp_wrong', { code: 'That code is not correct.' });
  const used = await db.otp.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (!used.count) throw badRequest('This code was already used. Ask for a new one.', 'otp_expired');
}
