/** Empty means the API lives on the same address as the site. */
export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const SITE_URL = (import.meta.env.VITE_SITE_URL || (typeof location === 'undefined' ? '' : location.origin)).replace(/\/$/, '');
export const WIDTHS = [400, 800, 1200, 1800] as const;
/** Pictures uploaded in admin come from the API; bundled ones ship with the site. */
export const media = (url: string, width: number = 800) => (url.startsWith('/media/') ? API_URL + url : url).replace('{w}', String(width));
export const srcSet = (url: string) => (url.includes('{w}') ? WIDTHS.map((w) => `${media(url, w)} ${w}w`).join(', ') : undefined);
