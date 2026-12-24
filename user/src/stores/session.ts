import { create } from 'zustand';
import { call, client, dropSession, keepSession, refreshSession, storedRefresh, whenSignedOut, type Schemas } from '@/api/client';
import { queryClient } from '@/lib/query';
import { useGuest } from './guest';

type User = Schemas['Profile'];
interface Session {
  user: User | null;
  /** False until we know whether this visitor is logged in. */
  ready: boolean;
  start: () => Promise<void>;
  signIn: (r: Schemas['LoginResult']) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (u: User) => void;
}
const PRIVATE = ['cart', 'wishlist', 'orders', 'order', 'addresses', 'notifications', 'checkout'];
const forget = () => { for (const key of PRIVATE) queryClient.removeQueries({ queryKey: [key] }); };
const HINT = 'dv-has-session';

export const useSession = create<Session>((set) => ({
  user: null, ready: false,
  start: async () => {
    // The hint only avoids a pointless request for visitors who never logged in on this device.
    const hinted = localStorage.getItem(HINT) !== null || (await storedRefresh()) !== null;
    if (hinted && (await refreshSession())) {
      const user = await call(client.GET('/me')).catch(() => null);
      set({ user, ready: true });
    } else set({ ready: true });
  },
  signIn: async (r) => {
    await keepSession(r);
    localStorage.setItem(HINT, '1');
    forget();
    const guest = useGuest.getState();
    if (guest.items.length) {
      const merged = await call(client.POST('/cart/merge', { body: { items: guest.items } })).catch(() => null);
      if (merged) {
        if (guest.couponCode) await call(client.PUT('/cart/coupon', { body: { code: guest.couponCode } })).catch(() => null);
        guest.clear();
      }
    }
    set({ user: r.user, ready: true });
  },
  signOut: async () => {
    const refreshToken = (await storedRefresh()) ?? undefined;
    await call(client.POST('/auth/logout', { body: { refreshToken, pushToken: localStorage.getItem('dv-push-token') ?? undefined } })).catch(() => null);
    localStorage.removeItem(HINT);
    localStorage.removeItem('dv-push-token');
    await dropSession();
    forget();
    set({ user: null });
  },
  setUser: (user) => set({ user }),
}));
whenSignedOut(() => { localStorage.removeItem(HINT); forget(); useSession.setState({ user: null }); });
