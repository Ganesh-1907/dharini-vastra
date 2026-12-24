import type { Prisma } from '../src/generated/prisma/client.js';

type Block = Omit<Prisma.ContentBlockCreateManyInput, 'sortOrder'>;
const photo = (name: string) => `/images/${name}-{w}.webp`;

export const categories = [
  { slug: 'sarees', name: 'Sarees', image: photo('category-sarees'), description: 'Silks for the wedding season and cottons for the working week.' },
  { slug: 'half-sarees', name: 'Half sarees', image: photo('category-half-sarees'), description: 'Skirt, blouse and dhavani sets, stitched or ready for your tailor.' },
];
export const fabrics = [
  { slug: 'kanchipuram', name: 'Kanchipuram', image: null, description: 'Silk from Tamil Nadu, known for wide contrast borders that are often woven separately and joined to the body.' },
  { slug: 'banarasi', name: 'Banarasi', image: photo('weave-banarasi'), description: 'Brocade from Varanasi, where extra threads are worked into the cloth to form flowers and vines.' },
  { slug: 'mysore-silk', name: 'Mysore silk', image: photo('weave-mysore'), description: 'Smooth crepe silk from Karnataka, usually plain in the body with a gold border.' },
  { slug: 'ilkal', name: 'Ilkal', image: null, description: 'From Bagalkot district in Karnataka. The pallu is joined to the body with a row of interlocking loops.' },
  { slug: 'cotton', name: 'Cotton', image: photo('weave-cotton'), description: 'Light, breathable and easy to wash. It softens with wear.' },
  { slug: 'georgette', name: 'Georgette', image: null, description: 'A fine crinkled fabric that falls close to the body and packs small.' },
  { slug: 'organza', name: 'Organza', image: null, description: 'Sheer and crisp, so the pleats hold their shape.' },
];
export const occasions = [
  { slug: 'wedding', name: 'Wedding', image: photo('occasion-wedding'), description: 'For the bride, her mother and everyone in the front row.' },
  { slug: 'festival', name: 'Festival', image: photo('occasion-festival'), description: 'Bright silks for puja mornings and long lunches.' },
  { slug: 'party', name: 'Party', image: photo('occasion-party'), description: 'Drapes that catch the evening light.' },
  { slug: 'daily-wear', name: 'Daily wear', image: photo('occasion-daily'), description: 'Easy cottons you can wear from morning to night.' },
];

