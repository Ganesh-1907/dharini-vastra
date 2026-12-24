import { useFieldArray } from 'react-hook-form';
import { z } from 'zod';
import type { Settings } from '@/api/types';
import { MAX_PAISE, textUpTo, wholeNumber } from '@/lib/form-schema';
import { Button } from '@/ui/button';
import { CheckField, MoneyField, NumberField, SelectField, TextField } from '@/ui/fields';
import { Notice, Section } from '@/ui/page';
import { SettingsFrame, useSettingsForm } from './settings-form';
import { STATES } from './states';

const MAX_BANDS = 5;
const rate = wholeNumber(0, 5000, 'Enter a rate from 0 to 50.');
const TaxSchema = z.object({
  legalName: textUpTo(160),
  gstin: z.string().trim().toUpperCase().regex(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, 'Enter a valid 15-character GSTIN.'),
  sellerState: z.string().refine((s) => STATES.includes(s), 'Choose a state.'),
  hsn: textUpTo(8).regex(/^$|^\d{4,8}$/, 'Enter 4 to 8 digits.'),
  bands: z.array(z.object({ uptoPaise: wholeNumber(1, MAX_PAISE, 'Enter a price.'), rateBps: rate })).max(MAX_BANDS),
  restBps: rate,
  confirmed: z.boolean(),
}).superRefine((t, ctx) => {
  t.bands.forEach((b, i) => {
    const before = t.bands[i - 1]?.uptoPaise;
    if (before && b.uptoPaise && b.uptoPaise <= before) ctx.addIssue({ code: 'custom', path: ['bands', i, 'uptoPaise'], message: 'Enter a higher price than the row above.' });
  });
});
type TaxValues = z.input<typeof TaxSchema>;

/** The server keeps one list where the last rate has no upper price. Here that rate has its own input, so it cannot go missing. */
const toForm = ({ slabs, ...t }: Settings['tax']): TaxValues => ({
  ...t, bands: slabs.filter((s) => s.uptoPaise !== null).sort((a, b) => (a.uptoPaise ?? 0) - (b.uptoPaise ?? 0)), restBps: slabs.find((s) => s.uptoPaise === null)?.rateBps ?? null,
});
const toSaved = ({ bands, restBps, ...t }: TaxValues): Settings['tax'] => ({
  ...t, slabs: [...bands.map((b) => ({ uptoPaise: b.uptoPaise ?? 1, rateBps: b.rateBps ?? 0 })), { uptoPaise: null, rateBps: restBps ?? 0 }],
});
const rename = (path: string, form: TaxValues) => path.replace(/^slabs\.(\d+)\.(\w+)$/, (_, i: string, key: string) => (Number(i) < form.bands.length ? `bands.${i}.${key}` : 'restBps')).replace(/^slabs$/, 'restBps');

export function TaxForm({ value }: { value: Settings['tax'] }) {
  const { control, frame } = useSettingsForm<'tax', TaxValues>({ section: 'tax', value, schema: TaxSchema, toForm, toSaved, rename });
  const bands = useFieldArray({ control, name: 'bands' });
  return (
    <SettingsFrame {...frame}>
      <Notice>Confirm the rates, HSN code and GSTIN with your accountant before you take real orders. This panel cannot tell whether they are right for your store.</Notice>
      <Section title="Business details" note="Printed on every new invoice." className="mt-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name="legalName" label="Legal name" placeholder="The name on your GST certificate" maxLength={160} hint="As on the GST certificate. The store name is used when this is empty." />
          <TextField control={control} name="gstin" label="GSTIN" placeholder="15 letters and numbers" maxLength={15} hint="Leave empty if you are not registered." />
          <SelectField control={control} name="sellerState" label="State you sell from" empty="Choose a state" options={STATES.map((s) => ({ value: s, label: s }))} hint="Decides between CGST with SGST, and IGST." />
          <TextField control={control} name="hsn" label="HSN code" placeholder="4 to 8 digits" maxLength={8} />
        </div>
      </Section>
      <Section title="GST rates" note="Prices in the store already include GST. The rate depends on what the customer pays for one piece after discounts. New rates apply to new orders only.">
        <ol className="space-y-4">
          {bands.fields.map((f, i) => (
            <li key={f.id}>
              <fieldset className="flex flex-wrap items-start gap-3">
                <legend className="sr-only">Rate {i + 1}</legend>
                <MoneyField control={control} name={`bands.${i}.uptoPaise`} label="Pieces priced up to" placeholder="2,500" className="flex-1 basis-40" />
                <NumberField control={control} name={`bands.${i}.rateBps`} label="GST rate" placeholder="5" scale={100} suffix="%" className="flex-1 basis-28" />
                <Button look="quiet" icon="trash" className="md:mt-6" aria-label={`Remove rate ${i + 1}`} onClick={() => bands.remove(i)}>Remove</Button>
              </fieldset>
            </li>
          ))}
        </ol>
        <NumberField control={control} name="restBps" label={bands.fields.length ? 'GST rate for all higher prices' : 'GST rate for every price'} placeholder="5" scale={100} suffix="%" className="mt-4 max-w-64" />
        {bands.fields.length < MAX_BANDS && <Button icon="plus" className="mt-4" onClick={() => bands.append({ uptoPaise: null, rateBps: null })}>Add a rate for lower prices</Button>}
      </Section>
      <Section title="Check">
        <CheckField control={control} name="confirmed" label="My accountant has confirmed these tax details" hint="A note for you and your team. Untick this if you change a rate and still need to ask." />
      </Section>
    </SettingsFrame>
  );
}
