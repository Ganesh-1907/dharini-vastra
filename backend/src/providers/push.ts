import { SignJWT, importPKCS8 } from 'jose';
import { env } from '../env.js';
import { log } from '../lib/log.js';
import { outbox } from './outbox.js';

export interface PushMessage { title: string; body: string; path?: string }
export interface PushProvider {
  /** Returns false when the device token is no longer valid and should be forgotten. */
  send(token: string, message: PushMessage): Promise<boolean>;
}

const consolePush: PushProvider = {
  async send(token, message) {
    outbox.push({ channel: 'push', to: token, text: `${message.title}\n${message.body}` });
    log.info({ message }, 'push (not sent: PUSH_PROVIDER=console)');
    return true;
  },
};

let cached: { token: string; until: number } | undefined;
async function googleToken(): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token;
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' })
    .setProtectedHeader({ alg: 'RS256' }).setIssuer(env.FCM_CLIENT_EMAIL).setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt().setExpirationTime('1h').sign(await importPKCS8(env.FCM_PRIVATE_KEY, 'RS256'));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!r.ok) throw new Error(`Google sign-in for push failed: ${r.status}`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 };
  return cached.token;
}
const fcm: PushProvider = {
  async send(token, m) {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${env.FCM_PROJECT_ID}/messages:send`, {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${await googleToken()}`, 'content-type': 'application/json' },
      body: JSON.stringify({ message: { token, notification: { title: m.title, body: m.body }, data: { path: m.path ?? '/' } } }),
    });
    if (r.status === 404) return false;
    if (!r.ok) throw new Error(`Push failed: ${r.status}`);
    return true;
  },
};
export const push: PushProvider = env.PUSH_PROVIDER === 'fcm' ? fcm : consolePush;
