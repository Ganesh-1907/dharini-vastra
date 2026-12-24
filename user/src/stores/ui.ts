import { create } from 'zustand';

export type Theme = 'light' | 'dark' | 'system';
interface Toast { id: number; text: string; tone: 'plain' | 'error'; action?: { label: string; to: string } }
interface Flight { id: number; image: string; from: DOMRect }
interface Ui {
  theme: Theme; setTheme: (t: Theme) => void;
  cartOpen: boolean; setCartOpen: (v: boolean) => void;
  searchOpen: boolean; setSearchOpen: (v: boolean) => void;
  toasts: Toast[]; toast: (text: string, o?: { tone?: Toast['tone']; action?: Toast['action'] }) => void; dismiss: (id: number) => void;
  /** Pictures on their way to the cart icon. */
  flights: Flight[]; fly: (image: string, from: DOMRect) => void; land: (id: number) => void;
}
let next = 1;
const saved = () => { try { return (localStorage.getItem('dv-theme') as Theme | null) ?? 'system'; } catch { return 'system'; } };
export const systemDark = () => matchMedia('(prefers-color-scheme: dark)');
export function applyTheme(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && systemDark().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--c-bg').trim());
  window.dispatchEvent(new CustomEvent('dv-theme', { detail: { dark } }));
}
export const useUi = create<Ui>((set, get) => ({
  theme: saved(),
  setTheme: (theme) => { try { localStorage.setItem('dv-theme', theme); } catch { /* storage is off */ } applyTheme(theme); set({ theme }); },
  cartOpen: false, setCartOpen: (cartOpen) => set({ cartOpen }),
  searchOpen: false, setSearchOpen: (searchOpen) => set({ searchOpen }),
  toasts: [],
  toast: (text, o) => {
    const id = next++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone: o?.tone ?? 'plain', action: o?.action }] }));
    setTimeout(() => get().dismiss(id), o?.tone === 'error' ? 7000 : 4500);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  flights: [], fly: (image, from) => set((s) => ({ flights: [...s.flights, { id: next++, image, from }] })), land: (id) => set((s) => ({ flights: s.flights.filter((f) => f.id !== id) })),
}));
