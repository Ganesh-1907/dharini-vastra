import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useController, useForm, useWatch, type Control } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { api, call } from '@/api/client';
import { useGroups } from '@/api/query';
import type { Group, Product } from '@/api/types';
import { useSession } from '@/auth/session-context';
import { USER_URL } from '@/env';
import { showServerErrors } from '@/lib/form-errors';
import { PRODUCT_STATUS } from '@/lib/labels';
import { Badge } from '@/ui/badge';
import { Button, OutLink } from '@/ui/button';
import { ErrorBanner } from '@/ui/dialog';
import { Check, CheckField, MoneyField, NumberField, optionsOf, SelectField, TextField } from '@/ui/fields';
import { PageHeader, Section } from '@/ui/page';
import { QueryView } from '@/ui/states';
import { useToast } from '@/ui/toast';
import { SAVED, UnsavedPrompt } from '@/ui/unsaved';
import { GroupDialog, KINDS } from '../content/GroupDialog';
import { ImagesField } from './ImagesField';
import { BLANK, ProductSchema, toForm, toInput, type ProductForm } from './product-form';
import { VariantsField } from './VariantsField';
import { VideoField } from './VideoField';

type FormControl = Control<ProductForm, unknown, unknown>;

function GroupSelect({ control, kind, name, label, onAdd }: { control: FormControl; kind: 'categories' | 'fabrics'; name: 'categoryId' | 'fabricId'; label: string; onAdd: (() => void) | undefined }) {
  const groups = useGroups(kind);
  const options = (groups.data ?? []).map((g) => ({ value: g.id, label: g.active ? g.name : `${g.name} (hidden)` }));
  return (
    <div>
      <SelectField control={control} name={name} label={label} options={options} empty={groups.isPending ? 'Loading…' : 'Choose one'} hint={groups.isError ? 'The list could not be loaded. Refresh the page to try again.' : undefined} />
      {onAdd && <Button look="quiet" icon="plus" className="mt-1 -ml-2 px-2" onClick={onAdd}>Add a new {KINDS[kind].one}</Button>}
    </div>
  );
}

function Occasions({ control }: { control: FormControl }) {
  const { field: { value, onChange } } = useController({ control, name: 'occasionIds' });
  const groups = useGroups('occasions');
  return (
    <fieldset>
      <legend className="font-semibold">Occasions</legend>
      <QueryView query={groups} loading={<div className="skeleton h-9" />}>
        {(list) => (
          <div className="flex flex-wrap gap-x-6">
            {list.map((g) => <Check key={g.id} label={g.name} checked={value.includes(g.id)} onChange={(on) => onChange(on ? [...value, g.id] : value.filter((x) => x !== g.id))} />)}
          </div>
        )}
      </QueryView>
    </fieldset>
  );
}

function Discount({ control }: { control: FormControl }) {
  const [price, mrp] = useWatch({ control, name: ['pricePaise', 'mrpPaise'] });
  if (!price || !mrp || mrp <= price) return null;
  return <p className="text-muted">The store will show {Math.round(((mrp - price) / mrp) * 100)}% off.</p>;
}

