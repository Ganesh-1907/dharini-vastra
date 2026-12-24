import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useController, useForm, useWatch, type Control } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { api, call } from '@/api/client';
import { useGroups } from '@/api/query';
import type { GroupKind, Product } from '@/api/types';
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
import { ImagesField } from './ImagesField';
import { BLANK, ProductSchema, toForm, toInput, type ProductForm } from './product-form';
import { VariantsField } from './VariantsField';
import { VideoField } from './VideoField';

type FormControl = Control<ProductForm, unknown, unknown>;

function GroupSelect({ control, kind, name, label }: { control: FormControl; kind: GroupKind; name: 'categoryId' | 'fabricId'; label: string }) {
  const groups = useGroups(kind);
  const options = (groups.data ?? []).map((g) => ({ value: g.id, label: g.active ? g.name : `${g.name} (hidden)` }));
  return <SelectField control={control} name={name} label={label} options={options} empty={groups.isPending ? 'Loading…' : 'Choose one'} hint={groups.isError ? 'The list could not be loaded. Refresh the page to try again.' : undefined} />;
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
              <TextField control={control} name="description" label="Description" rows={6} maxLength={6000} />
              <div className="grid gap-4 sm:grid-cols-2">
                <GroupSelect control={control} kind="categories" name="categoryId" label="Category" />
                <GroupSelect control={control} kind="fabrics" name="fabricId" label="Fabric or weave" />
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
              <NumberField control={control} name="lengthCm" label="Length" suffix="cm" hint="A saree is usually 550 cm." />
              <TextField control={control} name="washCare" label="Wash care" rows={2} maxLength={400} className="sm:col-span-2" />
            </div>
            <CheckField control={control} name="blouseIncluded" label="Comes with a blouse piece" />
            {blouse && (
              <div className="grid gap-4 sm:grid-cols-2">
                <NumberField control={control} name="blouseLengthCm" label="Blouse piece length" suffix="cm" />
                <TextField control={control} name="blouseNote" label="Blouse note" maxLength={200} placeholder="For example: unstitched, contrast colour" />
              </div>
            )}
          </Section>
          <Section title="Search engines" note="Optional. The name and description are used when these are empty.">
            <div className="space-y-4">
              <TextField control={control} name="slug" label="Web address" maxLength={100} hint={saved ? 'Changing this breaks links people have already shared.' : 'Leave empty to make one from the name.'} />
              <TextField control={control} name="metaTitle" label="Page title" maxLength={120} />
              <TextField control={control} name="metaDescription" label="Page description" rows={2} maxLength={300} />
            </div>
          </Section>
        </div>
        <div className="order-first xl:order-none">
          <div className="xl:sticky xl:top-6">
            <Section title="Price">
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-1">
                <MoneyField control={control} name="pricePaise" label="Selling price" hint="Includes tax." />
                <MoneyField control={control} name="mrpPaise" label="MRP" />
                <MoneyField control={control} name="costPaise" label="Your cost" hint="Only seen here." />
              </div>
              <div className="mt-3"><Discount control={control} /></div>
            </Section>
            <Section title="In the store">
              <SelectField control={control} name="status" label="Status" options={optionsOf(PRODUCT_STATUS).filter((o) => o.value !== 'ARCHIVED' || saved?.status === 'ARCHIVED')} hint="Drafts are hidden from customers." />
              <div className="mt-2">
                <CheckField control={control} name="featured" label="Featured" />
                <CheckField control={control} name="newArrival" label="New arrival" />
              </div>
            </Section>
          </div>
        </div>
      </form>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-bg px-4 py-3 md:mx-0 md:px-0">
        <div className="grow"><ErrorBanner message={errors.root?.server?.message} /></div>
        {saveButton}
      </div>
    </>
  );
}
