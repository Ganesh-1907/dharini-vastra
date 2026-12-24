# Dharini Vastra customer site

The store that customers see, and the Android and iPhone app: React 19, Vite, TypeScript, Tailwind CSS, TanStack Query, Zustand, Framer Motion and Capacitor.

## Run it

Use Node 22.22 or newer (see `../.nvmrc`), and start the backend first.

```sh
cp .env.example .env
npm install
npm run dev        # http://localhost:5180
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 5180 |
| `npm run build` | Type check, then build into `dist/` |
| `npm run preview` | Serve the build |
| `npm run lint` / `npm run typecheck` | Code checks |
| `npm run api:types` | Regenerate the API types after `../backend/openapi.json` changes |

Settings are explained in `.env.example` and are read when building, so build again after changing them.

In production, let the backend serve `dist/` (`WEB_DIST_DIR`). It adds the title, share picture and product data to each page, and loads the first home page picture early.

Colours, type and motion are described in [DESIGN.md](DESIGN.md). Picture licences are in [CREDITS.md](public/images/CREDITS.md). App builds are covered in the [main README](../README.md#mobile-app).
