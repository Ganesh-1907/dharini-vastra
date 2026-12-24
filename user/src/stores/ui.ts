import { create } from 'zustand';

export type Theme = 'light' | 'dark' | 'system';
interface Toast { id: number; text: string; tone: 'plain' | 'error'; action?: { label: string; to: string } }
interface Ui {
  theme: Theme; setTheme: (t: Theme) => void;
  cartOpen: boolean; setCartOpen: (v: boolean) => void;
  searchOpen: boolean; setSearchOpen: (v: boolean) => void;
  toasts: Toast[]; toast: (text: string, o?: { tone?: Toast['tone']; action?: Toast['action'] }) => void; dismiss: (id: number) => void;
}
let next = 1;
const saved = () => { try { return (localStorage.getItem('dv-theme') as Theme | null) ?? 'light'; } catch { return 'light'; } };
export const systemDark = () => matchMedia('(prefers-color-scheme: dark)');
export function applyTheme(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && systemDark().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--c-deep').trim());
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
}));
