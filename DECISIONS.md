# Decisions

One line each. Change any of these if the owner prefers something else.

## Setup
- Logo: `logo.png` was not in the project folder. The matching file saved just before the prompt (`Downloads/IMG_3026.PNG`) was copied in as `logo.png`.
- Logo cut-out: the emblem is slightly wider than tall, so it is cut along its real edge instead of a perfect circle. The artwork is unchanged. Rerun with `python3 tools/make-logo.py`.
- Node 22.22.3 (`.nvmrc`), because React Router 8 and Vitest 5 need Node 22.
- Prisma and its client are pinned to 7.10.1, since the newest `prisma` (8) has no matching client release.
- TypeScript 5.9, because the OpenAPI type generator supports only version 5.
- Capacitor 8, because the Capacitor 9 command line needs Node 24.
- Ports: Postgres 5440, API 4100, store 5180, admin 5181, chosen to avoid other projects on this computer.
- Accessibility lint plugin left out: it does not support ESLint 10 yet.

## Data and money
- Money is integer paise. All prices include tax, and tax is worked out from inside the price.
- Tax starts at 5% with HSN 5007 as an unconfirmed example. The owner must confirm rates and GSTIN with her accountant.
- The tax rate is chosen from the price after discount. Delivery and COD fees carry the highest rate in the order.
- Each product has one price for all its colours and sizes.
- Order numbers are given when an order is really placed (paid, or COD), so abandoned payments leave no gaps.
- Invoice numbers (INV-2026-000001) are given when the store confirms the order. The invoice can be downloaded from then on.
- Orders waiting for payment are kept apart from order status and are hidden from order lists.
- The free delivery limit is checked after the coupon is taken off.
- Up to 10 pieces of one item per order.

## Orders
- Stock is held for 15 minutes for online payment. COD orders take stock at once.
- If a payment arrives after the hold ends, the order is kept when stock remains, otherwise it is refunded automatically.
- Cancelling a paid order refunds it automatically. The status becomes Refunded once the money is returned.
- A parcel that comes back undelivered is cancelled by the store from Shipped or Out for delivery, which restocks it.
- COD is marked collected by hand, only after delivery.
- COD refunds are made by UPI outside the system and need a transfer reference.
- Returns refund the price paid for the item after coupon, not the delivery charge. The admin can change the amount.
- An exchange is for another colour or size of the same product, sent as a new order with nothing to pay.
- One open return or exchange request per order at a time.
- Guest tracking accepts the mobile number on the account or on the delivery address, and never shows the address.

## Accounts and security
- Guest carts live in the browser. At login the larger quantity wins, so logging in twice never doubles the cart.
- Browsers keep the refresh token in an httpOnly cookie. The mobile app keeps it in the device keychain.
- Deleting an account removes personal details from the profile. Orders and invoices, including their delivery address, stay for tax records.
- An account cannot be deleted while an order is in progress.
- The server refuses to start in production with the mock payment gateway or with email or SMS set to console.
- Test codes are shown on screen only in development with console providers.
- Coupons, content, settings, team and audit log are for the Owner only. Staff handle products, stock, orders, payments, returns, reviews and customers.

## Content
- Stock photos come from Wikimedia Commons with commercial licences. See `user/public/images/CREDITS.md`.
- A photo named after a well-known actress was rejected, as a photo licence does not cover using a celebrity to sell.
- A weaving photo that shows a child at the loom was rejected.
- Fabrics without a fitting photo use a drawn pattern. A Kumbakonam loom photo is not shown as Kanchipuram fabric.
- Sample products use drawn placeholders marked "Sample picture", and are kept out of the sitemap and search results.
- Best sellers appear only after 10 real orders (adjustable).
- The contact page uses WhatsApp, phone and email from Settings instead of a form.
- No sales, reviews or ratings are seeded.
- Share tags are written into the page by the backend when `WEB_DIST_DIR` is set, because many apps do not run scripts.

## Testing and later choices
- Sample products can be ordered, at the owner's request, so the whole store can be tried. The product page and cart say that samples are not delivered.
- Browser tests live in `e2e/`, a folder beside the three apps, with their own ports and database.
- The courier and tracking number can be corrected after dispatch, because typing mistakes are common.
- `effect` and `mysql2` are pinned through package overrides to clear security warnings in Prisma's tools.
- The Android and iPhone projects are kept with the code, because their icons and links are set up by hand.
- The backend compresses replies and preloads the first home page picture, to meet the phone speed target.
- Payments shows "Mark cash collected" only after delivery, the same rule the server applies.

## Redesign from the owner's references
- The look combines the owner's two reference designs. Colours follow both, the hero and arch follow the first, the circles, banner, product cards and lookbook follow the second.
- All pictures are cut from those references at the owner's request, with other brands' names removed. Rights are unconfirmed, see `user/public/images/CREDITS.md`.
- The references show invented reviews, star ratings and a 50% offer. None were copied. Reviews and stars appear only when real customers leave them.
- The store opens in light and has no animations.
- The photo credits page was removed with the photos it credited.
- The first hero slide and the four occasion cards now use pictures the owner made with Gemini. Festival and party are cropped closer so the saree can be seen at card size.

## Home sections and categories
- New arrivals, Trending and More from the collection are marks on the product with a saved order. Each section shows the first 8 and disappears when empty.
- "Trending" is what the store team picks. It is not worked out from sales or views, so the store makes no claim about popularity.
- Shop by category shows only categories. Fabrics moved to the shop filter, and fabrics or occasions with no products are left out of it. Every active category is listed.
- The colour filter was removed at the owner's request. Colours are still chosen on the product page.
- Only the owner can add categories and fabrics. Staff can arrange the home sections.
- The sample categories are now bridal, silk, cotton, handloom, fancy and half sarees.
- The admin panel uses the store's colours and fonts, and opens in light.
- The dashboard's setup list was removed at the owner's request. Sample products are still marked on the Products page, and pages that need review in Store content.
- Revenue counts placed orders after refunds, without cancelled ones. Weeks start on Monday.
- A customer becomes an admin by setting `role` on their row in the User table: ADMIN gives staff access, SUPER_ADMIN gives owner access. They keep one password for the store and the panel. Team members added in the panel still work.
- An admin role counts only while the customer's email is confirmed and the account is not blocked. Taking the role back works at once.
- Admins reset a forgotten password with a code sent by email, like customers.
- All emails share one template in the store's colours. The logo travels inside each email, so mail apps show it without loading pictures from the web.
- The address in ADMIN_EMAIL gets an email for every new order.
- Pictures are kept in Cloudflare R2, in a `dharini-vastra` folder, because the bucket also holds other files. The API serves them, so the bucket can stay private.
- Photos can be up to 10 MB, from MAX_FILE_SIZE.
- Payment messages from Razorpay are refused until RAZORPAY_WEBHOOK_SECRET is set, so nobody can fake one.
- A store can go live without an SMS service (`SMS_PROVIDER=off`). Sign-up and codes then work by email only.
- An admin reset request answers before the email is sent, so the timing does not show which emails have access.
- Product cards have an Add to cart button. When there is a colour or size to pick, it asks first.
