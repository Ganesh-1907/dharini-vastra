import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { call, client, keepSession } from '@/api/client';
import { Button, Input, Meta, Sheet } from '@/components/ui';
import { phoneText } from '@/lib/format';
import { applyErrors, identifierField, newPasswordField, required } from '@/lib/forms';
import { CodeStep, PasswordInput, type Sent } from '@/pages/auth/parts';
import { useSession } from '@/stores/session';
import { useUi } from '@/stores/ui';

const Alert = ({ text }: { text: string | null }) => (text ? <p role="alert" className="font-semibold text-danger">{text}</p> : null);
export default function Profile() {
  const user = useSession((s) => s.user)!;
  const [contact, setContact] = useState<'email' | 'phone' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const rows = [['email', 'Email', user.email, user.emailVerified], ['phone', 'Mobile number', user.phone && phoneText(user.phone), user.phoneVerified]] as const;
  return (
    <div className="container-page max-w-2xl py-12">
      <Meta title="Profile and password" />
      <Link to="/account" className="link">My account</Link><h1 className="mt-3">Profile and password</h1>
      <NameForm />
      <section className="mt-12"><h2 className="text-h3">Contact details</h2><p className="mt-1 text-muted">We send order updates here, and you can log in with either one.</p>
        <dl className="mt-4 border-t border-line">{rows.map(([id, label, value, ok]) => <div key={id} className="flex items-center justify-between gap-4 border-b border-line py-4"><div className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className="break-words">{value ?? 'Not added'}{value && !ok && ' (not confirmed)'}</dd></div><Button look="quiet" aria-label={`${value ? 'Change' : 'Add'} ${label.toLowerCase()}`} onClick={() => setContact(id)}>{value ? 'Change' : 'Add'}</Button></div>)}</dl>
      </section>
      <PasswordForm />
      <section className="mt-14 border-t border-line pt-8"><h2 className="text-h3">Delete account</h2><p className="mt-2 text-muted">This removes your profile, addresses and wishlist for good. Invoices for past orders are kept because the law requires it.</p><Button look="outline" className="mt-5 border-danger text-danger" onClick={() => setDeleting(true)}>Delete my account</Button></section>
      {contact && <ContactSheet kind={contact} onClose={() => setContact(null)} />}
      {deleting && <DeleteSheet onClose={() => setDeleting(false)} />}
    </div>
  );
}
function NameForm() {
  const { user, setUser } = useSession();
  const toast = useUi((s) => s.toast);
  const [problem, setProblem] = useState<string | null>(null);
  const { register, handleSubmit, setError, reset, formState: { errors, isSubmitting, isDirty } } = useForm({ resolver: zodResolver(z.object({ name: required('Enter your name.', 80) })), defaultValues: { name: user?.name ?? '' } });
  const save = handleSubmit(async (body) => { setProblem(null); try { const u = await call(client.PATCH('/me', { body })); setUser(u); reset({ name: u.name }); toast('Name saved.'); } catch (e) { setProblem(applyErrors(e, setError, ['name'])); } });
  return <form noValidate className="mt-8 grid gap-4" onSubmit={(e) => void save(e)}><Input label="Your name" placeholder="Enter your full name" autoComplete="name" error={errors.name?.message} {...register('name')} /><Alert text={problem} /><Button type="submit" className="justify-self-start" disabled={!isDirty} busy={isSubmitting}>Save name</Button></form>;
}
function ContactSheet({ kind, onClose }: { kind: 'email' | 'phone'; onClose: () => void }) {
  const setUser = useSession((s) => s.setUser);
  const toast = useUi((s) => s.toast);
  const [sent, setSent] = useState<(Sent & { identifier: string }) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const email = kind === 'email';
  const schema = z.object({ identifier: identifierField.refine((s) => s.includes('@') === email, email ? 'Enter an email address.' : 'Enter a mobile number.') });
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { identifier: '' } });
  const send = async (identifier: string) => setSent({ identifier, ...(await call(client.POST('/me/contact', { body: { identifier } }))) });
  const submit = handleSubmit(async ({ identifier }) => { setProblem(null); try { await send(identifier); } catch (e) { setProblem(applyErrors(e, setError, ['identifier'])); } });
  return (
    <Sheet open side="center" title={email ? 'Your email' : 'Your mobile number'} onClose={onClose}>
      {sent ? <CodeStep intro={`Enter the code sent to ${sent.sentTo}.`} testCode={sent.testCode} action="Confirm" onBack={() => setSent(null)} onResend={() => send(sent.identifier)}
        onVerify={async (code) => { setUser(await call(client.POST('/me/contact/verify', { body: { identifier: sent.identifier, code } }))); toast(email ? 'Email saved.' : 'Mobile number saved.'); onClose(); }} />
        : <form noValidate className="grid gap-5" onSubmit={(e) => void submit(e)}><Input label={email ? 'New email' : 'New mobile number'} placeholder={email ? 'you@example.com' : '98765 43210'} type={email ? 'email' : 'tel'} autoComplete={email ? 'email' : 'tel-national'} hint="We send a code to confirm it is yours." error={errors.identifier?.message} {...register('identifier')} /><Alert text={problem} /><Button type="submit" busy={isSubmitting}>Send code</Button></form>}
    </Sheet>
  );
}
function PasswordForm() {
  const toast = useUi((s) => s.toast);
  const [problem, setProblem] = useState<string | null>(null);
  const { register, handleSubmit, setError, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ current: z.string().min(1, 'Enter your current password.'), password: newPasswordField })), defaultValues: { current: '', password: '' } });
  const save = handleSubmit(async (body) => { setProblem(null); try { await keepSession(await call(client.POST('/me/password', { body }))); reset(); toast('Password changed. Your other devices are logged out.'); } catch (e) { setProblem(applyErrors(e, setError, ['current', 'password'])); } });
  return (
    <form noValidate className="mt-12 grid gap-4" onSubmit={(e) => void save(e)}>
      <div><h2 className="text-h3">Change password</h2><p className="mt-1 text-muted">This also logs you out on every other device.</p></div>
      <PasswordInput label="Current password" autoComplete="current-password" error={errors.current?.message} {...register('current')} />
      <PasswordInput label="New password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." error={errors.password?.message} {...register('password')} />
      <Alert text={problem} /><Button type="submit" className="justify-self-start" busy={isSubmitting}>Change password</Button>
    </form>
  );
}
function DeleteSheet({ onClose }: { onClose: () => void }) {
  const signOut = useSession((s) => s.signOut);
  const toast = useUi((s) => s.toast);
  const navigate = useNavigate();
  const [problem, setProblem] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ password: z.string().min(1, 'Enter your password.'), sure: z.literal(true, 'Tick the box to continue.') })), defaultValues: { password: '', sure: false as unknown as true } });
  const remove = handleSubmit(async ({ password }) => {
    setProblem(null);
    try { await call(client.POST('/me/delete', { body: { password } })); } catch (e) { setProblem(applyErrors(e, setError, ['password'])); return; }
    toast('Your account has been deleted.');
    await navigate('/', { flushSync: true });
    await signOut();
  });
  return (
    <Sheet open side="center" title="Delete your account?" onClose={onClose}>
      <form noValidate className="grid gap-5" onSubmit={(e) => void remove(e)}>
        <p>Your profile, addresses, wishlist and cart are removed and cannot be brought back.</p>
        <PasswordInput label="Password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
        <div><label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 shrink-0 accent-primary" {...register('sure')} />I understand this is permanent</label>{errors.sure && <p role="alert" className="text-sm font-semibold text-danger">{errors.sure.message}</p>}</div>
        <Alert text={problem} />
        <div className="flex flex-wrap gap-3"><Button type="submit" busy={isSubmitting}>Delete account</Button><Button look="outline" onClick={onClose}>Keep account</Button></div>
      </form>
    </Sheet>
  );
}
