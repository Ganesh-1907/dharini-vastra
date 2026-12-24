import argon2 from 'argon2';
import { db } from '../src/db.js';
import { env, isProduction } from '../src/env.js';
import { ProductInput } from '../src/schemas/catalogue.js';
import { saveImage } from '../src/services/media.js';
import { saveProductIn } from '../src/services/products.js';
import { drawPlaceholder, type Motif } from './placeholder.js';
import { seedAdmin } from './seed-admin.js';
import { seedContent } from './seed-content.js';

/** Development test accounts. They are never created in production. */
export const TEST_CUSTOMER = { name: 'Test Customer', email: 'customer@example.com', phone: '+919000000001', password: 'Customer123' };
export const TEST_STAFF = { name: 'Test Staff', email: 'staff@example.com', password: 'Staff12345' };

type Colour = [name: string, family: string, hex: string, border: string, stock: number];
interface Sample { name: string; category: string; fabric: string; occasions: string[]; price: number; mrp: number; motif: Motif; work: string; colours: Colour[]; featured?: boolean; fresh?: boolean }
const samples: Sample[] = [
  { name: 'Sample temple border silk', category: 'sarees', fabric: 'kanchipuram', occasions: ['wedding', 'festival'], price: 12500, mrp: 14500, motif: 'butta', work: 'Woven zari border', featured: true, fresh: true, colours: [['Arakku maroon', 'Maroon', '#7A1220', '#1F4D3A', 6], ['Leaf green', 'Green', '#23613F', '#7A1220', 4]] },
  { name: 'Sample checked pattu', category: 'sarees', fabric: 'kanchipuram', occasions: ['wedding'], price: 18900, mrp: 18900, motif: 'checks', work: 'Checks with contrast pallu', featured: true, colours: [['Mustard', 'Yellow', '#C98A16', '#6B1020', 2]] },
  { name: 'Sample brocade saree', category: 'sarees', fabric: 'banarasi', occasions: ['wedding', 'party'], price: 15800, mrp: 19500, motif: 'brocade', work: 'Brocade body', featured: true, fresh: true, colours: [['Royal purple', 'Purple', '#4A2160', '#2B0E3A', 5], ['Rani pink', 'Pink', '#B01657', '#5C0B2E', 7]] },
  { name: 'Sample crepe silk', category: 'sarees', fabric: 'mysore-silk', occasions: ['festival', 'party'], price: 9800, mrp: 9800, motif: 'plain', work: 'Plain body, gold border', fresh: true, colours: [['Peacock blue', 'Blue', '#0D5C75', '#083B4C', 8], ['Sindoor red', 'Red', '#A81E22', '#6B0F14', 1]] },
  { name: 'Sample loop-joined pallu', category: 'sarees', fabric: 'ilkal', occasions: ['daily-wear', 'festival'], price: 3200, mrp: 3800, motif: 'checks', work: 'Striped pallu', fresh: true, colours: [['Indigo', 'Blue', '#28356B', '#8C1C22', 9]] },
  { name: 'Sample weekday cotton', category: 'sarees', fabric: 'cotton', occasions: ['daily-wear'], price: 1450, mrp: 1800, motif: 'stripes', work: 'Woven stripes', fresh: true, colours: [['Sea green', 'Green', '#3C7F73', '#245048', 15], ['Brick', 'Orange', '#B0522D', '#6E2F17', 12], ['Slate', 'Grey', '#5A6470', '#363D46', 10]] },
  { name: 'Sample evening georgette', category: 'sarees', fabric: 'georgette', occasions: ['party'], price: 4600, mrp: 5400, motif: 'butta', work: 'Sequin buttas', colours: [['Wine', 'Maroon', '#5D1530', '#38091B', 6], ['Midnight', 'Black', '#22202B', '#0F0E14', 0]] },
  { name: 'Sample organza floral', category: 'sarees', fabric: 'organza', occasions: ['party', 'festival'], price: 5900, mrp: 6900, motif: 'butta', work: 'Floral motifs', fresh: true, colours: [['Rose', 'Pink', '#C66B7C', '#8F3D50', 5]] },
  { name: 'Sample silk half saree', category: 'half-sarees', fabric: 'kanchipuram', occasions: ['wedding', 'festival'], price: 8900, mrp: 10500, motif: 'butta', work: 'Contrast dhavani', featured: true, fresh: true, colours: [['Parrot green', 'Green', '#3F8033', '#8C1040', 3], ['Rani pink', 'Pink', '#A91B5A', '#1D5A46', 3]] },
  { name: 'Sample brocade half saree', category: 'half-sarees', fabric: 'banarasi', occasions: ['wedding', 'party'], price: 11200, mrp: 12800, motif: 'brocade', work: 'Brocade skirt', featured: true, colours: [['Turmeric', 'Yellow', '#CF8F12', '#7D1236', 2]] },
  { name: 'Sample cotton pavadai davani', category: 'half-sarees', fabric: 'cotton', occasions: ['festival', 'daily-wear'], price: 2800, mrp: 3300, motif: 'checks', work: 'Zari checks', fresh: true, colours: [['Teal', 'Blue', '#126A70', '#7A1538', 4]] },
  { name: 'Sample georgette half saree', category: 'half-sarees', fabric: 'georgette', occasions: ['party'], price: 6400, mrp: 7500, motif: 'stripes', work: 'Border work', colours: [['Lavender', 'Purple', '#7C66A3', '#46336A', 3]] },
];

