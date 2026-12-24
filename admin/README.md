# Dharini Vastra admin

The admin panel for the store: React 19, Vite, TypeScript, Tailwind CSS, TanStack Query and Table, React Hook Form, Zod and Recharts.

## Run it

Use Node 22.22 or newer (see `../.nvmrc`), and start the backend first.

```sh
cp .env.example .env
npm install
npm run dev        # http://localhost:5181
```

The first owner account comes from the backend's seed script. There is no public registration.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 5181 |
| `npm run build` | Type check, then build into `dist/` |
| `npm run preview` | Serve the build on port 5181 |
| `npm run lint` / `npm run typecheck` | Code checks |
| `npm run api:types` | Regenerate `src/api/schema.d.ts` after `../backend/openapi.json` changes |

## Settings

| Variable | Meaning |
| --- | --- |
| `VITE_API_URL` | Backend address. Its `ADMIN_URL` must match this panel's address, or the browser blocks the calls |
| `VITE_USER_URL` | Store address, for "View in store" links and the store's own pictures |

Both are read when building, so build again after changing them. Host `dist/` on any static host that sends unknown paths to `index.html`.

## How it is organised

- `src/api` API client, session handling and generated types
- `src/auth` login and session restore
- `src/layout` sidebar, theme picker, owner-only guard
- `src/ui` shared controls, tables, dialogs and states
- `src/lib` money, dates, labels and list filters
- `src/pages` one file per screen, loaded when opened

Worth knowing:

- The access token is kept in memory only. The refresh token is an httpOnly cookie, and only one refresh runs at a time because the server rotates it.
- Amounts are whole paise everywhere in code. Only `NumberBox` and `rupees()` convert to rupees.
- Colours are CSS variables in `src/index.css`, one set for each theme. Components never use hex values.
- Staff do not see content, coupons, settings, team or the audit log. The server enforces this as well.
