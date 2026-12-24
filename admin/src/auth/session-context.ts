import { createContext, use } from 'react';
import type { Admin } from '@/api/types';

export interface SessionValue {
  admin: Admin;
  isOwner: boolean;
  logOut: () => Promise<void>;
}
export const SessionContext = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const s = use(SessionContext);
  if (!s) throw new Error('useSession needs a logged-in admin');
  return s;
}
