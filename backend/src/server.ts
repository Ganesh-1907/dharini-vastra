import { createApp } from './app.js';
import { db } from './db.js';
import { env } from './env.js';
import { log } from './lib/log.js';
import { releaseExpired } from './services/orders.js';

const server = createApp().listen(env.PORT, env.HOST || '::', () => log.info(`API on ${env.API_URL}, docs at ${env.API_URL}/docs`));
const timer = setInterval(() => {
  releaseExpired().then((n) => { if (n) log.info(`${n} unpaid orders released`); }).catch((err: unknown) => log.error({ err }, 'could not release unpaid orders'));
}, 60_000);

const stop = () => {
  clearInterval(timer);
  server.close(() => void db.$disconnect().then(() => process.exit(0)));
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
