import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate } from 'react-router';
import { z } from 'zod';
import { ApiError, call, client, messageOf } from '@/api/client';
import { Button, Input, Meta } from '@/components/ui';
import { applyErrors, identifierField, safeNext } from '@/lib/forms';
import { useSession } from '@/stores/session';
import { AuthPage, CodeStep, PasswordInput, useNextQuery, type Sent } from './parts';

const schema = z.object({ identifier: identifierField, password: z.string().min(1, 'Enter your password.') });

export default function Login() {
  const { user, signIn } = useSession();
  const { next, query } = useNextQuery();
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState<(Sent & { identifier: string }) | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { identifier: '', password: '' } });
  if (user) return <Navigate replace to={safeNext(next)} />;

  const resend = async (identifier: string) => setPending({ identifier, ...(await call(client.POST('/auth/resend', { body: { identifier } }))) });
  const submit = handleSubmit(async (body) => {
    setProblem(null);
    try { await signIn(await call(client.POST('/auth/login', { body }))); } catch (e) {
      // The password was right but the sign-up was never finished.
      if (e instanceof ApiError && e.code === 'not_verified') await resend(body.identifier).catch((x: unknown) => setProblem(messageOf(x)));
      else setProblem(applyErrors(e, setError, ['identifier', 'password']));
    }
  });
  return (
    <AuthPage title={pending ? 'Confirm your account' : 'Log in'} text={pending ? undefined : <>New here? <Link className="link" to={`/register${query}`}>Create an account</Link></>}>
      <Meta title="Log in" />
      {pending ? (
        <CodeStep intro={`Enter the code sent to ${pending.sentTo}.`} testCode={pending.testCode} action="Confirm and log in" onBack={() => setPending(null)} backLabel="Back to log in" onResend={() => resend(pending.identifier)}
          onVerify={async (code) => signIn(await call(client.POST('/auth/verify', { body: { identifier: pending.identifier, code } })))} />
      ) : (
        <form noValidate onSubmit={(e) => void submit(e)} className="grid gap-5">
          <Input label="Email or mobile number" placeholder="you@example.com or 98765 43210" autoComplete="username" autoCapitalize="none" error={errors.identifier?.message} {...register('identifier')} />
          <PasswordInput label="Password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
          {problem && <p role="alert" className="font-semibold text-danger">{problem}</p>}
          <Button type="submit" busy={isSubmitting}>Log in</Button>
          <Link className="link justify-self-start py-2" to={`/forgot-password${query}`}>Forgot your password?</Link>
        </form>
      )}
    </AuthPage>
  );
}
