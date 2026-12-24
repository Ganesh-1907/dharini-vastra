import createClient from 'openapi-fetch';
import { API_URL } from '@/lib/config';
import { isNative, secureStore } from '@/native';
import type { components, paths } from './schema';

export type Schemas = components['schemas'];
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields: Record<string, string> = {}) { super(message); }
}
const REFRESH_KEY = 'dv-refresh';
let accessToken: string | null = null;
let onSignedOut: () => void = () => undefined;
export const whenSignedOut = (fn: () => void) => { onSignedOut = fn; };

export async function keepSession(s: { accessToken: string; refreshToken: string | null }) {
  accessToken = s.accessToken;
  if (s.refreshToken) await secureStore.set(REFRESH_KEY, s.refreshToken);
}
export async function dropSession() {
  accessToken = null;
  await secureStore.remove(REFRESH_KEY);
}
export const storedRefresh = () => secureStore.get(REFRESH_KEY);
const clientHeader = { 'X-Client': isNative ? 'native' : 'web' };

let refreshing: Promise<boolean> | null = null;
/** Every caller shares one refresh. Two at once would look like a stolen token to the server. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const refreshToken = await storedRefresh();
      if (isNative && !refreshToken) return false;
      const r = await fetch(`${API_URL}/api/v1/auth/refresh`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...clientHeader }, body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      });
      if (!r.ok) {
        // Only a clear "no" ends the session. A server hiccup or lost signal must not log anyone out.
        if (r.status === 401 || r.status === 403) await dropSession();
        return false;
      }
      await keepSession((await r.json()) as { accessToken: string; refreshToken: string | null });
      return true;
    } catch { return false; } finally { refreshing = null; }
  })();
  return refreshing;
}

async function authFetch(request: Request): Promise<Response> {
  const send = (r: Request) => {
    if (accessToken) r.headers.set('Authorization', `Bearer ${accessToken}`);
    return fetch(r);
  };
  const again = request.clone();
  const hadToken = accessToken !== null;
  const res = await send(request);
  if (res.status !== 401 || !hadToken) return res;
  if (await refreshSession()) return send(again);
  if (accessToken === null) onSignedOut();
  return res;
}
export const client = createClient<paths>({ baseUrl: `${API_URL}/api/v1`, credentials: 'include', headers: clientHeader, fetch: authFetch });

/** Turns an API result into data, or throws an ApiError whose message can be shown to the customer. */
export async function call<T>(request: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  let r: Awaited<typeof request>;
  try { r = await request; } catch { throw new ApiError(0, 'offline', 'We could not reach the store. Check your internet connection and try again.'); }
  if (r.response.ok && r.data !== undefined) return r.data;
  const e = (r.error as { error?: { code: string; message: string; fields?: Record<string, string> } } | undefined)?.error;
  throw new ApiError(r.response.status, e?.code ?? 'unknown', e?.message ?? 'Something went wrong. Please try again.', e?.fields);
}
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');

/** Files need the login token, so they are fetched first and then saved. */
export async function fetchFile(path: string): Promise<Blob> {
  const r = await authFetch(new Request(`${API_URL}/api/v1${path}`, { credentials: 'include', headers: clientHeader }));
  if (!r.ok) throw new ApiError(r.status, 'file', ((await r.json().catch(() => null)) as { error?: { message: string } } | null)?.error?.message ?? 'The file could not be downloaded.');
  return r.blob();
}
