# Progress

`[x]` means built. Lines that say tested are ticked only after the test was run. `[ ]` is still open.

## T1 Setup
- [x] Folders, `.gitignore`, `.nvmrc`
- [x] docker-compose with Postgres
- [x] Backend tooling and `.env.example`
- [x] DECISIONS.md and PROGRESS.md
- [x] Logo cut out, favicon, app icon and splash sources
- [x] User and admin tooling and `.env.example`

## T2 Design plan
- [x] `user/DESIGN.md` checked against section 4
- [x] Tokens, both themes, no flash on load
- [x] Local fonts
- [x] Shared components and ornament

## T3 Database and auth
- [x] Schema and first migration
- [x] Seed: groups, content, samples, test accounts
- [x] First owner from `.env`
- [x] Customer register, OTP, login, reset, refresh, delete account
- [x] Admin login and roles
- [x] Tested

## T4 Catalogue, products, inventory
- [x] API: products, variants, bulk, duplicate, CSV, uploads, inventory
- [x] Admin screens for products
- [x] Admin screens for inventory
- [x] Tested: a saree added in admin appears in the API

## T5 Home page
- [x] API for home content
- [x] Licensed photos and credits
- [x] Hero
- [x] Categories, new arrivals, weaves, occasions
- [x] Lookbook, story of the weave, best sellers
- [x] Care teaser, promises, newsletter, footer
- [x] Checked on phone and desktop in both themes

## T6 Listing, search, product page
- [x] API: filters, sorting, search suggestions, delivery check, stock alerts
- [x] Listing with shareable filters and mobile bottom sheet
- [x] Search with suggestions
- [x] Product page: zoom, video, variants, stock, PIN check, share, related, recently viewed

## T7 Wishlist, cart, account
- [x] API: wishlist, cart, guest merge, save for later, coupons, addresses, profile
- [x] Wishlist, cart drawer and cart page
- [x] Login, register, reset, profile, addresses, delete account

## T8 Checkout, payments, invoices
- [x] API: server totals, stock holds, Razorpay, mock gateway, webhook, COD
- [x] Invoice and packing slip PDFs
- [x] Checkout screens and confirmation
- [x] Tested: stock concurrency, payment verification

## T9 Tracking and after-sales
- [x] API: status rules, guest tracking, cancel, reorder, returns, exchanges, reviews, notifications
- [x] Order list, details and tracking timeline
- [x] Return, review and notification screens
- [x] Guest tracking page

## T10 Rest of admin
- [x] API: orders, payments, refunds, returns, customers, coupons, reviews, content, settings, team, audit, dashboard
- [x] Dashboard and charts
- [x] Orders, payments, returns
- [x] Customers, coupons, reviews
- [x] Content, settings, team, audit log
- [x] Works on a phone, both themes

## T11 Mobile
- [x] Capacitor config and scripts
- [x] Bottom tabs, safe areas, sheets, touch targets
- [x] Back button, status bar, splash, keyboard, offline, pull to refresh, share, deep links
- [x] Secure token storage and push wrapper
- [x] Device test checklist (in README)
- [ ] Android and iPhone builds made and tried on real phones

## T12 Testing and review
- [x] Backend tests: auth, pricing, coupons, stock, payments, status rules (79 passed)
- [x] Playwright: buying, tracking, returns, exchanges, account, wishlist, filters, stock alerts, invoices, and the main job of each admin area (24 passed)
- [x] Type check, lint and build for all apps
- [x] Screenshots at phone and desktop widths, both themes
- [x] Lighthouse mobile, home page: performance 87 to 89, accessibility 100, SEO 100
- [x] Real email, Cloudflare R2 and Razorpay test keys connected
- [ ] A payment on Razorpay's own page, SMS and push
- [x] Security check: all 62 admin addresses refuse visitors, rate limits, password hashing, unsafe HTML and SQL, committed keys, package audit (0 known issues)

## T13 Handover
- [x] README: setup, deployment, mobile, admin guide, owner's list
- [x] Backend README
- [x] User and admin READMEs
- [x] README followed on a fresh copy: install, database, sample data, all three apps start
- [x] Definition of Done story passes in the browser tests
