import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { isProduction, isTest } from '../env.js';

const make = (minutes: number, limit: number, key?: (req: Request) => string) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Browser tests log in far more often than a person would. Production never skips the limits.
    skip: () => !isProduction && (process.env.RATE_LIMITS === 'off' || (isTest && process.env.TEST_RATE_LIMITS !== 'on')),
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${key?.(req) ?? ''}`,
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'too_many_requests', message: 'Too many attempts. Please wait a few minutes and try again.' } });
    },
  });
const identifier = (req: Request) =>
  String((req.body as Record<string, unknown> | undefined)?.identifier ?? (req.body as Record<string, unknown> | undefined)?.email ?? '').toLowerCase();

export const apiLimiter = make(1, 600);
export const loginLimiter = make(15, 10, identifier);
export const loginIpLimiter = make(15, 60);
export const otpLimiter = make(15, 20);
export const formLimiter = make(15, 30);
