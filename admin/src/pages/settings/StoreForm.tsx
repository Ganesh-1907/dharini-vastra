import { useFieldArray } from 'react-hook-form';
import { z } from 'zod';
import type { Settings } from '@/api/types';
import { maybeEmail, textUpTo } from '@/lib/form-schema';
import { Button } from '@/ui/button';
import { CheckField, TextField } from '@/ui/fields';
import { Section } from '@/ui/page';
import { SettingsFrame, useSettingsForm } from './settings-form';

const MAX_PROMISES = 6;
const link = textUpTo(300).regex(/^$|^https:\/\/\S+$/, 'Use the full address, starting with https://');
const StoreSchema = z.object({
  name: textUpTo(80).min(1, 'Enter the store name.'), tagline: textUpTo(120), email: maybeEmail, phone: textUpTo(40),
  whatsapp: textUpTo(20).refine((v) => !v || /^[1-9]\d{9,14}$/.test(v.replace(/[\s+-]/g, '')), 'Enter a mobile number with 10 digits, or with the country code.'),
  address: textUpTo(400), hours: textUpTo(200), instagram: link, facebook: link,
  promises: z.array(z.object({ title: textUpTo(80).min(1, 'Enter a title, or remove this promise.'), text: textUpTo(200) })).max(MAX_PROMISES),
  detailsConfirmed: z.boolean(),
});
type StoreValues = z.input<typeof StoreSchema>;

export function StoreForm({ value }: { value: Settings['store'] }) {
  const { control, frame } = useSettingsForm<'store', StoreValues>({ section: 'store', value, schema: StoreSchema, toForm: (s) => s, toSaved: (f) => f });
  const promises = useFieldArray({ control, name: 'promises' });
  return (
    <SettingsFrame {...frame}>
      <Section title="Store details" note="Shown in the store, on the contact page and on invoices. Empty details are left out.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name="name" label="Store name" maxLength={80} />
          <TextField control={control} name="tagline" label="Tagline" maxLength={120} />
          <TextField control={control} name="email" label="Email" type="email" />
          <TextField control={control} name="phone" label="Phone" type="tel" maxLength={40} />
          <TextField control={control} name="whatsapp" label="WhatsApp number" type="tel" maxLength={20} hint="Turns on the WhatsApp button." />
          <TextField control={control} name="hours" label="Opening hours" maxLength={200} placeholder="For example: Monday to Saturday, 10 am to 7 pm" />
          <TextField control={control} name="address" label="Address" rows={3} maxLength={400} className="sm:col-span-2" />
          <TextField control={control} name="instagram" label="Instagram" type="url" placeholder="https://www.instagram.com/yourname" />
          <TextField control={control} name="facebook" label="Facebook" type="url" placeholder="https://www.facebook.com/yourname" />
        </div>
      </Section>
      <Section title="Promises" note={`Short promises on the home page, up to ${MAX_PROMISES}. Only write what you always do.`}>
        <ol className="space-y-5">
          {promises.fields.map((f, i) => (
            <li key={f.id}>
              <fieldset className="border-l-2 border-line pl-4">
                <legend className="sr-only">Promise {i + 1}</legend>
                <div className="grid gap-3 sm:grid-cols-[2fr_3fr]">
                  <TextField control={control} name={`promises.${i}.title`} label="Title" maxLength={80} />
                  <TextField control={control} name={`promises.${i}.text`} label="Text" maxLength={200} />
                </div>
                <Button look="quiet" icon="trash" className="mt-1" aria-label={`Remove promise ${i + 1}`} onClick={() => promises.remove(i)}>Remove</Button>
              </fieldset>
            </li>
          ))}
        </ol>
        {promises.fields.length < MAX_PROMISES && <Button icon="plus" className="mt-3" onClick={() => promises.append({ title: '', text: '' })}>Add a promise</Button>}
      </Section>
      <Section title="Check">
        <CheckField control={control} name="detailsConfirmed" label="I have checked that these details are correct" hint="Clears the reminder on the dashboard." />
      </Section>
    </SettingsFrame>
  );
}
