import { useId, useLayoutEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { messageOf } from '@/api/errors';
import { Button, IconButton } from './button';

interface DialogProps { title: string; onClose: () => void; busy?: boolean; wide?: boolean; children: ReactNode }

/** Native modal dialog: the browser traps focus, closes on Escape and gives focus back. Render it to open it. */
export function Dialog({ title, onClose, busy, wide, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={id}
      // A file picker inside also sends "cancel", so only the dialog's own counts.
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); if (!busy) onClose(); }}
      onClose={(e) => { if (e.target === e.currentTarget && !e.currentTarget.open) onClose(); }}
      onSubmit={(e) => e.stopPropagation()}
      className={`m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface p-0 text-text ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface py-2 pr-2 pl-5">
        <h2 id={id} className="font-display text-xl leading-tight">{title}</h2>
        <IconButton label="Close" icon="close" onClick={onClose} disabled={busy} />
      </div>
      <div className="p-5">{children}</div>
    </dialog>,
    document.body,
  );
}

export function ErrorBanner({ message }: { message?: string | undefined }) {
  return message ? <p role="alert" className="border-l-4 border-danger bg-danger-soft px-3 py-2">{message}</p> : null;
}

interface FormDialogProps extends DialogProps { submit: string; danger?: boolean; disabled?: boolean; error?: unknown; message?: string | undefined; onSubmit: () => void }
/** A dialog that is one small form, with its error shown above the buttons. */
export function FormDialog({ submit, danger, disabled, error, message, onSubmit, children, ...dialog }: FormDialogProps) {
  const send = (e: FormEvent) => { e.preventDefault(); if (!dialog.busy) onSubmit(); };
  return (
    <Dialog {...dialog}>
      <form onSubmit={send} noValidate className="space-y-4">
        {children}
        <ErrorBanner message={message ?? (error ? messageOf(error) : undefined)} />
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button onClick={dialog.onClose} disabled={dialog.busy}>Close</Button>
          <Button type="submit" look={danger ? 'danger' : 'primary'} busy={dialog.busy} disabled={disabled}>{submit}</Button>
        </div>
      </form>
    </Dialog>
  );
}
