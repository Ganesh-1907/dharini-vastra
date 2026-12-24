import { useReducedMotion } from 'framer-motion';
import { useCallback, useSyncExternalStore } from 'react';

export function useMedia(query: string) {
  const subscribe = useCallback((fn: () => void) => {
    const m = matchMedia(query);
    m.addEventListener('change', fn);
    return () => m.removeEventListener('change', fn);
  }, [query]);
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}
/** False for people who asked their device for less motion. */
export const useMotionOk = () => !useReducedMotion();
