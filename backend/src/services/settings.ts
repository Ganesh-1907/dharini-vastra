import { db, type Tx } from '../db.js';
import { z } from '../lib/route.js';

const paise = z.number().int().min(0).max(100_000_00);
export const SETTINGS = {
  store: z.object({
    name: z.string().min(1), tagline: z.string(), email: z.string(), phone: z.string(), whatsapp: z.string(),
    address: z.string(), hours: z.string(), instagram: z.string(), facebook: z.string(), youtube: z.string(), twitter: z.string(),
    promises: z.array(z.object({ title: z.string().min(1), text: z.string() })).max(6),
    detailsConfirmed: z.boolean(),
  }),
  shipping: z.object({
    defaultChargePaise: paise, freeAbovePaise: z.number().int().min(0).nullable(),
    minDays: z.number().int().min(1).max(60), maxDays: z.number().int().min(1).max(60),
    codEnabled: z.boolean(), codFeePaise: paise, codMaxPaise: z.number().int().min(0),
    zones: z.array(z.object({
      name: z.string().min(1), prefixes: z.array(z.string().regex(/^\d{1,6}$/, 'PIN prefixes are 1 to 6 digits')).min(1),
      chargePaise: paise, codAvailable: z.boolean(), minDays: z.number().int().min(1).max(60), maxDays: z.number().int().min(1).max(60),
    })).max(40),
    blockedPrefixes: z.array(z.string().regex(/^\d{1,6}$/, 'PIN prefixes are 1 to 6 digits')).max(500),
  }),
  tax: z.object({
    legalName: z.string(), gstin: z.string().regex(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, 'Enter a valid 15-character GSTIN'),
    sellerState: z.string(), hsn: z.string(),
    slabs: z.array(z.object({ uptoPaise: z.number().int().min(1).nullable(), rateBps: z.number().int().min(0).max(5000) })).min(1).max(6)
      .refine((s) => s.filter((x) => x.uptoPaise === null).length === 1, 'Exactly one tax rate must apply to all higher prices'),
    confirmed: z.boolean(),
  }),
  returns: z.object({ windowDays: z.number().int().min(0).max(90), exchangeEnabled: z.boolean() }),
  inventory: z.object({ lowStockThreshold: z.number().int().min(0).max(100), alertEmail: z.string() }),
  home: z.object({ bestSellerMinOrders: z.number().int().min(1).max(1000) }),
} as const;
export type SettingKey = keyof typeof SETTINGS;
type Value<K extends SettingKey> = z.output<(typeof SETTINGS)[K]>;

export const DEFAULTS: { [K in SettingKey]: Value<K> } = {
  store: {
    name: 'Dharini Vastra', tagline: 'Wear the Elegance', email: '', phone: '', whatsapp: '', address: '', hours: '',
    instagram: '', facebook: '', youtube: '', twitter: '',
    promises: [
      { title: 'Details in plain words', text: 'Fabric, length and blouse piece are listed for every saree.' },
      { title: 'Help before you buy', text: 'Ask us about drape, colour, or fall and pico. Our details are on the contact page.' },
    ],
    detailsConfirmed: false,
  },
  shipping: {
    defaultChargePaise: 99_00, freeAbovePaise: 2999_00, minDays: 4, maxDays: 8, codEnabled: true, codFeePaise: 0, codMaxPaise: 25_000_00,
    zones: [{ name: 'Karnataka, Andhra Pradesh and Telangana', prefixes: ['50', '51', '52', '53', '56', '57', '58', '59'], chargePaise: 69_00, codAvailable: true, minDays: 2, maxDays: 5 }],
    blockedPrefixes: [],
  },
  tax: { legalName: '', gstin: '', sellerState: 'Karnataka', hsn: '5007', slabs: [{ uptoPaise: null, rateBps: 500 }], confirmed: false },
  returns: { windowDays: 7, exchangeEnabled: true },
  inventory: { lowStockThreshold: 3, alertEmail: '' },
  home: { bestSellerMinOrders: 10 },
};

/** Pass the transaction when inside one, so a checkout never needs a second connection. */
export async function getSetting<K extends SettingKey>(key: K, client: Tx = db): Promise<Value<K>> {
  const row = await client.setting.findUnique({ where: { key } });
  const merged = { ...DEFAULTS[key], ...(row?.value as object | undefined) };
  return SETTINGS[key].parse(merged) as Value<K>;
}
export async function saveSetting<K extends SettingKey>(key: K, value: Value<K>) {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function deliveryFor(pincode: string, client: Tx = db) {
  const s = await getSetting('shipping', client);
  const zone = s.zones
    .flatMap((z) => z.prefixes.filter((p) => pincode.startsWith(p)).map((p) => ({ z, len: p.length })))
    .sort((a, b) => b.len - a.len)[0]?.z;
  const known = /^[1-8]\d{5}$/.test(pincode);
  return {
    serviceable: known && !s.blockedPrefixes.some((p) => pincode.startsWith(p)),
    chargePaise: zone?.chargePaise ?? s.defaultChargePaise,
    freeAbovePaise: s.freeAbovePaise,
    codAvailable: s.codEnabled && (zone?.codAvailable ?? true),
    codFeePaise: s.codFeePaise,
    codMaxPaise: s.codMaxPaise,
    minDays: zone?.minDays ?? s.minDays,
    maxDays: zone?.maxDays ?? s.maxDays,
  };
}
