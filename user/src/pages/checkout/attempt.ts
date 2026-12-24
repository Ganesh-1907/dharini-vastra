/** What this device remembers about a checkout in progress, so a closed browser or lost signal never creates a second order. */
export interface Attempt { userId: string; key: string; print: string; orderId: string | null }
const NAME = 'dv-checkout';

export function readAttempt(userId: string): Attempt | null {
  try {
    const a = JSON.parse(localStorage.getItem(NAME) ?? 'null') as Attempt | null;
    return a?.userId === userId ? a : null;
  } catch { return null; }
}
export function writeAttempt(a: Attempt | null) {
  try { if (a) localStorage.setItem(NAME, JSON.stringify(a)); else localStorage.removeItem(NAME); } catch { /* storage is off */ }
}
function newKey() {
  // randomUUID is missing on plain http addresses, such as testing on a phone over Wi-Fi.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40; b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
/** The same choices reuse the same key, so pressing the button twice places one order. */
export function attemptFor(userId: string, print: string): Attempt {
  const old = readAttempt(userId);
  if (old?.print === print) return old;
  const fresh = { userId, print, key: newKey(), orderId: null };
  writeAttempt(fresh);
  return fresh;
}
