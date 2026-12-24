import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, call } from '@/api/client';
import { ApiError } from '@/api/errors';
import { useAction } from '@/api/query';
import type { Admin, Role } from '@/api/types';
import { useSession } from '@/auth/session-context';
import { date } from '@/lib/format';
import { showServerErrors } from '@/lib/form-errors';
import { newPassword, textUpTo } from '@/lib/form-schema';
import { ROLE } from '@/lib/labels';
import { Badge } from '@/ui/badge';
import { Button, LinkButton } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { FormDialog } from '@/ui/dialog';
import { optionsOf, SelectField, TextField } from '@/ui/fields';
import { PageHeader } from '@/ui/page';
import { QueryView } from '@/ui/states';
import { DataTable, type Column } from '@/ui/table';
import { PasswordField } from './PasswordField';

const name = textUpTo(80).min(1, 'Enter a name.');
const role = z.enum(['OWNER', 'STAFF']);
const AddSchema = z.object({ name, email: z.string().trim().pipe(z.email('Enter a valid email address.')), password: newPassword, role });
const EditSchema = z.object({ name, role });
const ResetSchema = z.object({ password: newPassword });
const ROLE_HINT = 'Staff look after products, orders, customers and reviews. Owners can also change coupons, content, settings and the team.';

type Change = { name?: string; role?: Role; active?: boolean; password?: string };
const change = (id: string, body: Change) => call(api.PATCH('/admin/team/{id}', { params: { path: { id } }, body }));

function AddDialog({ onClose }: { onClose: () => void }) {
  const form = useForm({ resolver: zodResolver(AddSchema), defaultValues: { name: '', email: '', password: '', role: 'STAFF' as Role } });
  const save = useAction((body: z.output<typeof AddSchema>) => call(api.POST('/admin/team', { body })), { toastErrors: false, done: (_, b) => `${b.name} can now log in`, onDone: onClose });
  const submit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync(values);
    } catch (e) {
      showServerErrors(form, e);
      if (e instanceof ApiError && e.status === 409) form.setError('email', { type: 'server', message: e.message }, { shouldFocus: true });
    }
  });
  return (
    <FormDialog title="Add a team member" submit="Add team member" onClose={onClose} onSubmit={() => void submit()} busy={save.isPending} message={form.formState.errors.root?.server?.message}>
      <TextField control={form.control} name="name" label="Name" placeholder="For example: Priya Sharma" maxLength={80} />
      <TextField control={form.control} name="email" label="Email" placeholder="name@example.com" type="email" hint="They log in with this. It cannot be changed later." />
      <PasswordField control={form.control} name="password" label="First password" />
      <SelectField control={form.control} name="role" label="Role" options={optionsOf(ROLE)} hint={ROLE_HINT} />
      <p className="text-muted">No email is sent. Give them the password yourself, and ask them to change it from My password.</p>
    </FormDialog>
  );
}

function EditDialog({ person, self, onClose }: { person: Admin; self: boolean; onClose: () => void }) {
  const form = useForm({ resolver: zodResolver(EditSchema), defaultValues: { name: person.name, role: person.role } });
  const save = useAction((body: z.output<typeof EditSchema>) => change(person.id, self ? { name: body.name } : body), { toastErrors: false, done: (_, b) => `${b.name} is saved`, onDone: onClose });
  const submit = form.handleSubmit(async (values) => {
    try { await save.mutateAsync(values); } catch (e) { showServerErrors(form, e); }
  });
  return (
    <FormDialog title={`Edit ${person.name}`} submit="Save changes" onClose={onClose} onSubmit={() => void submit()} busy={save.isPending} message={form.formState.errors.root?.server?.message}>
      <TextField control={form.control} name="name" label="Name" placeholder="For example: Priya Sharma" maxLength={80} />
      <SelectField control={form.control} name="role" label="Role" options={optionsOf(ROLE)} disabled={self} hint={self ? 'You cannot change your own role. Another owner can.' : ROLE_HINT} />
    </FormDialog>
  );
}

