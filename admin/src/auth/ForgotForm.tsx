import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, call } from '@/api/client';
import { messageOf } from '@/api/errors';
import type { Admin } from '@/api/types';
import { showServerErrors } from '@/lib/form-errors';
import { newPassword } from '@/lib/form-schema';
import { PasswordField } from '@/pages/PasswordField';
import { Button } from '@/ui/button';
import { ErrorBanner } from '@/ui/dialog';
import { TextField } from '@/ui/fields';

const Ask = z.object({ email: z.string().trim().pipe(z.email('Enter a valid email address.')) });
const Reset = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'), password: newPassword });
const WAIT_SECONDS = 30;
interface Sent { email: string; sentTo: string; testCode: string | null }

/** Two steps: ask for a code by email, then choose a new password with it. */
export function ForgotForm({ onLogin, onBack }: { onLogin: (accessToken: string, admin: Admin) => void; onBack: () => void }) {
  const [sent, setSent] = useState<Sent | null>(null);
  const ask = useForm({ resolver: zodResolver(Ask), defaultValues: { email: '' } });
  const send = async (email: string) => setSent({ email, ...(await call(api.POST('/admin/auth/forgot', { body: { email } }))) });
  const submit = ask.handleSubmit(async ({ email }) => {
    try { await send(email); } catch (e) { showServerErrors(ask, e); }
  });
  if (sent) return <ResetForm sent={sent} onLogin={onLogin} onResend={() => send(sent.email)} onBack={() => setSent(null)} />;
  return (
    <form key="ask" onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      <h1 className="font-display text-4xl">Forgot your password?</h1>
      <p className="text-muted">Enter the email you log in with. We will send you a code.</p>
      <TextField control={ask.control} name="email" label="Email" placeholder="you@example.com" type="email" autoComplete="username" />
      <ErrorBanner message={ask.formState.errors.root?.server?.message} />
      <Button type="submit" look="primary" busy={ask.formState.isSubmitting} className="w-full">Send code</Button>
      <Button look="quiet" onClick={onBack}>Back to log in</Button>
    </form>
  );
}

function ResetForm({ sent, onLogin, onResend, onBack }: { sent: Sent; onLogin: (accessToken: string, admin: Admin) => void; onResend: () => Promise<void>; onBack: () => void }) {
  const form = useForm({ resolver: zodResolver(Reset), defaultValues: { code: '', password: '' } });
  const [left, setLeft] = useState(WAIT_SECONDS);
  const [resend, setResend] = useState({ busy: false, message: '' });
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const submit = form.handleSubmit(async (body) => {
    try {
      const r = await call(api.POST('/admin/auth/reset', { body: { email: sent.email, ...body } }));
      onLogin(r.accessToken, r.admin);
    } catch (e) {
      showServerErrors(form, e);
    }
  });
  const again = async () => {
    setResend({ busy: true, message: '' });
    try {
      await onResend();
      setLeft(WAIT_SECONDS);
      setResend({ busy: false, message: 'We have sent a new code.' });
    } catch (e) {
      setResend({ busy: false, message: messageOf(e) });
    }
  };
  return (
    <form key="reset" onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      <h1 className="font-display text-4xl">Create a new password</h1>
      <p className="text-muted">If this email has access to the panel, a code is on its way to {sent.sentTo}.</p>
      {sent.testCode && <p role="status" className="bg-info-soft px-3 py-2 text-info">Test mode, no email was sent. Your code is <strong data-testid="test-code">{sent.testCode}</strong></p>}
      <TextField control={form.control} name="code" label="6-digit code" placeholder="Enter the code we sent" autoComplete="one-time-code" maxLength={6} />
      <PasswordField control={form.control} name="password" label="New password" />
      <ErrorBanner message={form.formState.errors.root?.server?.message} />
      <Button type="submit" look="primary" busy={form.formState.isSubmitting} className="w-full">Save password and log in</Button>
      <div className="flex flex-wrap items-center gap-2">
        {left > 0 ? <p className="text-muted tabular-nums">New code in {left} s</p> : <Button look="quiet" busy={resend.busy} onClick={() => void again()}>Send a new code</Button>}
        <Button look="quiet" onClick={onBack}>Use a different email</Button>
      </div>
      {resend.message && <p role="status">{resend.message}</p>}
    </form>
  );
}