export function ProductEditor({ product }: { product?: Product }) {
  const form = useForm({ resolver: zodResolver(ProductSchema), defaultValues: product ? toForm(product) : BLANK });
  const control = form.control as unknown as FormControl;
  const { isDirty, isSubmitting, errors } = form.formState;
  const [saved, setSaved] = useState(product);
  const [stock, setStock] = useState<Record<string, number>>({});
  const [uploads, setUploads] = useState(0);
  const blouse = useWatch({ control, name: 'blouseIncluded' });
  const navigate = useNavigate();
  const queries = useQueryClient();
  const toast = useToast();
  const { isOwner } = useSession();
  const [adding, setAdding] = useState<'categories' | 'fabrics' | null>(null);
  const groups = { categories: useGroups('categories').data, fabrics: useGroups('fabrics').data };
  const addTo = (kind: 'categories' | 'fabrics') => (isOwner && groups[kind] ? () => setAdding(kind) : undefined);
  // The new entry is chosen for this product straight away.
  const added = (kind: 'categories' | 'fabrics', list: Group[]) => {
    const fresh = list.find((g) => !groups[kind]?.some((old) => old.id === g.id));
    queries.setQueryData(['groups', kind], list);
    if (fresh) form.setValue(kind === 'categories' ? 'categoryId' : 'fabricId', fresh.id, { shouldDirty: true, shouldValidate: true });
  };
  const uploading = (busy: boolean) => setUploads((n) => n + (busy ? 1 : -1));

  const submit = form.handleSubmit(async (values) => {
    try {
      const body = toInput(values);
      const next = await call(saved
        ? api.PUT('/admin/products/{id}', { params: { path: { id: saved.id } }, body })
        : api.POST('/admin/products', { body }));
      queries.setQueryData(['product', next.id], next);
      void queries.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'product' });
      toast.good(next.status === 'PUBLISHED' ? `${next.name} is saved and live in the store` : `${next.name} is saved`);
      form.reset(toForm(next));
      setStock({});
      setSaved(next);
      if (!saved) void navigate(`/products/${next.id}`, { replace: true, state: SAVED });
    } catch (e) {
      showServerErrors(form, e);
    }
  }, () => toast.bad('Some details need fixing. They are marked in red.'));

  const stockOf = (id: string) => stock[id] ?? saved?.variants.find((v) => v.id === id)?.stock ?? 0;
  const live = saved?.status === 'PUBLISHED';
  const saveButton = <Button type="submit" form="product" look="primary" busy={isSubmitting} disabled={uploads > 0}>{uploads > 0 ? 'Waiting for uploads' : 'Save product'}</Button>;
  return (
    <>
      <UnsavedPrompt when={isDirty && !isSubmitting} />
      <PageHeader
        title={saved ? saved.name : 'Add a product'} back={{ to: '/products', label: 'All products' }}
        note={saved && <span className="flex flex-wrap items-center gap-2"><Badge {...PRODUCT_STATUS[saved.status]} />{saved.isSample && <Badge label="Sample" tone="info" />}{isDirty && 'Changes not saved'}</span>}
      >
        {live && <OutLink href={`${USER_URL}/product/${saved.slug}`}>View in store</OutLink>}
        {saveButton}
      </PageHeader>
      <form id="product" noValidate onSubmit={(e) => void submit(e)} className="grid gap-x-10 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">
          <Section title="Details">
            <div className="space-y-4">
              <TextField control={control} name="name" label="Name" maxLength={140} placeholder="For example: Kanchipuram silk with temple border" />
              <TextField control={control} name="description" label="Description" placeholder="The colours, the weave, the border and when to wear it" rows={6} maxLength={6000} />
              <div className="grid gap-4 sm:grid-cols-2">
                <GroupSelect control={control} kind="categories" name="categoryId" label="Category" onAdd={addTo('categories')} />
                <GroupSelect control={control} kind="fabrics" name="fabricId" label="Fabric or weave" onAdd={addTo('fabrics')} />
              </div>
              <Occasions control={control} />
            </div>
          </Section>
          <Section title="Photos" note="The first photo is the cover. The second is the drape view that appears when someone points at the product.">
            <ImagesField control={control} onBusy={uploading} />
            <div className="mt-6"><VideoField control={control} onBusy={uploading} /></div>
          </Section>
          <Section title="Colours and sizes" note="One row for each colour and size you stock. Sarees usually need only a colour.">
            <VariantsField form={form as never} stockOf={stockOf} onStock={(id, n) => setStock((s) => ({ ...s, [id]: n }))} />
          </Section>
          <Section title="Cloth and care">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={control} name="workType" label="Work type" maxLength={120} placeholder="For example: zari border, butta" />
              <NumberField control={control} name="lengthCm" label="Length" placeholder="550" suffix="cm" hint="A saree is usually 550 cm." />
              <TextField control={control} name="washCare" label="Wash care" placeholder="For example: dry clean only" rows={2} maxLength={400} className="sm:col-span-2" />
            </div>
            <CheckField control={control} name="blouseIncluded" label="Comes with a blouse piece" />
            {blouse && (
              <div className="grid gap-4 sm:grid-cols-2">
                <NumberField control={control} name="blouseLengthCm" label="Blouse piece length" placeholder="80" suffix="cm" />
                <TextField control={control} name="blouseNote" label="Blouse note" maxLength={200} placeholder="For example: unstitched, contrast colour" />
              </div>
            )}
          </Section>
          <Section title="Search engines" note="Optional. The name and description are used when these are empty.">
            <div className="space-y-4">
              <TextField control={control} name="slug" label="Web address" placeholder="For example: red-kanchipuram-silk" maxLength={100} hint={saved ? 'Changing this breaks links people have already shared.' : 'Leave empty to make one from the name.'} />
              <TextField control={control} name="metaTitle" label="Page title" placeholder="The title shown in search results" maxLength={120} />
              <TextField control={control} name="metaDescription" label="Page description" placeholder="One or two lines shown in search results" rows={2} maxLength={300} />
            </div>
          </Section>
        </div>
        <div className="order-first xl:order-none">
          <div className="xl:sticky xl:top-6">
            <Section title="Price">
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-1">
                <MoneyField control={control} name="pricePaise" label="Selling price" placeholder="6,500" hint="Includes tax." />
                <MoneyField control={control} name="mrpPaise" label="MRP" placeholder="7,200" />
                <MoneyField control={control} name="costPaise" label="Your cost" placeholder="4,000" hint="Only seen here." />
              </div>
              <div className="mt-3"><Discount control={control} /></div>
            </Section>
            <Section title="In the store">
              <SelectField control={control} name="status" label="Status" options={optionsOf(PRODUCT_STATUS).filter((o) => o.value !== 'ARCHIVED' || saved?.status === 'ARCHIVED')} hint="Drafts are hidden from customers." />
              <fieldset className="mt-4">
                <legend className="font-semibold">Show on the home page in</legend>
                <CheckField control={control} name="newArrival" label="New arrivals" />
                <CheckField control={control} name="trending" label="Trending" />
                <CheckField control={control} name="featured" label="More from the collection" />
              </fieldset>
            </Section>
          </div>
        </div>
      </form>
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-bg px-4 py-3 md:mx-0 md:px-0">
        <div className="grow"><ErrorBanner message={errors.root?.server?.message} /></div>
        {saveButton}
      </div>
      {adding && <GroupDialog kind={adding} group={null} nextOrder={Math.min(999, Math.max(-1, ...(groups[adding] ?? []).map((g) => g.sortOrder)) + 1)} onClose={() => setAdding(null)} onSaved={(list) => added(adding, list)} />}
    </>
  );
}
