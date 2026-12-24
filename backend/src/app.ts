import cookieParser from 'cookie-parser';
import compression from 'compression';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { MulterError } from 'multer';
import swaggerUi from 'swagger-ui-express';
import { db } from './db.js';
import { env, isProduction } from './env.js';
import { AppError } from './lib/errors.js';
import { apiLimiter } from './lib/limits.js';
import { log } from './lib/log.js';
import { openapiDocument } from './openapi.js';
import { LOCAL_ROOT } from './providers/storage.js';
import { api } from './routes/index.js';
import { handleWebhook } from './services/payments.js';
import { seo, website } from './web.js';

/** The two Capacitor origins are the mobile app on iPhone and Android. */
export const ORIGINS = new Set([env.USER_URL, env.ADMIN_URL, 'capacitor://localhost', 'https://localhost', ...env.EXTRA_ORIGINS]);

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use(compression());
  const web = env.WEB_DIST_DIR !== '';
  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // Razorpay opens bank pages in a pop-up that has to report back.
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://checkout.razorpay.com', ...(web ? ["'unsafe-inline'"] : [])], styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:', env.API_URL], mediaSrc: ["'self'", 'https:', env.API_URL], fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", env.API_URL, 'https://*.razorpay.com'], frameSrc: ['https://*.razorpay.com'], objectSrc: ["'none'"], frameAncestors: ["'none'"], upgradeInsecureRequests: isProduction ? [] : null,
      },
    },
  }));
  app.use(cors({ origin: (origin, done) => done(null, !origin || ORIGINS.has(origin)), credentials: true, allowedHeaders: ['Content-Type', 'Authorization', 'X-Client'], exposedHeaders: ['Content-Disposition'], maxAge: 600 }));

  app.get('/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  });
  // The signature covers the exact bytes, so this must run before JSON parsing.
  app.post('/api/v1/payments/webhook', express.raw({ type: () => true, limit: '1mb' }), async (req, res) => {
    await handleWebhook(req.body as Buffer, String(req.headers['x-razorpay-signature'] ?? ''), req.headers['x-razorpay-event-id'] as string | undefined);
    res.json({ ok: true });
  });
  app.use('/media', express.static(LOCAL_ROOT, { immutable: true, maxAge: '365d', index: false, dotfiles: 'deny', fallthrough: false }));
  app.use(express.json({ limit: '1mb' }), cookieParser());
  const spec = openapiDocument();
  app.get('/api/v1/openapi.json', (_req, res) => { res.json(spec); });
  if (!isProduction) app.use('/docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(spec));
  app.use('/api/v1', apiLimiter, (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); }, api);
  app.use('/api', () => { throw new AppError(404, 'not_found', 'This address does not exist.'); });
  app.use(seo);
  if (web) app.use(website(env.WEB_DIST_DIR));
  app.use(() => { throw new AppError(404, 'not_found', 'This address does not exist.'); });

  const onError: ErrorRequestHandler = (err: unknown, req, res, _next) => {
    let e: AppError;
    const status = (err as { status?: number }).status;
    if (err instanceof AppError) e = err;
    else if (err instanceof MulterError) e = new AppError(413, 'upload_too_large', err.code === 'LIMIT_FILE_SIZE' ? 'That file is too large. Photos can be up to 12 MB and videos up to 60 MB.' : 'Too many files at once. Upload up to 12 at a time.');
    else if (status && status >= 400 && status < 500) e = new AppError(status, 'bad_request', status === 404 ? 'This file was not found.' : 'This request could not be read.');
    else {
      log.error({ err, path: req.path }, 'unexpected error');
      e = new AppError(500, 'server_error', 'Something went wrong on our side. Please try again.');
    }
    res.status(e.status).json({ error: { code: e.code, message: e.message, ...(e.fields && { fields: e.fields }) } });
  };
  app.use(onError);
  return app;
}
