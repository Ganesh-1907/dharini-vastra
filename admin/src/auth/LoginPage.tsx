import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, call } from '@/api/client';
import type { Admin } from '@/api/types';
import { showServerErrors } from '@/lib/form-errors';
import { imageUrl } from '@/lib/image';
import { Button } from '@/ui/button';
import { ErrorBanner } from '@/ui/dialog';
import { TextField } from '@/ui/fields';
import { ForgotForm } from './ForgotForm';

const email = z.string().trim().pipe(z.email('Enter a valid email address.'));
const Login = z.object({ email, password: z.string().min(1, 'Enter your password.') });
type OnLogin = (accessToken: string, admin: Admin) => void;

function LoginForm({ expired, onLogin, onForgot }: { expired: boolean; onLogin: OnLogin; onForgot: () => void }) {
  const form = useForm({ resolver: zodResolver(Login), defaultValues: { email: '', password: '' } });
  const submit = form.handleSubmit(async (body) => {
    try {
      const r = await call(api.POST('/admin/auth/login', { body }));
      onLogin(r.accessToken, r.admin);
    } catch (e) {
      showServerErrors(form, e);
    }
  });
  const { errors, isSubmitting } = form.formState;
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      <h1 className="font-display text-4xl">Log in</h1>
      {expired && <p role="status" className="bg-info-soft px-3 py-2 text-info">Your session ended. Log in to continue.</p>}
      <TextField control={form.control} name="email" label="Email" placeholder="you@example.com" type="email" autoComplete="username" />
      <TextField control={form.control} name="password" label="Password" placeholder="Enter your password" type="password" autoComplete="current-password" />
      <ErrorBanner message={errors.root?.server?.message} />
      <Button type="submit" look="primary" busy={isSubmitting} className="w-full">Log in</Button>
      <Button look="quiet" onClick={onForgot}>Forgot your password?</Button>
    </form>
  );
}

export function LoginPage({ expired, onLogin }: { expired: boolean; onLogin: OnLogin }) {
  const [forgot, setForgot] = useState(false);
  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <title>{`${forgot ? 'Forgot password' : 'Log in'} | Dharini Vastra admin`}</title>
      <div className="deep relative isolate flex items-center justify-center gap-4 overflow-hidden bg-surface p-6 text-text md:flex-col">
        <img src={imageUrl('/images/hero-temple-{w}.webp', 1200)} alt="" className="absolute inset-0 -z-10 size-full object-cover object-[78%_30%] opacity-35" />
        <img src="/logo.webp" alt="" width={176} height={176} className="size-16 md:size-44" />
        <div className="md:text-center">
          <p className="font-display text-3xl text-gold-soft md:text-5xl">Dharini Vastra</p>
          <p className="mt-1">Store admin</p>
        </div>
      </div>
      <div className="flex items-start justify-center px-5 py-10 md:items-center">
        <div className="w-full max-w-sm">
          {forgot ? <ForgotForm onLogin={onLogin} onBack={() => setForgot(false)} /> : <LoginForm expired={expired} onLogin={onLogin} onForgot={() => setForgot(true)} />}
        </div>
      </div>
    </main>
  );
}
