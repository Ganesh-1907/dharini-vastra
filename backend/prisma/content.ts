import type { Prisma } from '../src/generated/prisma/client.js';

type Block = Omit<Prisma.ContentBlockCreateManyInput, 'sortOrder'>;
const photo = (name: string) => `/images/${name}-{w}.webp`;

export const categories = [
  { slug: 'bridal-sarees', name: 'Bridal sarees', image: photo('cat-bridal'), description: 'Rich colours and wide borders for the wedding day.' },
  { slug: 'silk-sarees', name: 'Silk sarees', image: photo('cat-silk'), description: 'Silks for festivals, functions and family photographs.' },
  { slug: 'cotton-sarees', name: 'Cotton sarees', image: photo('cat-cotton'), description: 'Light sarees for work, travel and warm days.' },
  { slug: 'handloom-sarees', name: 'Handloom sarees', image: photo('cat-handloom'), description: 'Regional weaves such as Ilkal, with their own borders and pallus.' },
  { slug: 'fancy-sarees', name: 'Fancy sarees', image: photo('cat-fancy'), description: 'Georgette, organza and embroidered sarees for evenings out.' },
  { slug: 'half-sarees', name: 'Half sarees', image: photo('cat-half'), description: 'Skirt, blouse and dhavani sets, stitched or ready for your tailor.' },
];
export const fabrics = [
  { slug: 'kanchipuram', name: 'Kanchipuram', image: photo('fabric-kanchipuram'), description: 'Silk from Tamil Nadu, known for wide contrast borders that are often woven separately and joined to the body.' },
  { slug: 'banarasi', name: 'Banarasi', image: photo('fabric-banarasi'), description: 'Brocade from Varanasi, where extra threads are worked into the cloth to form flowers and vines.' },
  { slug: 'mysore-silk', name: 'Mysore silk', image: photo('fabric-mysore-silk'), description: 'Smooth crepe silk from Karnataka, usually plain in the body with a gold border.' },
  { slug: 'ilkal', name: 'Ilkal', image: photo('fabric-ilkal'), description: 'From Bagalkot district in Karnataka. The pallu is joined to the body with a row of interlocking loops.' },
  { slug: 'cotton', name: 'Cotton', image: photo('fabric-cotton'), description: 'Light, breathable and easy to wash. It softens with wear.' },
  { slug: 'georgette', name: 'Georgette', image: photo('fabric-georgette'), description: 'A fine crinkled fabric that falls close to the body and packs small.' },
  { slug: 'organza', name: 'Organza', image: photo('fabric-organza'), description: 'Sheer and crisp, so the pleats hold their shape.' },
];
export const occasions = [
  { slug: 'wedding', name: 'Wedding', image: photo('drape-wedding'), description: 'For the bride, her mother and everyone in the front row.' },
  { slug: 'festival', name: 'Festival', image: photo('drape-festival'), description: 'Bright silks for puja mornings and long lunches.' },
  { slug: 'party', name: 'Party', image: photo('drape-party'), description: 'Drapes that catch the evening light.' },
  { slug: 'daily-wear', name: 'Daily wear', image: photo('drape-daily'), description: 'Easy cottons you can wear from morning to night.' },
];

export const blocks: Block[] = [
  { type: 'HERO', title: 'Wear the timeless elegance', subtitle: 'Sarees and half sarees for weddings, festivals and the days in between.', image: photo('hero-temple'), imageAlt: 'Woman in a wine red silk saree with gold motifs, seated in a lamp-lit temple hall', focusX: 85, linkLabel: 'Explore the collection', linkHref: '/shop' },
  { type: 'HERO', title: 'Dressed for the front row', subtitle: 'Rich colour and worked borders that stay with you all evening.', image: photo('hero-palace'), imageAlt: 'Woman in an emerald green silk saree with a wide gold border, seated in a lamp-lit palace hall', focusX: 79, linkLabel: 'Shop party wear', linkHref: '/shop?occasion=party' },
  { type: 'BANNER', title: 'Gifts for someone who loves silk', subtitle: 'Sarees and half sarees for weddings and festivals.', image: photo('banner-gift'), imageAlt: 'Gift box tied with a burgundy ribbon among roses', focusX: 88, linkLabel: 'Shop wedding sarees', linkHref: '/shop?occasion=wedding' },
  { type: 'LOOKBOOK', title: 'Evening', subtitle: 'Dark cloth and silver thread need very little jewellery.', image: photo('look-black'), imageAlt: 'Woman in black with silver embroidery', focusX: 50 },
  { type: 'LOOKBOOK', title: 'Drape', subtitle: 'Check the back too. It is what the room sees.', image: photo('look-back'), imageAlt: 'Back view of a woman in wine red with a ribbon in her hair', focusX: 50 },
  { type: 'LOOKBOOK', title: 'Colour', subtitle: 'Look at ivory in daylight before you choose.', image: photo('look-ivory'), imageAlt: 'Woman in ivory holding a small bunch of flowers', focusX: 50 },
  { type: 'STORY', title: 'It starts with the warp', subtitle: 'Thousands of silk threads are stretched along the loom before the first row is woven. These run the full length of the saree.', image: photo('fabric-mysore-silk'), imageAlt: '' },
  { type: 'STORY', title: 'Kanchipuram joins its borders', subtitle: 'In the korvai technique the border and body are woven with separate shuttles and locked together, which is how two strong colours can meet in a clean line.', image: photo('fabric-kanchipuram'), imageAlt: '' },
  { type: 'STORY', title: 'Banaras draws with extra thread', subtitle: 'Varanasi brocades add a second set of threads, often zari, to lift flowers and vines out of the silk.', image: photo('fabric-banarasi'), imageAlt: '' },
  { type: 'STORY', title: 'Ilkal is held by loops', subtitle: 'In Karnataka, weavers of Ilkal sarees join the pallu to the body with a row of interlocking loops called topi teni.', image: photo('fabric-ilkal'), imageAlt: '' },
];

