import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate } from 'react-router';
import { z } from 'zod';
import { call, client } from '@/api/client';
import { Button, Input, Meta } from '@/components/ui';
import { applyErrors, identifierField, newPasswordField, required, safeNext } from '@/lib/forms';
import { useSession } from '@/stores/session';
import { AuthPage, CodeStep, PasswordInput, useNextQuery, type Sent } from './parts';

const schema = z.object({ name: required('Enter your name.', 80), identifier: identifierField, password: newPasswordField });

export default function Register() {
  const { user, signIn } = useSession();
  const { next, query } = useNextQuery();
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState<(Sent & { identifier: string }) | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { name: '', identifier: '', password: '' } });
  if (user) return <Navigate replace to={safeNext(next)} />;

  const submit = handleSubmit(async (body) => {
    setProblem(null);
    try { setSent({ identifier: body.identifier, ...(await call(client.POST('/auth/register', { body }))) }); } catch (e) { setProblem(applyErrors(e, setError, ['name', 'identifier', 'password'])); }
  });
  return (
    <AuthPage title={sent ? 'Enter your code' : 'Create your account'} text={sent ? undefined : <>Already have an account? <Link className="link" to={`/login${query}`}>Log in</Link></>}>
      <Meta title="Create an account" />
      {/* The form stays in the page so that going back keeps what was typed. */}
      <form noValidate hidden={!!sent} onSubmit={(e) => void submit(e)}>
        <div className="grid gap-5">
          <Input label="Your name" placeholder="Enter your full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
          <Input label="Email or mobile number" placeholder="you@example.com or 98765 43210" autoComplete="username" autoCapitalize="none" hint="We send a code here to confirm it is yours." error={errors.identifier?.message} {...register('identifier')} />
          <PasswordInput label="Password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={errors.password?.message} {...register('password')} />
          {problem && <p role="alert" className="font-semibold text-danger">{problem}</p>}
          <Button type="submit" busy={isSubmitting}>Create account</Button>
          <p className="text-sm text-muted">By creating an account you accept our <Link className="link" to="/terms">terms</Link> and <Link className="link" to="/privacy">privacy policy</Link>.</p>
        </div>
      </form>
      {sent && <CodeStep intro={`We sent it to ${sent.sentTo}.`} testCode={sent.testCode} action="Confirm and continue" onBack={() => setSent(null)}
        onResend={async () => setSent({ identifier: sent.identifier, ...(await call(client.POST('/auth/resend', { body: { identifier: sent.identifier } }))) })}
        onVerify={async (code) => signIn(await call(client.POST('/auth/verify', { body: { identifier: sent.identifier, code } })))} />}
    </AuthPage>
  );
}
