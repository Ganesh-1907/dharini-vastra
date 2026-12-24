import { readFile } from 'node:fs/promises';
import argon2 from 'argon2';
import { SHELVES, type ShelfKey } from '../src/data/products.js';
import { db } from '../src/db.js';
import { env, isProduction } from '../src/env.js';
import { ProductInput } from '../src/schemas/catalogue.js';
import { saveImage } from '../src/services/media.js';
import { saveProductIn } from '../src/services/products.js';
import { seedAdmin } from './seed-admin.js';
import { seedContent } from './seed-content.js';

/** Development test accounts. They are never created in production. */
export const TEST_CUSTOMER = { name: 'Test Customer', email: 'customer@example.com', phone: '+919000000001', password: 'Customer123' };
export const TEST_STAFF = { name: 'Test Staff', email: 'staff@example.com', password: 'Staff12345' };

/** `photo` names two pictures in assets/samples: <photo>.jpg and the closer <photo>-2.jpg. */
type Colour = [name: string, family: string, hex: string, photo: string, stock: number];
/** `shelf` is the home page section the sample appears in. */
interface Sample { name: string; category: string; fabric: string; occasions: string[]; price: number; mrp: number; work: string; shelf: ShelfKey; colours: Colour[] }
const samples: Sample[] = [
  { name: 'Red zari lattice', category: 'bridal-sarees', fabric: 'banarasi', occasions: ['wedding'], price: 16500, mrp: 18500, work: 'All-over zari lattice', shelf: 'trending', colours: [['Bridal red', 'Red', '#8C1220', 'zari-red', 5]] },
  { name: 'Rose zari lattice', category: 'silk-sarees', fabric: 'banarasi', occasions: ['festival', 'wedding'], price: 13900, mrp: 15500, work: 'All-over zari lattice', shelf: 'trending', colours: [['Rose pink', 'Pink', '#C9615C', 'zari-rose', 6]] },
  { name: 'Purple zari lattice', category: 'silk-sarees', fabric: 'banarasi', occasions: ['party', 'festival'], price: 14200, mrp: 15800, work: 'All-over zari lattice', shelf: 'trending', colours: [['Deep purple', 'Purple', '#4B1547', 'zari-purple', 4]] },
  { name: 'Gold zari lattice', category: 'silk-sarees', fabric: 'banarasi', occasions: ['festival', 'daily-wear'], price: 12800, mrp: 14200, work: 'All-over zari lattice', shelf: 'trending', colours: [['Antique gold', 'Gold', '#A9752F', 'zari-gold', 7]] },
  { name: 'Temple border silk', category: 'bridal-sarees', fabric: 'kanchipuram', occasions: ['wedding', 'festival'], price: 12500, mrp: 14500, work: 'Woven zari border', shelf: 'new-arrivals', colours: [['Wine red', 'Maroon', '#7A0F2B', 'silk-wine', 6], ['Sindoor red', 'Red', '#8E1420', 'silk-red', 4]] },
  { name: 'Ivory pattu', category: 'bridal-sarees', fabric: 'kanchipuram', occasions: ['wedding'], price: 18900, mrp: 18900, work: 'Contrast border', shelf: 'collection', colours: [['Ivory', 'White', '#EAD9B8', 'silk-ivory', 2]] },
  { name: 'Brocade saree', category: 'silk-sarees', fabric: 'banarasi', occasions: ['wedding', 'party'], price: 15800, mrp: 19500, work: 'Brocade body', shelf: 'new-arrivals', colours: [['Royal purple', 'Purple', '#6E1466', 'silk-purple', 5], ['Garnet', 'Maroon', '#7C0E1E', 'brocade-garnet', 7]] },
  { name: 'Crepe silk', category: 'silk-sarees', fabric: 'mysore-silk', occasions: ['festival', 'party'], price: 9800, mrp: 9800, work: 'Self pattern', shelf: 'new-arrivals', colours: [['Emerald', 'Green', '#0E4A38', 'emerald', 8]] },
  { name: 'Loop-joined pallu', category: 'handloom-sarees', fabric: 'ilkal', occasions: ['daily-wear', 'festival'], price: 3200, mrp: 3800, work: 'Contrast pallu', shelf: 'new-arrivals', colours: [['Mulberry', 'Maroon', '#6B1530', 'mulberry', 9]] },
  { name: 'Weekday cotton', category: 'cotton-sarees', fabric: 'cotton', occasions: ['daily-wear'], price: 1450, mrp: 1800, work: 'Thread work', shelf: 'new-arrivals', colours: [['Cream', 'White', '#EFE3D2', 'cotton-cream', 15]] },
  { name: 'Evening georgette', category: 'fancy-sarees', fabric: 'georgette', occasions: ['party'], price: 4600, mrp: 5400, work: 'Embroidered edge', shelf: 'collection', colours: [['Mauve', 'Purple', '#80466F', 'mauve', 6], ['Midnight', 'Black', '#1B191C', 'midnight', 0]] },
  { name: 'Organza floral', category: 'fancy-sarees', fabric: 'organza', occasions: ['party', 'festival'], price: 5900, mrp: 6900, work: 'Floral motifs', shelf: 'new-arrivals', colours: [['Burgundy', 'Maroon', '#5A1028', 'organza-burgundy', 5]] },
  { name: 'Silk half saree', category: 'half-sarees', fabric: 'kanchipuram', occasions: ['wedding', 'festival'], price: 8900, mrp: 10500, work: 'Contrast dhavani', shelf: 'new-arrivals', colours: [['Ruby', 'Red', '#7D1530', 'half-ruby', 3]] },
  { name: 'Brocade half saree', category: 'half-sarees', fabric: 'banarasi', occasions: ['wedding', 'party'], price: 11200, mrp: 12800, work: 'Embroidered skirt', shelf: 'collection', colours: [['Leaf green', 'Green', '#0F6B45', 'half-green', 2]] },
  { name: 'Plum half saree', category: 'half-sarees', fabric: 'organza', occasions: ['festival', 'party'], price: 2800, mrp: 3300, work: 'Thread work', shelf: 'new-arrivals', colours: [['Plum', 'Purple', '#8A4E78', 'half-plum', 4]] },
  { name: 'Georgette half saree', category: 'half-sarees', fabric: 'georgette', occasions: ['party'], price: 6400, mrp: 7500, work: 'Sequin work', shelf: 'collection', colours: [['Rose pink', 'Pink', '#D693A0', 'half-pink', 3]] },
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
      for (const [colour, , , photo] of s.colours) {
        for (const [file, view] of [[photo, 'worn'], [`${photo}-2`, 'closer view']] as const) {
          images.push({ url: await saveImage(await readFile(new URL(`../assets/samples/${file}.jpg`, import.meta.url)), 'samples'), alt: `${s.name} in ${colour.toLowerCase()}, ${view}`, colour });
        }
      }
      const half = s.category === 'half-sarees';
      const input = ProductInput.parse({
        name: s.name, description: 'This is a sample listing that shows how a product page looks. It is not for sale, and the photo is a stand-in. Delete all samples from the admin panel when your own sarees are ready.',
        categoryId: await id('category', s.category), fabricId: await id('fabric', s.fabric), occasionIds: await Promise.all(s.occasions.map((o) => id('occasion', o))),
        pricePaise: s.price * 100, mrpPaise: s.mrp * 100, costPaise: Math.round(s.price * 60), workType: s.work, washCare: s.fabric === 'cotton' ? 'Hand wash separately in cold water' : 'Dry clean only',
        lengthCm: half ? 250 : 550, blouseIncluded: true, blouseLengthCm: 80, blouseNote: half ? 'Blouse fabric included with unstitched sets' : 'Unstitched, attached to the saree', status: 'PUBLISHED', [SHELVES[s.shelf].mark]: true, images,
        variants: s.colours.flatMap(([colour, colourFamily, colourHex, , stock]) => half
          ? [{ colour, colourFamily, colourHex, size: 'Free size', stitching: 'UNSTITCHED', stock }, ...['S', 'M', 'L'].map((size, i) => ({ colour, colourFamily, colourHex, size, stitching: 'STITCHED', stock: Math.max(0, stock - i) }))]
          : [{ colour, colourFamily, colourHex, stock }]),
      });
      await db.$transaction(async (tx) => {
        const saved = await saveProductIn(tx, input, owner.id, undefined, 'INITIAL', true);
        await tx.product.update({ where: { id: saved }, data: { [SHELVES[s.shelf].place]: n + 1 } });
      });
    }
  }));
  console.log(`${samples.length} sample products added`);
}
await db.$disconnect();
