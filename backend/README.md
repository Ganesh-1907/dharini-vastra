# Dharini Vastra backend

REST API under `/api/v1`. Express, TypeScript, PostgreSQL and Prisma.

## Run

```bash
cp .env.example .env
npm install
npm run db:migrate
npm run seed
npm run dev
```

Start the database first with `docker compose up -d` in the project root. The API runs at http://localhost:4100 and its documentation at http://localhost:4100/docs (development only).

| Command | What it does |
|---|---|
| `npm run dev` | Start and restart on changes |
| `npm run build`, `npm start` | Build and run for production |
| `npm test` | Tests, in separate `dharini_test` databases |
| `npm run typecheck`, `npm run lint` | Code checks |
| `npm run openapi` | Rewrite `openapi.json` after changing a route. Then regenerate the types in both frontends |
| `npm run seed` | Development data: owner, content, samples, test accounts. Blocked in production |
| `npm run seed:admin` | Only the first owner, from `.env` |
| `npm run seed:content` | Categories, fabrics, occasions and page drafts. Only fills what is empty |

## Layout

| Folder | Purpose |
|---|---|
| `src/routes` | Addresses, permissions and validation. Each route also describes itself in the OpenAPI spec |
| `src/services` | Business rules |
| `src/data` | Shared queries, row locks and stock movements |
| `src/providers` | Payment, email, SMS, push and image storage, each with a local fallback |
| `src/schemas` | Request and response shapes. Responses are cut down to these, so private fields never leak |
| `src/lib` | Pricing, tokens, order status rules |

## Rules to keep

- Lock in this order: order, payment, stock, coupon. Stock rows are always taken in id order.
- Change stock only through `src/data/stock.ts`, so the history always adds up.
- Accept online money only through `capturePayment` in `src/services/orders.ts`.
- Unpaid orders are released once a minute. Every step locks the order first, so more than one server can run safely. Rate limits are counted per server.
