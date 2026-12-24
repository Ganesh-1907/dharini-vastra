import { db, type OtpPurpose } from '../db.js';
import { env, isProduction } from '../env.js';
import { AppError, badRequest } from '../lib/errors.js';
import { hmac, randomCode, safeEqual } from '../lib/tokens.js';
import { sendEmail } from '../providers/email.js';
import { sms } from '../providers/sms.js';

const TTL_MS = 10 * 60_000;
const RESEND_MS = 30_000;
const MAX_PER_HOUR = 6;
const MAX_ATTEMPTS = 5;
const WORDS: Record<OtpPurpose, { heading: string; text: string[] }> = {
  VERIFY: { heading: 'Confirm your email', text: ['Enter this code to confirm that this email address is yours.'] },
  RESET: { heading: 'Create a new password', text: ['Enter this code to choose a new password for your account.'] },
  TRACK: { heading: 'See your order', text: ['Enter this code to see where your order is.'] },
};
const digest = (target: string, purpose: OtpPurpose, code: string) => hmac(env.USER_JWT_SECRET, `${target}|${purpose}|${code}`);

/** Stops early, before anything is saved, when the store cannot send SMS. */
export function assertSms() {
  if (env.SMS_PROVIDER === 'off') throw badRequest('We cannot send codes to mobile numbers yet. Please use your email address.', 'sms_off', { identifier: 'Please use your email address.' });
}

/** Creates and sends a code. The code is returned only when messages go to the console in development. */
export async function sendOtp(target: string, purpose: OtpPurpose): Promise<{ devCode: string | null }> {
  if (!target.includes('@')) assertSms();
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
    if (isEmail) await sendEmail(target, `${code} is your Dharini Vastra code`, { ...WORDS[purpose], preview: `Your code is ${code}. It works for 10 minutes.`, code, note: 'The code works for 10 minutes. Do not share it with anyone. If you did not ask for it, you can ignore this email.' });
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
