import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { messageOf } from '@/api/client';
import { Button, Input, Picture } from '@/components/ui';
import { useNow } from '@/hooks/useNow';

export interface Sent { sentTo: string; testCode: string | null }
/** Keeps the page to return to when moving between login, register and reset. */
export function useNextQuery() {
  const [params] = useSearchParams();
  const next = params.get('next');
  return { next, query: next ? `?next=${encodeURIComponent(next)}` : '' };
}
export function AuthPage({ title, text, children }: { title: string; text?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid lg:min-h-[calc(100dvh-88px)] lg:grid-cols-2">
      <Picture url="/images/hero-evening-{w}.webp" alt="" sizes="50vw" className="hidden size-full max-h-[1000px] lg:block" />
      <div className="container-page max-w-xl py-12 lg:self-center"><h1>{title}</h1>{text && <p className="mt-3 text-muted">{text}</p>}<div className="mt-8">{children}</div></div>
    </div>
  );
}
export function TestCode({ code }: { code: string | null }) {
  if (!code) return null;
  return <p role="status" className="border border-dashed border-gold bg-sunken p-4 text-[15px]"><strong>Test mode.</strong> No message was sent. Your code is <strong className="text-lg tracking-widest tabular-nums" data-testid="test-code">{code}</strong></p>;
}
const WAIT = 30_000;
export function Resend({ onResend }: { onResend: () => Promise<unknown> }) {
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [state, setState] = useState<{ busy: boolean; message: string; failed: boolean }>({ busy: false, message: '', failed: false });
  const left = Math.ceil((sentAt + WAIT - useNow()) / 1000);
  const send = async () => {
    setState({ busy: true, message: '', failed: false });
    try { await onResend(); setSentAt(Date.now()); setState({ busy: false, message: 'We have sent a new code.', failed: false }); }
    catch (e) { setState({ busy: false, message: messageOf(e), failed: true }); }
  };
  return (
    <div>
      {left > 0 ? <p className="flex min-h-12 items-center text-muted tabular-nums">You can ask for a new code in {left} s</p> : <Button look="quiet" busy={state.busy} onClick={() => void send()}>Send a new code</Button>}
      {state.message && <p role="status" className={`text-sm ${state.failed ? 'font-semibold text-danger' : 'text-success'}`}>{state.message}</p>}
    </div>
  );
}
/** The six-digit code step, shared by sign-up, contact changes and guest tracking. */
export function CodeStep({ intro, testCode, onVerify, onResend, onBack, backLabel = 'Change this', action }: { intro: ReactNode; testCode: string | null; onVerify: (code: string) => Promise<unknown>; onResend: () => Promise<unknown>; onBack: () => void; backLabel?: string; action: string }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code.');
    setBusy(true); setError('');
    try { await onVerify(code); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <p>{intro} <button type="button" className="link min-h-11" onClick={onBack}>{backLabel}</button></p>
      <TestCode code={testCode} />
      <CodeInput value={code} onChange={setCode} error={error} />
      <Button type="submit" busy={busy}>{action}</Button>
      <Resend onResend={onResend} />
    </form>
  );
}
export const CodeInput = ({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) => (
  <Input label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={value} error={error} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />
);
export function PasswordInput({ label, error, hint, ...p }: React.ComponentProps<typeof Input>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input label={label} error={error} hint={hint} {...p} type={shown ? 'text' : 'password'} />
      <button type="button" aria-pressed={shown} aria-label={`Show ${label.toLowerCase()}`} onClick={() => setShown(!shown)} className="absolute top-0 right-0 min-h-7 px-1 text-sm font-semibold text-accent underline underline-offset-4">{shown ? 'Hide' : 'Show'}</button>
    </div>
  );
}