const draft = (slug: string, title: string, subtitle: string, body: string): Block => ({ type: 'PAGE', slug, title, subtitle, body: body.trim(), isDraft: true });
export const pages: Block[] = [
  draft('about', 'About us', 'Sarees and half sarees, chosen with care.', `
Dharini Vastra sells two things: sarees and half sarees. Keeping the range small lets us look at each piece properly before it goes on the site.

## What we look for

- A border that sits flat and straight
- Colour that looks the same in daylight as it does in the photo
- Clear facts about the fabric, length and blouse piece

## For the owner to add

Your own story belongs here: how the store began, where your sarees come from, and who picks them.`),
  draft('contact', 'Contact us', 'Ask about a drape, a colour or an order.', `
We are happy to help you choose. Send a message on WhatsApp with a link to the saree you like, and tell us the occasion.

If you are asking about an order, please include the order number. It looks like DV-2026-000001.`),
  draft('faq', 'Questions and answers', 'Quick answers before you order.', `
## Does the saree come with a blouse piece?
Each product page says whether a blouse piece is included and how long it is.

## Can I get my half saree stitched?
Sets that offer stitching show a Stitched option with sizes. Unstitched sets go straight to your tailor.

## How do I track my order?
Open My orders if you have an account, or use Track order with your order number and mobile number.

## Can I cancel?
Yes, until the order is dispatched. Open the order and choose Cancel order.

## Can I pay in cash?
Cash on delivery is offered for many PIN codes. Enter your PIN code on the product page to check.`),
  draft('saree-care', 'Saree care', 'Small habits that keep silk and cotton looking new.', `
## Silk

- Dry clean for the first wash, and whenever the zari is heavy
- Iron on low heat from the reverse, with a cotton cloth in between
- Wrap in soft cotton or muslin, never plastic
- Refold along new lines every few months so the zari does not crack at the creases

## Cotton

- Wash separately in cold water the first few times, as dark colours can bleed
- Dry in shade
- Starch lightly if you like crisp pleats

## Georgette and organza

- Hand wash gently in cold water, or dry clean when there is embroidery
- Do not wring. Roll in a towel to remove water
- Hang for a day before wearing instead of using a hot iron

## Perfume and stains

Put on perfume before you drape. For a stain, blot with a dry cloth and take it to a cleaner. Rubbing pushes it deeper.

Always follow the wash care written on the product page first.`),
  draft('shipping', 'Shipping', 'Where we deliver and how long it takes.', `
We deliver within India. Enter your PIN code on any product page to see the delivery time, the charge and whether cash on delivery is available.

## Before dispatch
Every order is checked and packed by hand. You will get a message when it leaves with the courier name and tracking number.

## Delivery charge
The charge depends on your PIN code. Larger orders may qualify for free delivery, and the cart shows how much more is needed.

## For the owner to confirm
Dispatch time, courier partners and what happens when a parcel cannot be delivered.`),
  draft('returns', 'Returns and exchanges', 'If something is not right, we will help.', `
You can ask for a return or exchange from the order page after delivery, within the number of days shown there.

## What we need
- The saree unused, unwashed and with its tags
- The blouse piece uncut
- The fall and pico not yet stitched

## How it works
1. Open the order and choose Return or exchange
2. We reply to approve the request and arrange the pickup
3. After checking the item we refund you or send the replacement

Online payments are refunded to the same account. Cash on delivery orders are refunded by UPI. Delivery charges are not refunded unless the item was wrong or damaged.

## For the owner to confirm
Whether stitched half sarees can be returned, and who pays for the pickup.`),
  draft('privacy', 'Privacy policy', 'What we keep and why.', `
This is a draft. Please have it checked before the store opens.

## What we collect
Your name, email or mobile number, delivery addresses and order history. Payment details go directly to the payment company. We never see or store your card number.

## How we use it
To deliver orders, send order updates, answer questions and keep the invoices the law asks for. We send offers only if you join the newsletter.

## Who receives it
The courier gets your name, address and phone number. The payment company gets the amount and your contact details.

## Your choices
You can change your details or delete your account from the Account page. When you delete it, we remove your personal details and keep only the order records needed for tax.

## For the owner to add
Legal business name, address and the grievance officer's contact.`),
  draft('terms', 'Terms of use', 'The rules for shopping with us.', `
This is a draft. Please have it checked before the store opens.

## Prices
All prices are in Indian rupees and include tax. The amount shown at checkout is the amount you pay.

## Orders
An order is accepted when we confirm it. If an item turns out to be unavailable we cancel it and refund you in full.

## Colours
We photograph sarees as faithfully as we can. Screens differ, and handwoven cloth has small variations.

## For the owner to add
Legal business name, registered address, governing law and the place for disputes.`),
];
