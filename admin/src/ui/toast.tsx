import { createContext, use, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './button';
import { Icon } from './icon';

interface Toast { id: number; text: string; bad: boolean }
interface ToastApi { good: (text: string) => void; bad: (text: string) => void }
const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const t = use(ToastContext);
  if (!t) throw new Error('useToast needs ToastProvider');
  return t;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const region = useRef<HTMLDivElement>(null);
  const next = useRef(0);
  const remove = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const api = useMemo<ToastApi>(() => {
    const add = (text: string, bad: boolean) => {
      const id = ++next.current;
      setItems((l) => [...l.slice(-3), { id, text, bad }]);
      setTimeout(() => remove(id), bad ? 10_000 : 5_000);
      // Opening the popover again lifts it above any dialog that is showing.
      const el = region.current;
      if (el?.matches(':popover-open')) el.hidePopover();
      el?.showPopover();
    };
    return { good: (t) => add(t, false), bad: (t) => add(t, true) };
  }, [remove]);

  return (
    <ToastContext value={api}>
      {children}
      <div ref={region} popover="manual" role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 top-auto bottom-4 m-0 w-auto space-y-2 overflow-visible border-0 bg-transparent p-0 sm:left-auto sm:w-96">
        {items.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex items-start gap-3 rounded-md border bg-surface py-1.5 pr-1.5 pl-3.5 text-text shadow-lg ${t.bad ? 'border-danger' : 'border-good'}`}>
            <Icon name={t.bad ? 'alert' : 'check'} className={`mt-2 ${t.bad ? 'text-danger' : 'text-good'}`} />
            <p className="grow py-2 break-words">{t.text}</p>
            <IconButton label="Close message" icon="close" onClick={() => remove(t.id)} />
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
