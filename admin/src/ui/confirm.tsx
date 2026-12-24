import { createContext, use, useCallback, useState, type ReactNode } from 'react';
import { Button } from './button';
import { Dialog } from './dialog';

interface Question { title: string; body: ReactNode; action: string; danger?: boolean; keep?: string }
type Ask = (q: Question) => Promise<boolean>;
const ConfirmContext = createContext<Ask | null>(null);

export function useConfirm(): Ask {
  const ask = use(ConfirmContext);
  if (!ask) throw new Error('useConfirm needs ConfirmProvider');
  return ask;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null);
  const ask = useCallback<Ask>((q) => new Promise((answer) => setOpen({ ...q, answer })), []);
  const reply = (yes: boolean) => { open?.answer(yes); setOpen(null); };
  return (
    <ConfirmContext value={ask}>
      {children}
      {open && (
        <Dialog title={open.title} onClose={() => reply(false)}>
          <div className="space-y-2">{open.body}</div>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button onClick={() => reply(false)} autoFocus>{open.keep ?? 'Cancel'}</Button>
            <Button look={open.danger ? 'danger' : 'primary'} onClick={() => reply(true)}>{open.action}</Button>
          </div>
        </Dialog>
      )}
    </ConfirmContext>
  );
}
