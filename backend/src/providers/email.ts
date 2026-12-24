import nodemailer from 'nodemailer';
import { env } from '../env.js';
import { log } from '../lib/log.js';
import { outbox } from './outbox.js';

export interface EmailProvider { send(to: string, subject: string, text: string): Promise<void> }

const consoleEmail: EmailProvider = {
  async send(to, subject, text) {
    outbox.push({ channel: 'email', to, text: `${subject}\n${text}` });
    log.info({ to, subject, text }, 'email (not sent: EMAIL_PROVIDER=console)');
  },
};
function smtpEmail(): EmailProvider {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465,
    ...(env.SMTP_USER && { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }),
  });
  return { async send(to, subject, text) { await transport.sendMail({ from: env.EMAIL_FROM, to, subject, text }); } };
}
export const email: EmailProvider = env.EMAIL_PROVIDER === 'smtp' ? smtpEmail() : consoleEmail;
