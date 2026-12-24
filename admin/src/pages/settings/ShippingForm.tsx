import { useFieldArray } from 'react-hook-form';
import { z } from 'zod';
import type { Settings } from '@/api/types';
import { MAX_PAISE, maybeNumber, textUpTo, wholeNumber } from '@/lib/form-schema';
import { Button } from '@/ui/button';
import { CheckField, MoneyField, NumberField, TextField } from '@/ui/fields';
import { Section } from '@/ui/page';
import { SettingsFrame, useSettingsForm } from './settings-form';

const MAX_ZONES = 40;
const list = (text: string) => [...new Set(text.split(/[\s,]+/).filter(Boolean))];
const charge = wholeNumber(0, 100_000_00, 'Enter an amount from ₹0 to ₹1,00,000.');
const day = wholeNumber(1, 60, 'Enter a number from 1 to 60.');
const pins = z.string().refine((t) => list(t).every((p) => /^\d{1,6}$/.test(p)), 'Use 1 to 6 digits for each, with commas between them.');
const ORDER = 'This cannot be less than the fastest.';

const ShippingSchema = z.object({
  defaultChargePaise: charge, freeAbovePaise: maybeNumber(0, MAX_PAISE, 'Enter an amount, or leave this empty.'), minDays: day, maxDays: day,
  codEnabled: z.boolean(), codFeePaise: charge, codMaxPaise: wholeNumber(0, MAX_PAISE, 'Enter an amount.'),
  zones: z.array(z.object({
    name: textUpTo(80).min(1, 'Enter a name.'), prefixes: pins.refine((t) => list(t).length > 0, 'Enter at least one PIN start.'), chargePaise: charge, codAvailable: z.boolean(), minDays: day, maxDays: day,
  })).max(MAX_ZONES),
  blockedPrefixes: pins.refine((t) => list(t).length <= 500, 'Use up to 500.'),
}).superRefine((s, ctx) => {
  if ((s.minDays ?? 0) > (s.maxDays ?? 0)) ctx.addIssue({ code: 'custom', path: ['maxDays'], message: ORDER });
  const seen = new Map<string, string>();
  s.zones.forEach((z, i) => {
    if ((z.minDays ?? 0) > (z.maxDays ?? 0)) ctx.addIssue({ code: 'custom', path: ['zones', i, 'maxDays'], message: ORDER });
    for (const p of list(z.prefixes)) {
      const other = seen.get(p);
      if (other) ctx.addIssue({ code: 'custom', path: ['zones', i, 'prefixes'], message: `${p} is already in ${other}.` });
      else seen.set(p, z.name);
    }
  });
});
type ShippingValues = z.input<typeof ShippingSchema>;

const toForm = (s: Settings['shipping']): ShippingValues => ({ ...s, zones: s.zones.map((z) => ({ ...z, prefixes: z.prefixes.join(', ') })), blockedPrefixes: s.blockedPrefixes.join(', ') });
const toSaved = (f: ShippingValues): Settings['shipping'] => ({
  ...f, defaultChargePaise: f.defaultChargePaise ?? 0, minDays: f.minDays ?? 1, maxDays: f.maxDays ?? 1, codFeePaise: f.codFeePaise ?? 0, codMaxPaise: f.codMaxPaise ?? 0,
  zones: f.zones.map((z) => ({ ...z, prefixes: list(z.prefixes), chargePaise: z.chargePaise ?? 0, minDays: z.minDays ?? 1, maxDays: z.maxDays ?? 1 })),
  blockedPrefixes: list(f.blockedPrefixes),
});
/** Each list of PIN starts is one input here. */
const rename = (path: string) => path.replace(/(prefixes|blockedPrefixes)\.\d+$/, '$1');

export function ShippingForm({ value }: { value: Settings['shipping'] }) {
  const { control, frame } = useSettingsForm<'shipping', ShippingValues>({ section: 'shipping', value, schema: ShippingSchema, toForm, toSaved, rename });
  const zones = useFieldArray({ control, name: 'zones' });
  return (
    <SettingsFrame {...frame}>
      <Section title="Delivery everywhere" note="Used for every PIN code that is not in a zone below.">
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyField control={control} name="defaultChargePaise" label="Delivery charge" placeholder="99" />
          <MoneyField control={control} name="freeAbovePaise" label="Free delivery from" placeholder="2,999" hint="Order value after discounts, in every zone. Leave empty to always charge. Enter 0 to never charge." />
          <NumberField control={control} name="minDays" label="Fastest delivery" placeholder="3" suffix="days" />
          <NumberField control={control} name="maxDays" label="Slowest delivery" placeholder="7" suffix="days" />
        </div>
      </Section>
      <Section title="Cash on delivery">
        <CheckField control={control} name="codEnabled" label="Offer cash on delivery" hint="You can still switch it off for single zones." />
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <MoneyField control={control} name="codFeePaise" label="Extra fee" placeholder="50" />
          <MoneyField control={control} name="codMaxPaise" label="Largest order" placeholder="20,000" hint="Bigger orders must be paid online." />
        </div>
      </Section>
      <Section title="Zones" note="Places with their own charge and delivery time. A zone is a list of PIN code starts: 560 covers every PIN from 560000 to 560999. If two zones match, the longer start wins.">
        <ol className="space-y-6">
          {zones.fields.map((f, i) => (
            <li key={f.id}>
              <fieldset className="border-l-2 border-line pl-4">
                <legend className="sr-only">Zone {i + 1}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField control={control} name={`zones.${i}.name`} label="Zone name" placeholder="For example: Bengaluru" maxLength={80} />
                  <TextField control={control} name={`zones.${i}.prefixes`} label="PIN codes that start with" placeholder="For example: 560, 561" />
                  <MoneyField control={control} name={`zones.${i}.chargePaise`} label="Delivery charge" placeholder="99" />
                  <div className="grid grid-cols-2 gap-4">
                    <NumberField control={control} name={`zones.${i}.minDays`} label="Fastest" placeholder="2" suffix="days" />
                    <NumberField control={control} name={`zones.${i}.maxDays`} label="Slowest" placeholder="4" suffix="days" />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-4">
                  <CheckField control={control} name={`zones.${i}.codAvailable`} label="Cash on delivery here" />
                  <Button look="quiet" icon="trash" aria-label={`Remove zone ${i + 1}`} onClick={() => zones.remove(i)}>Remove zone</Button>
                </div>
              </fieldset>
            </li>
          ))}
        </ol>
        {zones.fields.length === 0 && <p className="text-muted">No zones, so every place has the same charge.</p>}
        {zones.fields.length < MAX_ZONES && <Button icon="plus" className="mt-4" onClick={() => zones.append({ name: '', prefixes: '', chargePaise: null, codAvailable: true, minDays: null, maxDays: null })}>Add a zone</Button>}
      </Section>
      <Section title="Places you do not deliver to">
        <TextField control={control} name="blockedPrefixes" label="PIN codes that start with" rows={2} placeholder="For example: 744, 682555" hint="Customers there see that delivery is not available. Leave empty to deliver everywhere in India." />
      </Section>
    </SettingsFrame>
  );
}
