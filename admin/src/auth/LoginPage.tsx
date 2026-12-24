import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, call } from '@/api/client';
import type { Admin } from '@/api/types';
import { showServerErrors } from '@/lib/form-errors';
import { Button } from '@/ui/button';
import { ErrorBanner } from '@/ui/dialog';
import { TextField } from '@/ui/fields';

const Login = z.object({ email: z.string().trim().pipe(z.email('Enter a valid email address.')), password: z.string().min(1, 'Enter your password.') });

export function LoginPage({ expired, onLogin }: { expired: boolean; onLogin: (accessToken: string, admin: Admin) => void }) {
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
    <main className="grid min-h-dvh md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <title>Log in | Dharini Vastra admin</title>
      <div className="zari-x md:zari-y flex items-center justify-center gap-4 bg-primary p-6 text-on-primary md:flex-col md:border-b-0">
        <img src="/logo.webp" alt="" width={176} height={176} className="size-16 md:size-44" />
        <div className="md:text-center">
          <p className="font-display text-3xl font-semibold md:text-5xl">Dharini Vastra</p>
          <p className="mt-1">Store admin</p>
        </div>
      </div>
      <div className="flex items-start justify-center px-5 py-10 md:items-center">
        <form onSubmit={(e) => void submit(e)} noValidate className="w-full max-w-sm space-y-4">
          <h1 className="font-display text-4xl font-semibold">Log in</h1>
          {expired && <p role="status" className="bg-info-soft px-3 py-2 text-info">Your session ended. Log in to continue.</p>}
          <TextField control={form.control} name="email" label="Email" type="email" autoComplete="username" />
          <TextField control={form.control} name="password" label="Password" type="password" autoComplete="current-password" />
          <ErrorBanner message={errors.root?.server?.message} />
          <Button type="submit" look="primary" busy={isSubmitting} className="w-full">Log in</Button>
          <p className="text-muted">Forgotten your password? Ask the store owner to set a new one from the Team page.</p>
        </form>
      </div>
    </main>
  );
}
