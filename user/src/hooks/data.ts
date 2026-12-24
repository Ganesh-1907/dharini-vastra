import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { call, client, messageOf, type Schemas } from '@/api/client';
import { tap } from '@/native';
import { useGuest, type GuestLine } from '@/stores/guest';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';

type Cart = Schemas['Cart'];
export const useSite = () => useQuery({ queryKey: ['site'], queryFn: () => call(client.GET('/site')), staleTime: 10 * 60_000 });
export const useHome = () => useQuery({ queryKey: ['home'], queryFn: () => call(client.GET('/home')), staleTime: 5 * 60_000 });

/** Where to send someone who must log in first, and bring them back after. */
export function useLoginGate() {
  const navigate = useNavigate();
  const here = useLocation();
  const user = useSession((s) => s.user);
  return () => {
    if (user) return true;
    void navigate(`/login?next=${encodeURIComponent(here.pathname + here.search)}`);
    return false;
  };
}

/** One cart for everybody: kept on the server when logged in, on the device for guests. Prices always come from the server. */
export function useCart() {
  const qc = useQueryClient();
  const { user, ready } = useSession();
  const guest = useGuest();
  const toast = useUi((s) => s.toast);
  const key = user ? ['cart', user.id] : ['cart', 'guest', guest.items, guest.couponCode];
  const query = useQuery({
    queryKey: key, enabled: ready, staleTime: 20_000, placeholderData: (old: Cart | undefined) => old,
    queryFn: () => (user ? call(client.GET('/cart')) : call(client.POST('/cart/guest', { body: { items: guest.items, couponCode: guest.couponCode } }))),
  });
  const save = (c: Cart) => { if (user) qc.setQueryData(['cart', user.id], c); };
  const lines = query.data?.lines ?? [];
  const setGuest = (id: string, patch: Partial<GuestLine> | null) => {
    const items = useGuest.getState().items;
    const old = items.find((i) => i.variantId === id);
    useGuest.getState().setItems(patch === null ? items.filter((i) => i.variantId !== id)
      : old ? items.map((i) => (i.variantId === id ? { ...i, ...patch } : i)) : [...items, { variantId: id, quantity: 1, saved: false, ...patch }]);
  };
  const onError = (e: unknown) => toast(messageOf(e), { tone: 'error' });

  const add = useMutation({
    mutationFn: async ({ variantId, quantity = 1 }: { variantId: string; quantity?: number }) => {
      void tap();
      if (user) return save(await call(client.POST('/cart/items', { body: { variantId, quantity } })));
      const old = useGuest.getState().items.find((i) => i.variantId === variantId);
      const wanted = (old && !old.saved ? old.quantity : 0) + quantity;
      const check = await call(client.POST('/cart/guest', { body: { items: [{ variantId, quantity: Math.min(wanted, 10), saved: false }], couponCode: null } }));
      const line = check.lines[0];
      if (!line || line.maxQuantity === 0) throw new Error('This item is out of stock.');
      if (wanted > line.maxQuantity) throw new Error(line.available < 10 ? `Only ${line.available} available.` : 'You can buy up to 10 of one item.');
      setGuest(variantId, { quantity: wanted, saved: false });
    }, onError,
  });
  const update = useMutation({
    mutationFn: async ({ variantId, ...patch }: { variantId: string; quantity?: number; saved?: boolean }) => {
      if (user) save(await call(client.PATCH('/cart/items/{variantId}', { params: { path: { variantId } }, body: patch })));
      else setGuest(variantId, patch);
    }, onError,
  });
  const remove = useMutation({
    mutationFn: async (variantId: string) => {
      if (user) save(await call(client.DELETE('/cart/items/{variantId}', { params: { path: { variantId } } })));
      else setGuest(variantId, null);
    }, onError,
  });
  /** Rejects with the reason, so the coupon box can show it beside the field. */
  const coupon = useMutation({
    mutationFn: async (code: string | null) => {
      if (user) return save(await call(client.PUT('/cart/coupon', { body: { code } })));
      if (code) {
        const c = await call(client.POST('/cart/guest', { body: { items: useGuest.getState().items, couponCode: code } }));
        if (c.quote.couponError) throw new Error(c.quote.couponError);
      }
      useGuest.getState().setCoupon(code?.toUpperCase() ?? null);
    },
  });
  const active = lines.filter((l) => !l.saved);
  return { ...query, cart: query.data, lines: active, saved: lines.filter((l) => l.saved), count: active.reduce((a, l) => a + l.quantity, 0), add, update, remove, coupon };
}

export function useWishlist() {
  const qc = useQueryClient();
  const user = useSession((s) => s.user);
  const gate = useLoginGate();
  const toast = useUi((s) => s.toast);
  const query = useQuery({ queryKey: ['wishlist'], enabled: !!user, queryFn: () => call(client.GET('/me/wishlist')) });
  const items = user ? query.data ?? [] : [];
  const has = (id: string) => items.some((p) => p.id === id);
  const change = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => {
      const params = { path: { productId: id } };
      return on ? call(client.PUT('/me/wishlist/{productId}', { params })) : call(client.DELETE('/me/wishlist/{productId}', { params }));
    },
    onSuccess: (list) => qc.setQueryData(['wishlist'], list),
    onError: (e) => toast(messageOf(e), { tone: 'error' }),
  });
  return { ...query, items, has, pending: change.isPending ? change.variables.id : null, toggle: (id: string) => { if (gate()) { void tap(); change.mutate({ id, on: !has(id) }); } } };
}
