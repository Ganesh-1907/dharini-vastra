import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { call, client, messageOf, type Schemas } from '@/api/client';
import { AddressForm, AddressText } from '@/components/AddressForm';
import { Button, Empty, Failed, Meta, Sheet, Skeleton } from '@/components/ui';
import { useUi } from '@/stores/ui';

type Address = Schemas['Address'];
export default function Addresses() {
  const qc = useQueryClient();
  const toast = useUi((s) => s.toast);
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const [removing, setRemoving] = useState<Address | null>(null);
  const q = useQuery({ queryKey: ['addresses'], queryFn: () => call(client.GET('/me/addresses')) });
  const store = (list: Address[]) => qc.setQueryData(['addresses'], list);
  const onError = (e: unknown) => toast(messageOf(e), { tone: 'error' });
  const makeDefault = useMutation({ mutationFn: ({ id, ...a }: Address) => call(client.PUT('/me/addresses/{id}', { params: { path: { id } }, body: { ...(a as Schemas['AddressInput']), isDefault: true } })), onSuccess: store, onError });
  const remove = useMutation({ mutationFn: (id: string) => call(client.DELETE('/me/addresses/{id}', { params: { path: { id } } })), onSuccess: (l) => { store(l); setRemoving(null); toast('Address removed.'); }, onError });
  return (
    <div className="container-page max-w-3xl py-12">
      <Meta title="Addresses" />
      <Link to="/account" className="link">My account</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4"><h1>Addresses</h1>{!!q.data?.length && <Button onClick={() => setEditing('new')}>Add an address</Button>}</div>
      {q.error && !q.data ? <Failed error={q.error} retry={() => void q.refetch()} /> : !q.data ? <Skeleton className="mt-8 h-40" /> : !q.data.length ? <Empty title="No saved addresses" text="Save one now to check out faster."><Button onClick={() => setEditing('new')}>Add an address</Button></Empty> : (
        <ul className="mt-8 border-t border-line">{q.data.map((a) => <li key={a.id} className="border-b border-line py-6">
          {a.isDefault && <p className="mb-1 text-sm font-semibold text-accent">Default address</p>}<AddressText address={a} />
          <div className="mt-2 flex flex-wrap gap-x-6"><Button look="quiet" aria-label={`Edit address for ${a.name}, ${a.city}`} onClick={() => setEditing(a)}>Edit</Button>{!a.isDefault && <Button look="quiet" busy={makeDefault.isPending && makeDefault.variables.id === a.id} onClick={() => makeDefault.mutate(a)}>Make default</Button>}<Button look="quiet" aria-label={`Remove address for ${a.name}, ${a.city}`} onClick={() => setRemoving(a)}>Remove</Button></div>
        </li>)}</ul>
      )}
      <Sheet open={editing !== null} title={editing === 'new' ? 'Add an address' : 'Edit address'} onClose={() => setEditing(null)}>{editing && <AddressForm address={editing === 'new' ? undefined : editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); toast('Address saved.'); }} />}</Sheet>
      <Sheet open={removing !== null} side="center" title="Remove this address?" onClose={() => setRemoving(null)}>{removing && <><AddressText address={removing} /><p className="mt-4 text-muted">Orders already sent there are not affected.</p><div className="mt-6 flex flex-wrap gap-3"><Button busy={remove.isPending} onClick={() => remove.mutate(removing.id)}>Remove address</Button><Button look="outline" onClick={() => setRemoving(null)}>Keep it</Button></div></>}</Sheet>
    </div>
  );
}
