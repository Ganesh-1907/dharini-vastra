import { env } from '../env.js';
import { log } from '../lib/log.js';
import { outbox } from './outbox.js';

export interface SmsProvider {
  sendOtp(phone: string, code: string): Promise<void>;
  sendMessage(phone: string, message: string): Promise<void>;
}

const consoleSms: SmsProvider = {
  async sendOtp(phone, code) {
    outbox.push({ channel: 'sms', to: phone, text: code });
    log.info({ phone, code }, 'sms code (not sent: SMS_PROVIDER=console)');
  },
  async sendMessage(phone, message) {
    outbox.push({ channel: 'sms', to: phone, text: message });
    log.info({ phone, message }, 'sms (not sent: SMS_PROVIDER=console)');
  },
};

/** For a store without an SMS service. Codes go by email only, and order updates skip SMS. */
const noSms: SmsProvider = {
  sendOtp: () => Promise.reject(new Error('SMS is off')),
  sendMessage: () => Promise.resolve(),
};

async function msg91(templateId: string, phone: string, variables: Record<string, string>) {
  const r = await fetch('https://control.msg91.com/api/v5/flow', {
    method: 'POST',
    headers: { authkey: env.MSG91_AUTH_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ template_id: templateId, recipients: [{ mobiles: phone.replace('+', ''), ...variables }] }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await r.json().catch(() => ({}))) as { type?: string; message?: string };
  if (!r.ok || body.type === 'error') throw new Error(`MSG91 rejected the message: ${body.message ?? r.status}`);
}
const msg91Sms: SmsProvider = {
  sendOtp: (phone, code) => msg91(env.MSG91_OTP_TEMPLATE_ID, phone, { otp: code }),
  sendMessage: (phone, message) => msg91(env.MSG91_MESSAGE_TEMPLATE_ID, phone, { message }),
};
export const sms: SmsProvider = { msg91: msg91Sms, off: noSms, console: consoleSms }[env.SMS_PROVIDER];
