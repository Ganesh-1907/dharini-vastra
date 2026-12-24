import 'dotenv/config';
import { z } from 'zod';

const list = z.string().default('').transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean));
const url = z.url().transform((s) => s.replace(/\/$/, ''));

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4100),
  DATABASE_URL: z.string().min(1),
  API_URL: url.default('http://localhost:4100'),
  USER_URL: url.default('http://localhost:5180'),
  ADMIN_URL: url.default('http://localhost:5181'),
  EXTRA_ORIGINS: list,
  WEB_DIST_DIR: z.string().default(''),
  TRUST_PROXY: z.coerce.number().default(0),
  USER_JWT_SECRET: z.string().min(32),
  ADMIN_JWT_SECRET: z.string().min(32),
  ADMIN_NAME: z.string().default('Store Owner'),
  ADMIN_EMAIL: z.string().default(''),
  ADMIN_PASSWORD: z.string().default(''),
  PAYMENT_PROVIDER: z.enum(['mock', 'razorpay']).default('mock'),
  RAZORPAY_KEY_ID: z.string().default(''),
  RAZORPAY_KEY_SECRET: z.string().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(''),
  EMAIL_PROVIDER: z.enum(['console', 'smtp']).default('console'),
  EMAIL_FROM: z.string().default('Dharini Vastra <no-reply@example.com>'),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  SMS_PROVIDER: z.enum(['console', 'msg91']).default('console'),
  MSG91_AUTH_KEY: z.string().default(''),
  MSG91_OTP_TEMPLATE_ID: z.string().default(''),
  MSG91_MESSAGE_TEMPLATE_ID: z.string().default(''),
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  S3_BUCKET: z.string().default(''),
  S3_REGION: z.string().default('ap-south-1'),
  S3_ENDPOINT: z.string().default(''),
  S3_ACCESS_KEY_ID: z.string().default(''),
  S3_SECRET_ACCESS_KEY: z.string().default(''),
  S3_PUBLIC_URL: z.string().default('').transform((s) => s.replace(/\/$/, '')),
  PUSH_PROVIDER: z.enum(['console', 'fcm']).default('console'),
  FCM_PROJECT_ID: z.string().default(''),
  FCM_CLIENT_EMAIL: z.string().default(''),
  FCM_PRIVATE_KEY: z.string().default('').transform((s) => s.replace(/\\n/g, '\n')),
});
export type Env = z.output<typeof Env>;

/** Settings that are fine on a laptop but dangerous on a live store. */
export function productionProblems(e: Env): string[] {
  const p: string[] = [];
  const need = (when: boolean, keys: (keyof Env)[]) => {
    if (when) for (const k of keys) if (!e[k]) p.push(`${k} is required`);
  };
  if (e.PAYMENT_PROVIDER === 'mock') p.push('PAYMENT_PROVIDER=mock is test mode and cannot run in production');
  if (e.EMAIL_PROVIDER === 'console') p.push('EMAIL_PROVIDER=console would print customer codes to the log');
  if (e.SMS_PROVIDER === 'console') p.push('SMS_PROVIDER=console would print customer codes to the log');
  if (/change-me/.test(e.USER_JWT_SECRET + e.ADMIN_JWT_SECRET)) p.push('Generate real JWT secrets');
  if (e.USER_JWT_SECRET === e.ADMIN_JWT_SECRET) p.push('USER_JWT_SECRET and ADMIN_JWT_SECRET must differ');
  need(e.PAYMENT_PROVIDER === 'razorpay', ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']);
  need(e.EMAIL_PROVIDER === 'smtp', ['SMTP_HOST']);
  need(e.SMS_PROVIDER === 'msg91', ['MSG91_AUTH_KEY', 'MSG91_OTP_TEMPLATE_ID', 'MSG91_MESSAGE_TEMPLATE_ID']);
  need(e.STORAGE_PROVIDER === 's3', ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_PUBLIC_URL']);
  need(e.PUSH_PROVIDER === 'fcm', ['FCM_PROJECT_ID', 'FCM_CLIENT_EMAIL', 'FCM_PRIVATE_KEY']);
  return p;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = Env.safeParse(source);
  if (!parsed.success) throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  if (parsed.data.NODE_ENV === 'production') {
    const problems = productionProblems(parsed.data);
    if (problems.length) throw new Error(`Refusing to start in production:\n- ${problems.join('\n- ')}`);
  }
  return parsed.data;
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
