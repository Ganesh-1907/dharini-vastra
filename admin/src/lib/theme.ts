import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
const KEY = 'dv-admin-theme';
const listeners = new Set<() => void>();
const media = matchMedia('(prefers-color-scheme: dark)');

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}
let choice = read();

function apply() {
  const dark = choice === 'dark' || (choice === 'system' && media.matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
}
media.addEventListener('change', apply);
addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  choice = read();
  apply();
  listeners.forEach((l) => l());
});

export function setTheme(next: ThemeChoice) {
  choice = next;
  try { localStorage.setItem(KEY, next); } catch { /* storage is blocked, so the choice lasts for this visit */ }
  apply();
  listeners.forEach((l) => l());
}
export const useTheme = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => choice);
