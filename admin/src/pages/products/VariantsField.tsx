import { useState } from 'react';
import { useFieldArray, useFormState, useWatch, type UseFormReturn } from 'react-hook-form';
import { number } from '@/lib/format';
import { optionsOf, NumberField, SelectField, TextField, Field } from '@/ui/fields';
import { STITCHING, variantName } from '@/lib/labels';
import { Button } from '@/ui/button';
import { useConfirm } from '@/ui/confirm';
import { FAMILIES, FAMILY_HEX, guessFamily } from './colours';
import { newVariant, type ProductForm } from './product-form';
import { SizesDialog } from './SizesDialog';
import { StockDialog, type StockItem } from './StockDialog';

const FAMILY_OPTIONS = FAMILIES.map((f) => ({ value: f, label: f }));
const STITCHING_OPTIONS = optionsOf(STITCHING);

export function VariantsField({ form, stockOf, onStock }: { form: UseFormReturn<ProductForm, unknown, unknown>; stockOf: (id: string) => number; onStock: (id: string, stock: number) => void }) {
  const { control, getValues, setValue } = form;
  const { fields, append, remove } = useFieldArray({ control, name: 'variants', keyName: 'key' });
  const rows = useWatch({ control, name: 'variants' });
  const { errors } = useFormState({ control, name: 'variants' });
  const [adding, setAdding] = useState(false);
  const [adjusting, setAdjusting] = useState<StockItem | null>(null);
  const confirm = useConfirm();
  const problem = errors.variants?.root?.message ?? errors.variants?.message;

  /** Photos point at a colour by name, so a renamed colour takes its photos along. */
  const renamed = (i: number, now: string, before: string) => {
    const all = getValues('variants');
    if (before.trim() && !all.some((v, j) => j !== i && v.colour.trim() === before.trim())) {
      getValues('images').forEach((img, j) => { if (img.colour?.trim() === before.trim()) setValue(`images.${j}.colour`, now, { shouldDirty: true }); });
    }
    const row = all[i];
    const family = guessFamily(now);
    if (row && !row.id && family && family !== row.colourFamily) {
      if (row.colourHex === FAMILY_HEX[row.colourFamily]) setValue(`variants.${i}.colourHex`, FAMILY_HEX[family], { shouldDirty: true });
      setValue(`variants.${i}.colourFamily`, family, { shouldDirty: true });
    }
  };
  const drop = async (i: number) => {
    const row = getValues('variants')[i];
    if (row?.id && !(await confirm({ title: 'Remove this row?', body: <p>{variantName(row)} and its {number(stockOf(row.id))} pieces will be removed when you save the product.</p>, action: 'Remove row', danger: true }))) return;
    if (row && !getValues('variants').some((v, j) => j !== i && v.colour.trim() === row.colour.trim())) {
      getValues('images').forEach((img, j) => { if (img.colour?.trim() === row.colour.trim()) setValue(`images.${j}.colour`, null, { shouldDirty: true }); });
    }
    remove(i);
  };
  return (
    <div>
      <ul className="divide-y divide-line border-y border-line">
        {fields.map((f, i) => {
          const row = rows[i];
          const savedId = row?.id;
          const title = row ? variantName(row) : `Row ${i + 1}`;
          return (
            <li key={f.key} className="py-4">
              <fieldset className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-[1.4fr_1fr_1.3fr_1fr_1.1fr]">
                <legend className="mb-2 flex items-center gap-2 font-semibold">
                  <span aria-hidden="true" className="size-4 rounded-full border border-edge" style={{ background: row?.colourHex }} />{title}
                </legend>
                <TextField control={control} name={`variants.${i}.colour`} label="Colour name" placeholder="e.g. Bridal red" maxLength={40} onEdit={(now, before) => renamed(i, now, before)} />
                <SelectField control={control} name={`variants.${i}.colourFamily`} label="Colour family" options={FAMILY_OPTIONS} />
                <div className="flex items-end gap-2">
                  <TextField control={control} name={`variants.${i}.colourHex`} label="Colour code" placeholder="e.g. #8B1A2B" maxLength={7} className="grow" />
                  <input
                    type="color" aria-label={`Pick the colour for ${title}`} value={/^#[0-9a-fA-F]{6}$/.test(row?.colourHex ?? '') ? row?.colourHex : FAMILY_HEX.Red}
                    onChange={(e) => setValue(`variants.${i}.colourHex`, e.target.value.toUpperCase(), { shouldDirty: true, shouldValidate: true })}
                    className="h-11 w-11 shrink-0 self-start rounded-md border border-edge bg-surface p-1 mt-6 md:h-9"
                  />
                </div>
                <TextField control={control} name={`variants.${i}.size`} label="Size" placeholder="e.g. Free size" maxLength={30} list="size-ideas" />
                <SelectField control={control} name={`variants.${i}.stitching`} label="Stitching" options={STITCHING_OPTIONS} />
                <TextField control={control} name={`variants.${i}.sku`} label="SKU" placeholder="e.g. DV-RED-01" maxLength={60} hint={savedId ? undefined : 'Leave empty to create one.'} />
                {savedId ? (
                  <div>
                    <p className="mb-1 font-semibold">In stock</p>
                    <p className="flex flex-wrap items-center gap-x-3">
                      <span className="min-w-6 text-base tabular-nums">{number(stockOf(savedId))}</span>
                      <Button onClick={() => setAdjusting({ id: savedId, name: title, stock: stockOf(savedId) })}>Adjust stock</Button>
                    </p>
                  </div>
                ) : <NumberField control={control} name={`variants.${i}.stock`} label="Opening quantity" placeholder="10" />}
                <div className="col-span-2 flex items-end md:col-span-1">
                  <Button look="quiet" icon="trash" disabled={fields.length === 1} onClick={() => void drop(i)}>Remove row</Button>
                </div>
              </fieldset>
            </li>
          );
        })}
      </ul>
      <datalist id="size-ideas">{['Free size', 'XS', 'S', 'M', 'L', 'XL', 'XXL'].map((s) => <option key={s} value={s} />)}</datalist>
      {problem && <Field label="Colours and sizes" hideLabel error={problem}>{() => null}</Field>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon="plus" onClick={() => append(newVariant())}>Add a colour</Button>
        <Button onClick={() => setAdding(true)}>Add stitched sizes</Button>
      </div>
      {adding && (
        <SizesDialog
          rows={rows} onClose={() => setAdding(false)}
          onAdd={(added, replace) => {
            if (replace !== null) remove(replace);
            append(added, { shouldFocus: false });
            setAdding(false);
          }}
        />
      )}
      {adjusting && <StockDialog item={adjusting} onClose={() => setAdjusting(null)} onSaved={(stock) => onStock(adjusting.id, stock)} />}
    </div>
  );
}
