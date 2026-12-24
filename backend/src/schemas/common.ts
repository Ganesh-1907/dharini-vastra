import { z } from '../lib/route.js';

export const Ok = z.object({ ok: z.literal(true) }).openapi('Ok');
export const ok = { ok: true } as const;
export const Id = z.uuid();
export const IdParams = z.object({ id: Id });
export const When = z.date().openapi({ type: 'string', format: 'date-time' });
export const Paise = z.number().int();
export const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.'));
/** Accepts 98765 43210, 09876543210 or +91 98765-43210 and stores +919876543210. */
export const phone = z.string().transform((s) => s.replace(/[\s-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number.')).transform((s) => `+91${s}`);
export const identifier = z.string().trim().min(1, 'Enter your email or mobile number.').transform((s, ctx) => {
  const r = s.includes('@') ? email.safeParse(s) : phone.safeParse(s);
  if (r.success) return r.data;
  ctx.addIssue({ code: 'custom', message: s.includes('@') ? 'Enter a valid email address.' : 'Enter a valid email or 10-digit mobile number.' });
  return z.NEVER;
}).openapi({ type: 'string' });
export const newPassword = z.string().min(8, 'Use at least 8 characters.').max(128)
  .refine((s) => /[a-z]/i.test(s) && /\d/.test(s), 'Use at least one letter and one number.');
export const pincode = z.string().trim().regex(/^[1-8]\d{5}$/, 'Enter a valid 6-digit PIN code.');
export const otpCode = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.');
export const text = (max: number, message = 'This cannot be empty.') => z.string().trim().min(1, message).max(max);
export const optionalText = (max: number) => z.string().trim().max(max).default('');
export const flag = z.enum(['true', 'false']).transform((s) => s === 'true').optional().openapi({ type: 'string', enum: ['true', 'false'] });
export const PageQuery = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
export const paged = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), total: z.number(), page: z.number(), pageSize: z.number() });
export const slice = (q: { page: number; pageSize: number }) => ({ skip: (q.page - 1) * q.pageSize, take: q.pageSize });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-01-31.').optional();
export const DateRange = z.object({ from: day, to: day });
/** Empty query values such as ?q= count as not given. */
export const listParam = z.string().optional().transform((s) => s?.split(',').map((x) => x.trim()).filter(Boolean) ?? []).openapi({ type: 'string' });
