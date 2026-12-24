import { useSearchParams } from 'react-router';
import { indiaDay } from './format';

export const PAGE_SIZE = 20;

/** Filters and page number kept in the web address, so Back works and lists can be shared. */
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) || undefined;
  const day = (key: string) => {
    const v = get(key);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined;
  };
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);
  /** Changes filters and goes back to the first page. */
  const set = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const setPage = (n: number) => {
    const next = new URLSearchParams(params);
    if (n > 1) next.set('page', String(n)); else next.delete('page');
    setParams(next);
    scrollTo({ top: 0 });
  };
  const filtered = [...params.keys()].some((k) => k !== 'page');
  const clear = () => setParams({}, { replace: true });
  return { get, day, page, set, setPage, filtered, clear, today: indiaDay(new Date()) };
}