function ResetDialog({ person, onClose }: { person: Admin; onClose: () => void }) {
  const form = useForm({ resolver: zodResolver(ResetSchema), defaultValues: { password: '' } });
  const save = useAction((body: z.output<typeof ResetSchema>) => change(person.id, body), { toastErrors: false, done: `${person.name} has a new password`, onDone: onClose });
  const submit = form.handleSubmit(async (values) => {
    try { await save.mutateAsync(values); } catch (e) { showServerErrors(form, e); }
  });
  return (
    <FormDialog title={`New password for ${person.name}`} submit="Set password" onClose={onClose} onSubmit={() => void submit()} busy={save.isPending} message={form.formState.errors.root?.server?.message}>
      <p>They will be logged out everywhere. Give them the new password yourself, because no email is sent. They can also choose one themselves with Forgot your password on the log in page.</p>
      <PasswordField control={form.control} name="password" label="New password" />
    </FormDialog>
  );
}

type Open = { kind: 'add' } | { kind: 'edit' | 'reset'; person: Admin };

export default function TeamPage() {
  const { admin: me } = useSession();
  const query = useQuery({ queryKey: ['team'], queryFn: () => call(api.GET('/admin/team')) });
  const [open, setOpen] = useState<Open | null>(null);
  const ask = useConfirm();
  const setActive = useAction(({ person, active }: { person: Admin; active: boolean }) => change(person.id, { active }), { done: (_, v) => (v.active ? `${v.person.name} can log in again` : `${v.person.name} can no longer log in`) });
  const toggle = async (person: Admin) => {
    const yes = !person.active || await ask({ title: `Disable ${person.name}?`, body: <p>They will be logged out everywhere and cannot log in until you enable them again. Their past work stays in the audit log.</p>, action: 'Disable', danger: true });
    if (yes) setActive.mutate({ person, active: !person.active });
  };
  const columns: Column<Admin>[] = [
    { id: 'name', header: 'Name', lead: true, cell: (a) => <strong>{a.name}{a.id === me.id && ' (you)'}</strong> },
    { id: 'email', header: 'Email', cell: (a) => a.email },
    { id: 'role', header: 'Role', cell: (a) => ROLE[a.role] },
    { id: 'state', header: 'Access', cell: (a) => (a.active ? <Badge label="Can log in" tone="good" /> : <Badge label="Disabled" />) },
    { id: 'added', header: 'Added', cell: (a) => date(a.createdAt) },
    { id: 'actions', header: 'Actions', lead: true, cell: (a) => (
      <div className="flex flex-wrap gap-1 md:justify-end">
        <Button look="quiet" aria-label={`Edit ${a.name}`} onClick={() => setOpen({ kind: 'edit', person: a })}>Edit</Button>
        {a.id === me.id ? <LinkButton look="quiet" to="/account">Change my password</LinkButton> : (
          <>
            <Button look="quiet" aria-label={`Reset password for ${a.name}`} onClick={() => setOpen({ kind: 'reset', person: a })}>Reset password</Button>
            <Button look="quiet" aria-label={`${a.active ? 'Disable' : 'Enable'} ${a.name}`} disabled={setActive.isPending} onClick={() => void toggle(a)}>{a.active ? 'Disable' : 'Enable'}</Button>
          </>
        )}
      </div>
    ) },
  ];
  const close = () => setOpen(null);
  return (
    <>
      <PageHeader title="Team" note="People who can log in to this panel. Customers with an admin role are listed here too.">
        <Button look="primary" icon="plus" onClick={() => setOpen({ kind: 'add' })}>Add team member</Button>
      </PageHeader>
      <QueryView query={query}>{(list) => <DataTable caption="Team members" rows={list} columns={columns} idOf={(a) => a.id} />}</QueryView>
      {open?.kind === 'add' && <AddDialog onClose={close} />}
      {open?.kind === 'edit' && <EditDialog person={open.person} self={open.person.id === me.id} onClose={close} />}
      {open?.kind === 'reset' && <ResetDialog person={open.person} onClose={close} />}
    </>
  );
}
