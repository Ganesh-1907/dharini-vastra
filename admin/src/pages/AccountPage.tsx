import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, call } from '@/api/client';
import { setToken } from '@/api/session';
import { useSession } from '@/auth/session-context';
import { showServerErrors } from '@/lib/form-errors';
import { newPassword } from '@/lib/form-schema';
import { ROLE } from '@/lib/labels';
import { ThemePicker } from '@/layout/ThemePicker';
import { Button } from '@/ui/button';
import { ErrorBanner } from '@/ui/dialog';
import { TextField } from '@/ui/fields';
import { Facts, PageHeader, Section } from '@/ui/page';
import { useToast } from '@/ui/toast';
import { PasswordField } from './PasswordField';

const PasswordSchema = z.object({ current: z.string().min(1, 'Enter your current password.'), password: newPassword })
  .refine((v) => v.current !== v.password, { path: ['password'], message: 'Choose a password that is different from the current one.' });
const BLANK = { current: '', password: '' };

function PasswordForm() {
  const form = useForm({ resolver: zodResolver(PasswordSchema), defaultValues: BLANK });
  const toast = useToast();
  const submit = form.handleSubmit(async (body) => {
    try {
      const r = await call(api.POST('/admin/me/password', { body }));
      // Every older login has ended, this one included, so carry on with the new one.
      setToken(r.accessToken);
      form.reset(BLANK);
      toast.good('Your password is changed. Other devices are logged out.');
    } catch (e) {
      showServerErrors(form, e);
    }
  });
  const { errors, isSubmitting } = form.formState;
  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="max-w-sm space-y-4">
      <TextField control={form.control} name="current" label="Current password" placeholder="Enter your current password" type="password" autoComplete="current-password" maxLength={128} />
      <PasswordField control={form.control} name="password" label="New password" />
      <ErrorBanner message={errors.root?.server?.message} />
      <Button type="submit" look="primary" busy={isSubmitting}>Change password</Button>
    </form>
  );
}

export default function AccountPage() {
  const { admin, logOut } = useSession();
  const [leaving, setLeaving] = useState(false);
  const leave = async () => {
    setLeaving(true);
    await logOut();
    setLeaving(false);
  };
  return (
    <>
      <PageHeader title="My account">
        <Button busy={leaving} onClick={() => void leave()}>Log out</Button>
      </PageHeader>
      <Section title="Details" note="An owner can change your name or role from the Team page.">
        <Facts items={[['Name', admin.name], ['Email', admin.email], ['Role', ROLE[admin.role]]]} />
      </Section>
      <Section title="My password" note="Changing it logs you out on your other devices.">
        <PasswordForm />
      </Section>
      <Section title="Appearance" note="Remembered on this device.">
        <div className="max-w-xs"><ThemePicker /></div>
      </Section>
    </>
  );
}
