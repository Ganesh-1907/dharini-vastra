import { z } from 'zod';
import type { Settings } from '@/api/types';
import { maybeEmail, wholeNumber } from '@/lib/form-schema';
import { CheckField, NumberField, TextField } from '@/ui/fields';
import { Section } from '@/ui/page';
import { SettingsFrame, useSettingsForm } from './settings-form';

const ReturnsSchema = z.object({ windowDays: wholeNumber(0, 90, 'Enter a number from 0 to 90.'), exchangeEnabled: z.boolean() });
type ReturnsValues = z.input<typeof ReturnsSchema>;
export function ReturnsForm({ value }: { value: Settings['returns'] }) {
  const { control, frame } = useSettingsForm<'returns', ReturnsValues>({ section: 'returns', value, schema: ReturnsSchema, toForm: (s) => s, toSaved: (f) => ({ ...f, windowDays: f.windowDays ?? 0 }) });
  return (
    <SettingsFrame {...frame}>
      <Section title="Returns and exchanges" note="If you change this, check that the returns page under Store content says the same.">
        <div className="max-w-xs"><NumberField control={control} name="windowDays" label="Time to ask for a return" placeholder="7" suffix="days" hint="Counted from delivery. Enter 0 to accept no returns." /></div>
        <CheckField control={control} name="exchangeEnabled" label="Offer exchanges too" />
      </Section>
    </SettingsFrame>
  );
}

const InventorySchema = z.object({ lowStockThreshold: wholeNumber(0, 100, 'Enter a number from 0 to 100.'), alertEmail: maybeEmail });
type InventoryValues = z.input<typeof InventorySchema>;
export function InventoryForm({ value }: { value: Settings['inventory'] }) {
  const { control, frame } = useSettingsForm<'inventory', InventoryValues>({ section: 'inventory', value, schema: InventorySchema, toForm: (s) => s, toSaved: (f) => ({ ...f, lowStockThreshold: f.lowStockThreshold ?? 0 }) });
  return (
    <SettingsFrame {...frame}>
      <Section title="Low stock">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField control={control} name="lowStockThreshold" label="Call it low at" placeholder="3" suffix="left" hint="For items without their own limit." />
          <TextField control={control} name="alertEmail" type="email" label="Send low stock emails to" placeholder="name@example.com" hint="Leave empty for no emails." />
        </div>
      </Section>
    </SettingsFrame>
  );
}

const HomeSchema = z.object({ bestSellerMinOrders: wholeNumber(1, 1000, 'Enter a number from 1 to 1,000.') });
type HomeValues = z.input<typeof HomeSchema>;
export function HomeForm({ value }: { value: Settings['home'] }) {
  const { control, frame } = useSettingsForm<'home', HomeValues>({ section: 'home', value, schema: HomeSchema, toForm: (s) => s, toSaved: (f) => ({ bestSellerMinOrders: f.bestSellerMinOrders ?? 1 }) });
  return (
    <SettingsFrame {...frame}>
      <Section title="Best sellers" note="This part of the home page uses real orders, so it stays hidden until there are enough.">
        <div className="max-w-xs"><NumberField control={control} name="bestSellerMinOrders" label="Show it after" placeholder="5" suffix="orders" /></div>
      </Section>
    </SettingsFrame>
  );
}
