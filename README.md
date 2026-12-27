# Sofriday

Sofriday is a React + TypeScript + Vite product-discovery storefront with an Express API server.

## Requirements

- Node.js 20.19+ (Node.js 22 LTS recommended)
- npm

## Install and run locally

```bash
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by the server (normally `http://localhost:3000`).

Set a strong `ADMIN_PASSCODE` and a long random `SESSION_SECRET` in `.env` before exposing the app publicly. Never commit `.env`.

## Production build

```bash
npm install
npm run build
npm start
```

The production server serves the Vite `dist/` folder and the `/api/*` Express endpoints from the same Node process.

## GitHub / Cloudflare Pages

- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: repository root

The `public/_redirects` file enables SPA route fallback for Cloudflare Pages.

**Important:** Cloudflare Pages static hosting only serves the frontend. This project also uses Express `/api/*` endpoints for admin login, product/ads management, uploads, and analytics. Those API endpoints do not run on a static Pages deployment by themselves. For full admin/API functionality, deploy the Node server (`npm start`) on a Node-compatible host and configure the frontend/API routing accordingly, or migrate the API to Cloudflare Pages Functions/Workers before relying on Cloudflare Pages alone.

## Environment variables

See `.env.example`. Use your hosting provider's secret/environment-variable settings; do not upload real credentials.

## Project structure

- `App.tsx`, `components/` — storefront UI
- `context/StoreContext.tsx` — store state and API integration
- `types/store.ts` — shared store types and defaults
- `utils/` — formatting, product ranking, and locale helpers
- `server.ts` — Express API server
- `public/assets/` — static product and brand images
