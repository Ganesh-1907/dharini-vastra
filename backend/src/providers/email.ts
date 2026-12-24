import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import { env } from '../env.js';
import { log } from '../lib/log.js';
import { LOGO_ID, mailHtml, mailText, type MailContent } from '../lib/mail.js';
import { getSetting } from '../services/settings.js';
import { outbox } from './outbox.js';

interface Message { to: string; subject: string; text: string; html: string }
type Deliver = (m: Message) => Promise<unknown>;

const toConsole: Deliver = async ({ to, subject, text, html }) => {
  outbox.push({ channel: 'email', to, text: `${subject}\n${text}`, html });
  log.info({ to, subject, text }, 'email (not sent: EMAIL_PROVIDER=console)');
};
function smtp(): Deliver {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE, pool: true, connectionTimeout: 15_000, socketTimeout: 30_000,
    auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASSWORD },
  });
  const from = env.EMAIL_FROM.includes('<') ? env.EMAIL_FROM : { name: 'Dharini Vastra', address: env.EMAIL_FROM };
  // The logo travels inside the message, so it shows even when a mail app blocks pictures from the web.
  const logo = { filename: 'logo.png', path: fileURLToPath(new URL('../../assets/logo.png', import.meta.url)), cid: LOGO_ID, contentDisposition: 'inline' as const };
  return (m) => transport.sendMail({ from, ...m, attachments: [logo] });
}
const deliver = env.EMAIL_PROVIDER === 'smtp' ? smtp() : toConsole;

export async function sendEmail(to: string, subject: string, content: MailContent) {
  const store = { ...(await getSetting('store')), url: env.USER_URL };
  await deliver({ to, subject, text: mailText(content, store), html: mailHtml(content, store) });
}
