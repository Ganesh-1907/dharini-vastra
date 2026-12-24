import createClient from 'openapi-fetch';
import { API_BASE } from '@/env';
import { toApiError } from './errors';
import type { paths } from './schema';
import { authedFetch, CLIENT_HEADER } from './session';

export const api = createClient<paths>({ baseUrl: API_BASE, credentials: 'include', headers: CLIENT_HEADER, fetch: authedFetch });

/** Gives the data of a call, or throws an ApiError. */
export async function call<T>(result: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await result;
  if (!response.ok) throw toApiError(response.status, error);
  return data as T;
}

const request = (path: string, init: RequestInit = {}) => authedFetch(new Request(`${API_BASE}${path}`, { credentials: 'include', headers: CLIENT_HEADER, ...init }));

export async function upload<T>(path: string, field: string, files: File[]): Promise<T> {
  const form = new FormData();
  for (const f of files) form.append(field, f);
  const res = await request(path, { method: 'POST', body: form });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, body);
  return body as T;
}

async function getFile(path: string) {
  const res = await request(path);
  if (!res.ok) throw toApiError(res.status, await res.json().catch(() => null));
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'download';
  return { name, blob: await res.blob() };
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadFile(path: string) {
  const { blob, name } = await getFile(path);
  saveBlob(blob, name);
}

/** Opens a PDF in a new tab, ready to print. The tab opens during the click, or browsers would block it. */
export async function openForPrint(path: string) {
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.title = 'Preparing the document';
    tab.document.body.textContent = 'Preparing the document…';
  }
  try {
    const { blob, name } = await getFile(path);
    if (!tab || tab.closed) { saveBlob(blob, name); return; }
    const url = URL.createObjectURL(blob);
    tab.location.replace(url);
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000);
  } catch (e) {
    tab?.close();
    throw e;
  }
}

/** Query values with empty ones left out, because the server rejects "status=". */
export const toSearch = (values: Record<string, string | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v) s.set(k, v);
  return s.size ? `?${s}` : '';
};
