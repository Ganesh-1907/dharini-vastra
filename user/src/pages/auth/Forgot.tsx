import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate } from 'react-router';
import { z } from 'zod';
import { call, client, messageOf } from '@/api/client';
import { Button, Input, Meta } from '@/components/ui';
import { applyErrors, identifierField, newPasswordField, safeNext } from '@/lib/forms';
import { useSession } from '@/stores/session';
import { AuthPage, PasswordInput, Resend, TestCode, useNextQuery, type Sent } from './parts';

const ask = z.object({ identifier: identifierField });
const reset = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'), password: newPasswordField });

export default function Forgot() {
  const { user, signIn } = useSession();
  const { next, query } = useNextQuery();
  const [sent, setSent] = useState<(Sent & { identifier: string }) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const first = useForm({ resolver: zodResolver(ask), defaultValues: { identifier: '' } });
  const second = useForm({ resolver: zodResolver(reset), defaultValues: { code: '', password: '' } });
  if (user) return <Navigate replace to={safeNext(next)} />;

  const send = async (identifier: string) => setSent({ identifier, ...(await call(client.POST('/auth/forgot', { body: { identifier } }))) });
  const start = first.handleSubmit(async ({ identifier }) => { setProblem(null); await send(identifier).catch((e: unknown) => setProblem(messageOf(e))); });
  const finish = second.handleSubmit(async (body) => {
    setProblem(null);
    try { await signIn(await call(client.POST('/auth/reset', { body: { identifier: sent!.identifier, ...body } }))); } catch (e) { setProblem(applyErrors(e, second.setError, ['code', 'password'])); }
  });
  const alert = problem && <p role="alert" className="font-semibold text-danger">{problem}</p>;
  return (
    <AuthPage title={sent ? 'Choose a new password' : 'Reset your password'} text={sent ? `If an account exists, a code is on its way to ${sent.sentTo}.` : 'Enter the email or mobile number you signed up with and we will send you a code.'}>
      <Meta title="Reset your password" />
      {sent ? (
        <form noValidate onSubmit={(e) => void finish(e)} className="grid gap-5">
          <TestCode code={sent.testCode} />
          <Input label="6-digit code" placeholder="Enter the code we sent" inputMode="numeric" autoComplete="one-time-code" maxLength={6} error={second.formState.errors.code?.message} {...second.register('code')} />
          <PasswordInput label="New password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={second.formState.errors.password?.message} {...second.register('password')} />
          {alert}
          <Button type="submit" busy={second.formState.isSubmitting}>Save password and log in</Button>
          <Resend onResend={() => send(sent.identifier)} />
          <Button look="quiet" className="justify-self-start" onClick={() => { setSent(null); setProblem(null); second.reset(); }}>Use a different email or number</Button>
        </form>
      ) : (
        <form noValidate onSubmit={(e) => void start(e)} className="grid gap-5">
          <Input label="Email or mobile number" placeholder="you@example.com or 98765 43210" autoComplete="username" autoCapitalize="none" error={first.formState.errors.identifier?.message} {...first.register('identifier')} />
          {alert}
          <Button type="submit" busy={first.formState.isSubmitting}>Send code</Button>
          <Link className="link justify-self-start py-2" to={`/login${query}`}>Back to log in</Link>
        </form>
      )}
    </AuthPage>
  );
}