export const blocks: Block[] = [
  { type: 'HERO', title: 'Silk that carries a story', subtitle: 'Sarees and half sarees for weddings, festivals and the days in between.', image: photo('hero-temple'), imageAlt: 'Woman in a red saree with a gold border standing beside a carved stone temple', focusX: 53 },
  { type: 'HERO', title: 'Dressed for the front row', subtitle: 'Rich colour, worked borders and a drape that stays with you all evening.', image: photo('hero-evening'), imageAlt: 'Woman in a red embroidered blouse and drape with gold jewellery', focusX: 50 },
  { type: 'HERO', title: 'The border comes first', subtitle: 'Look closely. The edge of the cloth is where the weaver signs the work.', image: photo('hero-veil'), imageAlt: 'Close profile of a woman under a deep pink veil edged with gold and mirror work', focusX: 42 },
  { type: 'BANNER', title: 'Half sarees, stitched or unstitched', subtitle: 'Choose a ready size, or take the set to your own tailor.', image: photo('banner-half-saree'), imageAlt: 'Blue dhavani draped over a white half saree skirt', focusX: 64, linkLabel: 'Shop half sarees', linkHref: '/shop?category=half-sarees' },
  { type: 'LOOKBOOK', title: 'Drape', subtitle: 'Pin the pleats at the shoulder first, then let the pallu fall. Five pleats suit heavy silk, seven suit cotton.', image: photo('look-drape'), imageAlt: 'Woman in a yellow and red saree with the pallu held open' },
  { type: 'LOOKBOOK', title: 'Craft', subtitle: 'On a handloom each row is beaten into place by hand. You can feel it at the edge of the border.', image: photo('look-craft'), imageAlt: 'Banarasi weaver at his loom with a green and gold saree in progress' },
  { type: 'LOOKBOOK', title: 'Colour', subtitle: 'Hold the cloth in daylight before you choose. Colour shifts as the folds move.', image: photo('look-colour'), imageAlt: 'Close view of a pink patterned saree beside an orange printed one' },
  { type: 'LOOKBOOK', title: 'Styling', subtitle: 'With a heavy border, keep the necklace short and let the bangles do the talking.', image: photo('look-styling'), imageAlt: 'Hands of a bride with bangles and henna over red cloth worked in gold' },
  { type: 'STORY', title: 'It starts with the warp', subtitle: 'Thousands of silk threads are stretched along the loom before the first row is woven. These run the full length of the saree.', image: photo('story-loom'), imageAlt: 'Blue silk saree in progress on a handloom in Kumbakonam, Tamil Nadu' },
  { type: 'STORY', title: 'Kanchipuram joins its borders', subtitle: 'In the korvai technique the border and body are woven with separate shuttles and locked together, which is how two strong colours can meet in a clean line.', image: photo('story-border'), imageAlt: 'Close view of a blue border on a silk saree loom in Kumbakonam, Tamil Nadu' },
  { type: 'STORY', title: 'Banaras draws with extra thread', subtitle: 'Varanasi brocades add a second set of threads, often zari, to lift flowers and vines out of the silk.', image: photo('story-weave'), imageAlt: 'Gold brocade medallion on a purple silk sari from Varanasi' },
  { type: 'STORY', title: 'Ilkal is held by loops', subtitle: 'In Karnataka, weavers of Ilkal sarees join the pallu to the body with a row of interlocking loops called topi teni.', image: null, imageAlt: '' },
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
  { type: 'PAGE', slug: 'photo-credits', title: 'Photo credits', subtitle: 'The photographers whose work appears here.', body: `These photographs are used under open licences. They illustrate the site and do not show products on sale.

- [Bride with attitude](https://commons.wikimedia.org/wiki/File:Bride_with_attitude.jpg) by Kamal Varma. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0). Cropped and resized.
- [MUA-Sunita-Kamble-Model-Arundati-1-DCE (48938450573)](https://commons.wikimedia.org/wiki/File:MUA-Sunita-Kamble-Model-Arundati-1-DCE_%2848938450573%29.jpg) by Rebeloma Official from Mumbai, India. [CC BY 2.0](https://creativecommons.org/licenses/by/2.0). Cropped and resized.
- [DSC 0134(1)](https://commons.wikimedia.org/wiki/File:DSC_0134%281%29.jpg) by Vasim Javed. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0). Cropped and resized.
- [Mulmul cotton Saree](https://commons.wikimedia.org/wiki/File:Mulmul_cotton_Saree.jpg) by Getshoppings333. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0). Cropped and resized.
- [Langaoni](https://commons.wikimedia.org/wiki/File:Langaoni.JPG) by Randhirreddy at English Wikipedia. [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0). Cropped and resized.
- [Hindu Bride from bihar](https://commons.wikimedia.org/wiki/File:Hindu_Bride_from_bihar.jpg) by Delhi bird. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0). Cropped and resized.
- [Pothys](https://commons.wikimedia.org/wiki/File:Pothys.jpg) by Nishanth Duraisamy. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0). Cropped and resized.
- [Alkama Ansari - A Banarasi Saree Weaver](https://commons.wikimedia.org/wiki/File:Alkama_Ansari_-_A_Banarasi_Saree_Weaver.jpg) by Alkamagroup. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0). Cropped and resized.
- [India - Colours -Saris (2981127122)](https://commons.wikimedia.org/wiki/File:India_-_Colours_-Saris_%282981127122%29.jpg) by McKay Savage from London, UK. [CC BY 2.0](https://creativecommons.org/licenses/by/2.0). Cropped and resized.
- [A silk saree loom in Kumbakonam, Tamil Nadu](https://commons.wikimedia.org/wiki/File:A_silk_saree_loom_in_Kumbakonam,_Tamil_Nadu.jpg) by Matthew T Rader. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0). Cropped and resized.
- [Sari, Varanasi, Uttar Pradesh, India, view 2, 20th century, silk, gold thread - Textile Museum of Canada - DSC00956](https://commons.wikimedia.org/wiki/File:Sari,_Varanasi,_Uttar_Pradesh,_India,_view_2,_20th_century,_silk,_gold_thread_-_Textile_Museum_of_Canada_-_DSC00956.JPG) by Daderot. [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en). Cropped and resized.
- [Banarasi sari pallu by ashish4](https://commons.wikimedia.org/wiki/File:Banarasi_sari_pallu_by_ashish4.JPG) by आशीष भटनागर. Public domain. Cropped and resized.
- [Mysore Silk Saree](https://commons.wikimedia.org/wiki/File:Mysore_Silk_Saree.jpg) by Kiranravikumar. [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0). Cropped and resized.` },
];
