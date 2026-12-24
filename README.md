# Dharini Vastra

Online store for sarees and half sarees.

| Folder | What it is | Local address |
|---|---|---|
| `backend/` | API, database, business rules | http://localhost:4100 |
| `user/` | Customer website, also the Android and iPhone app | http://localhost:5180 |
| `admin/` | Admin panel | http://localhost:5181 |

See [PROGRESS.md](PROGRESS.md) for what is finished and [DECISIONS.md](DECISIONS.md) for choices made.

## Local setup

Run every command from the project root. You need Node 22.22 or newer (`nvm use` reads `.nvmrc`) and Docker.

1. Start the database from the project root:

```bash
docker compose up -d --wait
```

2. Prepare the API. Open `backend/.env` after copying it and set `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

```bash
(cd backend && cp .env.example .env && npm install)
```

```bash
(cd backend && npm run db:migrate && npm run seed)
```

3. Install the two websites:

```bash
(cd user && cp .env.example .env && npm install)
```

```bash
(cd admin && cp .env.example .env && npm install)
```

4. Run `npm run dev` in each of `backend`, `user` and `admin`, in three terminals.

No keys are needed. Codes and messages are printed in the backend terminal, and payments use a clearly marked test mode.

### Test accounts (development only)

| Who | Login | Password |
|---|---|---|
| Owner | `ADMIN_EMAIL` in `backend/.env` | `ADMIN_PASSWORD` in `backend/.env` |
| Staff | staff@example.com | Staff12345 |
| Customer | customer@example.com | Customer123 |

Sample coupon: `WELCOME10`.

## Tests

The database must be running. Backend tests use their own database:

```bash
(cd backend && npm test)
```

Browser tests start their own servers and database, so your data is not touched:

```bash
(cd e2e && npm install && npx playwright install chromium && npx playwright test --project=shop)
```

## Deployment

This example uses one Ubuntu server with Nginx and three addresses. Replace `example.com`.

| Address | Serves |
|---|---|
| `www.example.com` | Customer site, through the backend so shared links show the product photo |
| `api.example.com` | API and uploaded photos |
| `admin.example.com` | Admin panel files |

Keep all three under one domain, or logins will not be remembered.

1. Create a PostgreSQL 16 database and set up daily backups.
2. Create `backend/.env` from the example with:
   - `NODE_ENV=production`, `TRUST_PROXY=1`, `DATABASE_URL`
   - `API_URL`, `USER_URL`, `ADMIN_URL` with `https://`
   - two different secrets, each from `openssl rand -hex 32`
   - `WEB_DIST_DIR=../user/dist`
   - real payment, email and SMS keys. The server will not start without them. `SMS_PROVIDER=off` is allowed: people then sign up by email only.
3. Set `VITE_API_URL=https://api.example.com` in `user/.env` and `admin/.env`. It is fixed at build time.
4. Install and build:

```bash
for app in backend user admin; do (cd $app && npm ci && npm run build); done
```

5. Create the tables, the first owner and the page drafts. Do not run `npm run seed`, which is for development.

```bash
(cd backend && npm run db:migrate && npm run seed:admin && npm run seed:content)
```

6. Keep `npm start` running in `backend/` with systemd or PM2. Set `HOST=127.0.0.1` so it is reached only through Nginx.
7. Configure Nginx:

```nginx
server {
  server_name www.example.com api.example.com;
  client_max_body_size 150m;
  location / {
    proxy_pass http://127.0.0.1:4100;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
server {
  server_name admin.example.com;
  root /var/www/dharini-vastra/admin/dist;
  add_header X-Frame-Options DENY;
  add_header X-Content-Type-Options nosniff;
  location / { try_files $uri /index.html; }
}
```

8. Turn on HTTPS:

```bash
sudo certbot --nginx -d www.example.com -d api.example.com -d admin.example.com
```

9. In Razorpay, add the webhook `https://api.example.com/api/v1/payments/webhook` with the events listed in `backend/.env.example`.
10. Place one small real order, then refund it.

If photos are stored on the server (`STORAGE_PROVIDER=local`), back up `backend/storage/` too. To move them to Cloudflare R2 later, fill in the R2 keys, run `npm run storage:to-r2` in `backend/`, then set `STORAGE_PROVIDER=r2`.

To update later: back up the database, get the new code, repeat step 4, run `npm run db:migrate`, then restart the backend.

## Provider keys

Everything is set in `backend/.env`. Each key is explained in `backend/.env.example`.

| Service | Setting | Where to get it |
|---|---|---|
| Payments | `PAYMENT_PROVIDER=razorpay` | Razorpay dashboard, API keys and Webhooks |
| Email | `EMAIL_PROVIDER=smtp` | Your email provider's SMTP details. Gmail needs an App password |
| SMS | `SMS_PROVIDER=msg91`, or `off` for email only | MSG91, with DLT-approved templates |
| Photos | `STORAGE_PROVIDER=r2` (optional) | Cloudflare dashboard, R2, Manage API tokens |
| Push | `PUSH_PROVIDER=fcm` (optional) | Firebase service account |

## Who can open the admin panel

- **Team members** added on the Team page. They have their own password.
- **Customers with a role.** The person signs up in the store and confirms their email. Then set their role in the database. They log in to the admin panel with the same email and password.

| `role` in the `User` table | What they can do |
|---|---|
| `CUSTOMER` | Shop only (everyone starts here) |
| `ADMIN` | Products, orders, customers and reviews |
| `SUPER_ADMIN` | Everything, with settings and team |

