import { z } from 'zod';

/** Building blocks for form schemas. Number inputs give null while they are empty. */
export const textUpTo = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);
export const wholeNumber = (min: number, max: number, message: string) =>
  z.number(message).int(message).min(min, message).max(max, message).nullable().refine((v) => v !== null, message);
export const maybeNumber = (min: number, max: number, message: string) => z.number(message).int(message).min(min, message).max(max, message).nullable();
export const maybeEmail = textUpTo(200).refine((v) => !v || z.email().safeParse(v).success, 'Enter a valid email address.');
export const newPassword = z.string().min(8, 'Use at least 8 characters.').max(128, 'Use 128 characters or fewer.')
  .refine((s) => /[a-z]/i.test(s) && /\d/.test(s), 'Use at least one letter and one number.');
/** Large enough for any price here and small enough for the database. */
export const MAX_PAISE = 1_000_000_000;
