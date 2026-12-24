import { API_URL, USER_URL } from '@/env';

/** Full address of a stored picture at one of the widths the server keeps. */
export function imageUrl(path: string, width: 400 | 800 | 1200 | 1800 = 400): string {
  const sized = path.replace('{w}', String(width));
  if (sized.startsWith('/media/')) return API_URL + sized;
  if (sized.startsWith('/images/')) return USER_URL + sized;
  return sized;
}
