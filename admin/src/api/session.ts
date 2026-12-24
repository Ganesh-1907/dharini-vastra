import { API_BASE } from '@/env';
import { offline, toApiError } from './errors';

/** The access token lives here and nowhere else, so other scripts and storage never hold it. */
let token: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onEnd: () => void = () => {};

export const CLIENT_HEADER = { 'X-Client': 'web' } as const;
export const setToken = (next: string | null) => { token = next; };
export const whenSessionEnds = (fn: () => void) => { onEnd = fn; };

async function askForToken(): Promise<boolean> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/admin/auth/refresh`, { method: 'POST', credentials: 'include', headers: CLIENT_HEADER });
  } catch {
    throw offline();
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) {
    token = (body as { accessToken: string }).accessToken;
    return true;
  }
  if (res.status !== 401) throw toApiError(res.status, body);
  token = null;
  return false;
}

/** One refresh at a time: the server rotates the cookie, so a second parallel call would replay an old one. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= askForToken().finally(() => { refreshing = null; });
  return refreshing;
}

const isLoginCall = (url: string) => url.includes('/admin/auth/');

/** fetch with the access token. An expired token is renewed once and the call is repeated. */
export async function authedFetch(request: Request): Promise<Response> {
  const send = async (bearer: string | null) => {
    const copy = request.clone();
    if (bearer) copy.headers.set('Authorization', `Bearer ${bearer}`);
    try {
      return await fetch(copy);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e;
      throw offline();
    }
  };
  const used = token;
  const first = await send(used);
  if (first.status !== 401 || isLoginCall(request.url)) return first;
  if (token === used && !(await refreshSession())) {
    onEnd();
    return first;
  }
  return token ? send(token) : first;
}