```bash
docker exec -it dharini-vastra-db-1 psql -U dharini -d dharini -c "UPDATE \"User\" SET role = 'SUPER_ADMIN' WHERE email = 'person@example.com'"
```

Set it back to `CUSTOMER` to end their access at once. Anyone with access can use **Forgot your password?** on the admin log in page.

## Mobile app

The app is the `user/` website inside Capacitor. App id: `com.dharinivastra.app`.

The Android and iPhone projects are already in `user/android` and `user/ios`, with icons, splash screens and app links set up. Android builds need Android Studio. iPhone builds need a Mac with Xcode.

1. Set `VITE_API_URL` and `VITE_SITE_URL` in `user/.env` to your live `https://` addresses.
2. Build, then copy the website into both projects. Repeat this after every change:

```bash
(cd user && npm run build && npx cap sync)
```

3. Open a project with `npx cap open android` or `npx cap open ios`, set up signing, and run it.

To try the app on a phone against your own computer, use `VITE_API_URL=http://<your computer's Wi-Fi address>:4100`, add `http://localhost` to `EXTRA_ORIGINS` in `backend/.env`, and run `CAP_ALLOW_HTTP=true npx cap sync` in the second step. Never publish that build.

**New logo or colours:** change the pictures in `user/resources/`, then run `npx @capacitor/assets generate --android --ios` in `user/`.

**Links that open the app:** `dharinivastra://product/<name>` works at once. For normal website links, put your domain in `user/android/app/src/main/res/values/strings.xml` (`website_host`), add it under Associated Domains in Xcode, and publish `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association` on the website.

**Push messages:** add Firebase's `google-services.json` to `user/android/app/`, turn on Push Notifications in Xcode and connect Apple's push key in Firebase, set the Firebase keys in `backend/.env`, and set `VITE_PUSH_ENABLED=true` in `user/.env`. Do not turn it on without the Firebase file, or the Android app will crash. On iPhone, Firebase's own iOS library is also needed, because the backend sends through Firebase.

Test on real phones before release:

- Razorpay checkout, especially opening GPay, PhonePe and Paytm and returning to the app
- Payment when the app is closed halfway. The webhook should still confirm the order
- Back button, keyboard over forms, notch, status bar in both themes
- No internet, then internet returning
- Staying logged in after closing the app
- Links that open the app, sharing, and push messages once Firebase is set up

## Admin guide

**Log in.** Open the admin address and use your owner email and password. The Owner can do everything. Staff can work with products, stock, orders, payments, returns, reviews and customers.

**Add a saree.** Go to Products, then Add product. Enter the name, category, fabric, MRP and selling price. Add photos and drag them into order: the first is the main photo, the second shows the drape. Add one row for each colour or size, with its quantity. Choose Published and save. Draft products are hidden from customers.

**Remove the samples.** In Products, use Delete all samples. Your own products are not touched.

**Change stock.** Go to Inventory and choose Adjust. Give a reason, such as "New stock" or "Damaged". To stop selling an item, set it to 0. Customers who asked are told when it is back.

**Handle an order.** Open it from Orders and move it one step at a time:

1. Confirmed: you have checked it. The invoice is now ready.
2. Packed: print the packing slip.
3. Shipped: enter the courier and tracking number first.
4. Out for delivery, then Delivered.

The customer gets a message at each step. For cash on delivery, mark the cash collected in Payments after delivery.

**Cancel an order.** Choose Cancel and give a reason. Stock goes back and online payments are refunded. Use this also when a parcel comes back undelivered.

**Returns and exchanges.** Approve or reject the request. When the parcel arrives, mark it received and tick the pieces that can be sold again. Then refund, or send the replacement. For cash orders, send the money by UPI first and enter the reference number.

**Coupons.** Set a percentage or an amount, the smallest order, the dates and how many times it can be used.

**Reviews.** Only buyers who received the item can write one. It appears after you approve it.

**Home page products.** In Home page products, choose and order the sarees under New arrivals, Trending and More from the collection. The same three marks are on each product's own page.

**Contact and social media.** In Settings, then Store, enter the email, phone, address, Instagram, Facebook, YouTube and Twitter pages. They show in the store footer beside the logo and on the contact page. Empty ones are left out.

**Shop by category.** In Categories and fabrics, add a category with its name and picture, and use the arrows to order them. They appear on the home page and in the shop filter at once. While adding a saree, the owner can also add a new category or fabric from the form.

**Photos and pages.** In Content, change the home page slides, banners, lookbook, categories, fabrics, occasions and policy pages.

**Settings.** Set your phone, WhatsApp, address, delivery charges, tax, return days and low-stock level.

## What the owner still needs to supply

- Photos of her own sarees, and of models who agreed to appear. The current people photos are stand-ins with no model release. See [photo credits](user/public/images/CREDITS.md)
- Real products with prices, MRP and quantities
- Phone, WhatsApp, email, address and opening hours
- Legal business name and GSTIN, with tax rates and HSN codes confirmed by her accountant
- Delivery charges, PIN codes served, courier partner and dispatch time
- Return rules, especially for stitched half sarees
- A check of the About, Privacy, Terms, Shipping and Returns drafts, ideally by a lawyer
- Domain name and server
- Accounts for Razorpay, email and SMS, plus Firebase for push
- Google Play and Apple developer accounts for the mobile app
