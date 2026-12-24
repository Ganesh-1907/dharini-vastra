import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface GuestLine { variantId: string; quantity: number; saved: boolean }
interface Guest { items: GuestLine[]; couponCode: string | null; setItems: (i: GuestLine[]) => void; setCoupon: (c: string | null) => void; clear: () => void }
/** The cart of someone who has not logged in. It joins their account cart at login. */
export const useGuest = create<Guest>()(persist((set) => ({
  items: [], couponCode: null, setItems: (items) => set({ items }), setCoupon: (couponCode) => set({ couponCode }), clear: () => set({ items: [], couponCode: null }),
}), { name: 'dv-guest-cart' }));

interface Recent { ids: string[]; add: (id: string) => void }
export const useRecent = create<Recent>()(persist((set) => ({ ids: [], add: (id) => set((s) => ({ ids: [id, ...s.ids.filter((x) => x !== id)].slice(0, 12) })) }), { name: 'dv-recent' }));
