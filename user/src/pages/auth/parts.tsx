import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { messageOf } from '@/api/client';
import { Button, Icon, Input, Picture } from '@/components/ui';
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
    <div className="grid lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-2">
      {/* A strip above the form on phones, and half the page on wide screens. The photo is cropped from a wide one, so it needs a wide size. */}
      <div className="relative h-44 sm:h-60 lg:h-auto"><Picture eager url="/images/hero-palace-{w}.webp" alt="" sizes="100vw" focusX={82} className="absolute inset-0 size-full" /></div>
      <div className="container-page max-w-xl py-8 lg:self-center lg:py-12"><h1>{title}</h1>{text && <p className="mt-3 text-muted">{text}</p>}<div className="mt-8">{children}</div></div>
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
  <Input label="6-digit code" placeholder="Enter the code we sent" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={value} error={error} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />
);
/** A password with an eye button that shows what was typed. */
export function PasswordInput(p: React.ComponentProps<typeof Input>) {
  const [shown, setShown] = useState(false);
  const isNew = p.autoComplete === 'new-password';
  return (
    <Input placeholder={isNew ? 'Type a new password' : `Enter your ${p.label.toLowerCase()}`} autoCapitalize="none" spellCheck={false} {...p} type={shown ? 'text' : 'password'} end={
      <button type="button" aria-pressed={shown} aria-label={`Show ${p.label.toLowerCase()}`} title={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-md text-muted hover:text-ink">
        <Icon name={shown ? 'eyeOff' : 'eye'} className="size-[22px]" />
      </button>
    } />
  );
}
