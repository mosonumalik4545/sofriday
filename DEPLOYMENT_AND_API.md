# Sofriday — Global Product Discovery Platform Architecture, API & Deployment Guide

## 1. Architecture Overview

Sofriday is a full-stack TypeScript web application built on **React 19**, **Vite**, **Tailwind CSS v4**, and an **Express** backend (`server.ts`).

- **Live Runtime Storage**: Atomic JSON persistence (`data/store.json`) with file uploads stored in `data/uploads/`, plus support for external CDN/store image URLs to minimize hosting storage costs.
- **Database Schema & Portability**: A normalized relational schema for **Cloudflare D1 (SQLite)** is included in `db/schema.sql` covering `categories`, `brands`, `countries`, `products`, `product_daily_metrics`, `analytics_events`, `ads`, `site_settings`, and `admin_auth`.
- **Automatic Lifecycle Scheduler**: Runs on server startup and every 6 hours (`setInterval`) to move expired listings (1-year lifecycle or admin-selected `1_week`, `2_weeks`, `1_month`, `3_months`, `custom` duration) into **Deleted / Archive** while preserving original `createdAt`, media, and analytics without ever auto-deleting archived items permanently.
- **Currency & Exchange Rate Policy**: Products store and format prices in their listed currency (`INR`, `USD`, `EUR`, `GBP`, `AED`, `CAD`, `AUD`). Automatic cross-currency conversion is intentionally not fabricated; connecting an external exchange-rate API is required if automatic multi-currency conversion is added later.

---

## 2. Environment Variables

Configure runtime secrets in your hosting environment (never commit real secrets):

| Variable | Description |
| :--- | :--- |
| `PORT` | HTTP server port (`3000` default) |
| `APP_URL` | Canonical production base URL (e.g. `https://sofriday.com`) |
| `ADMIN_PASSCODE` | Optional fixed admin passcode override; if omitted, the admin sets a password in the UI on first visit (stored with `scrypt` salt + hash) |
| `SESSION_SECRET` | HMAC secret used to sign Bearer admin session tokens (defaults to an ephemeral random secret in memory if unset) |

See `.env.example` for template values.

---

## 3. REST API Reference

### Public Storefront & Redirect Endpoints
- `GET /api/store` — Returns active visible products, categories, brands, countries, active ads, and site settings.
- `GET /go/:id?type=shop|instagram|instagram_post|instagram_reel|extra&index=0` — Validates external `http`/`https` destination URLs, records deduplicated outbound click metrics, and redirects (`302`) to the merchant or Instagram destination.
- `POST /api/analytics/view/:id` (`{ detailVisit?: boolean }`) — Records deduplicated product views and product detail page visits (excludes bots/crawlers, 5-minute visitor window).
- `POST /api/analytics/click/:id` (`{ clickType: 'shopping' | 'instagram' }`) — Records deduplicated outbound clicks (30-second visitor window).
- `POST /api/analytics/ad-view/:id` & `POST /api/analytics/ad-click/:id` — Tracks ad impressions and clicks.
- `GET /sitemap.xml` & `GET /robots.txt` — Dynamic SEO sitemap (home, discovery routes, and active `/product/:slug` URLs) and indexing controls driven by Admin Settings.

### Admin Endpoints (Require `Authorization: Bearer <token>`)
- `GET /api/admin/auth-status`, `POST /api/admin/claim`, `POST /api/admin/login`, `PUT /api/admin/password`
- `POST /api/admin/products`, `PUT /api/admin/products/:id`, `DELETE /api/admin/products/:id` (moves to Archive)
- `POST /api/admin/products/bulk` (`delete`, `publish`, `hide`, `trending`, `untrending`, `viral`, `top`, `featured`, `moveCategory`)
- `GET /api/admin/archive`, `POST /api/admin/archive/:id/restore`, `DELETE /api/admin/archive/:id`, `DELETE /api/admin/archive` (`{ confirm: true }`), `POST /api/admin/archive/run`
- `PUT /api/admin/categories`, `PUT /api/admin/brands`, `PUT /api/admin/countries`, `PUT /api/admin/settings`
- `GET /api/admin/analytics/summary` (returns `dailySeries30d` & `recentEvents`), `POST /api/admin/analytics/reset`
- `POST /api/admin/ads`, `PUT /api/admin/ads/:id`, `DELETE /api/admin/ads/:id`, `POST /api/admin/upload`, `POST /api/admin/upload-media`, `POST /api/admin/restore`

---

## 4. Low-Cost / Free-Tier Deployment Guide (Cloudflare Pages + Workers + D1)

This project avoids Hostinger and paid VPS requirements.

### Local Build & Production Run
```bash
npm install
npm run build
npm start
```

### Cloudflare Pages + Workers + D1 Setup
1. **Create a D1 Database & Apply Schema**:
   ```bash
   npx wrangler d1 create sofriday-db
   npx wrangler d1 execute sofriday-db --file=./db/schema.sql
   ```
2. **Build Static Frontend**:
   ```bash
   npm run build
   ```
   Deploy `dist/` to **Cloudflare Pages** connected to your GitHub repository.
3. **Edge API Worker**:
   Route `/api/*`, `/go/:id`, `/sitemap.xml`, and `/robots.txt` through a Cloudflare Worker bound to `DB` (your D1 database) using `wrangler.toml` and storing `ADMIN_PASSCODE` and `SESSION_SECRET` via `wrangler secret put`.
4. **Media Cost Optimization**:
   Prefer external HTTPS CDN/store image URLs in the Product Editor so D1 and edge bandwidth stay well within Cloudflare free-tier limits (D1 free tier includes 5M row reads/day and 100K writes/day).
