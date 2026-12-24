import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { z } from 'zod';
import { ApiError, messageOf } from '@/api/client';

const digits = (s: string) => s.replace(/[\s-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '');
export const mobileField = z.string().refine((s) => /^[6-9]\d{9}$/.test(digits(s)), 'Enter a valid 10-digit mobile number.');
export const identifierField = z.string().trim().min(1, 'Enter your email or mobile number.')
  .refine((s) => (s.includes('@') ? z.email().safeParse(s).success : /^[6-9]\d{9}$/.test(digits(s))), 'Enter a valid email or 10-digit mobile number.');
export const newPasswordField = z.string().min(8, 'Use at least 8 characters.').max(128, 'Use at most 128 characters.')
  .refine((s) => /[a-z]/i.test(s) && /\d/.test(s), 'Use at least one letter and one number.');
export const required = (message: string, max = 160) => z.string().trim().min(1, message).max(max, `Use at most ${max} characters.`);

/** Puts the server's messages beside their fields. Returns what is left to show above the form. */
export function applyErrors<T extends FieldValues>(e: unknown, setError: UseFormSetError<T>, known: readonly Path<T>[]): string | null {
  if (!(e instanceof ApiError)) return messageOf(e);
  const mine = known.filter((k) => e.fields[k]);
  for (const k of mine) setError(k, { message: e.fields[k] }, { shouldFocus: k === mine[0] });
  return mine.length ? null : e.message;
}
/** Only addresses inside this site are followed after login. */
export function safeNext(next: string | null, fallback = '/account'): string {
  if (!next?.startsWith('/')) return fallback;
  try {
    const u = new URL(next, location.origin);
    if (u.origin !== location.origin || u.pathname.startsWith('//') || /^\/(login|register|forgot-password)\b/.test(u.pathname)) return fallback;
    return u.pathname + u.search + u.hash;
  } catch { return fallback; }
}