if (isProduction) throw new Error('This seed adds test accounts and sample products, so it is blocked in production. Use "npm run seed:admin" and "npm run seed:content".');
await seedAdmin();
await seedContent();
const owner = await db.admin.findFirstOrThrow({ where: { email: env.ADMIN_EMAIL.toLowerCase() } });
await db.admin.upsert({ where: { email: TEST_STAFF.email }, update: {}, create: { name: TEST_STAFF.name, email: TEST_STAFF.email, role: 'STAFF', passwordHash: await argon2.hash(TEST_STAFF.password) } });
await db.user.upsert({
  where: { email: TEST_CUSTOMER.email }, update: {},
  create: {
    name: TEST_CUSTOMER.name, email: TEST_CUSTOMER.email, phone: TEST_CUSTOMER.phone, emailVerified: true, phoneVerified: true, passwordHash: await argon2.hash(TEST_CUSTOMER.password),
    addresses: { create: { name: TEST_CUSTOMER.name, phone: TEST_CUSTOMER.phone, line1: '12 Test Street', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', isDefault: true } },
  },
});
await db.coupon.upsert({ where: { code: 'WELCOME10' }, update: {}, create: { code: 'WELCOME10', description: 'Sample: 10% off, up to ₹1,000', type: 'PERCENT', value: 10, maxDiscountPaise: 1000_00, minOrderPaise: 2000_00, perUserLimit: 1 } });

if (!(await db.product.count({ where: { isSample: true } }))) {
  const id = async (table: 'category' | 'fabric' | 'occasion', slug: string) => (await (db[table] as typeof db.category).findUniqueOrThrow({ where: { slug } })).id;
  await Promise.all(Array.from({ length: 3 }, async (_, lane) => {
    for (let n = lane; n < samples.length; n += 3) {
      const s = samples[n]!;
      const images = [];
      for (const [colour, , body, border] of s.colours) {
        for (const view of ['folded', 'drape'] as const) {
          images.push({ url: await saveImage(await drawPlaceholder({ body, border, motif: s.motif, view }), 'samples'), alt: `Placeholder drawing of ${s.name.toLowerCase()} in ${colour.toLowerCase()}, ${view === 'folded' ? 'folded' : 'pallu view'}`, colour });
        }
      }
      const half = s.category === 'half-sarees';
      const input = ProductInput.parse({
        name: s.name, description: 'This is a sample listing that shows how a product page looks. It is not for sale. Delete all samples from the admin panel when your own sarees are ready.',
        categoryId: await id('category', s.category), fabricId: await id('fabric', s.fabric), occasionIds: await Promise.all(s.occasions.map((o) => id('occasion', o))),
        pricePaise: s.price * 100, mrpPaise: s.mrp * 100, costPaise: Math.round(s.price * 60), workType: s.work, washCare: s.fabric === 'cotton' ? 'Hand wash separately in cold water' : 'Dry clean only',
        lengthCm: half ? 250 : 550, blouseIncluded: true, blouseLengthCm: 80, blouseNote: half ? 'Blouse fabric included with unstitched sets' : 'Unstitched, attached to the saree', status: 'PUBLISHED', featured: s.featured ?? false, newArrival: s.fresh ?? false, images,
        variants: s.colours.flatMap(([colour, colourFamily, colourHex, , stock]) => half
          ? [{ colour, colourFamily, colourHex, size: 'Free size', stitching: 'UNSTITCHED', stock }, ...['S', 'M', 'L'].map((size, i) => ({ colour, colourFamily, colourHex, size, stitching: 'STITCHED', stock: Math.max(0, stock - i) }))]
          : [{ colour, colourFamily, colourHex, stock }]),
      });
      await db.$transaction((tx) => saveProductIn(tx, input, owner.id, undefined, 'INITIAL', true));
    }
  }));
  console.log(`${samples.length} sample products added`);
}
await db.$disconnect();
