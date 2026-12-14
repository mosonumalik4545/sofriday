import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_BRANDS, DEFAULT_COUNTRIES, DEFAULT_STORE_DATA } from './src/types/store.ts';
import type {
  AdItem,
  AdPlacement,
  AdType,
  BrandItem,
  Category,
  CountryItem,
  CtaLabel,
  CurrencyCode,
  DailyMetric,
  ListingDurationOption,
  Product,
  ProductLinkItem,
  ProductStatus,
  PublicStoreData,
  ShoppingLinkType,
  SiteSettings,
  SupportedLocale,
} from './src/types/store.ts';
import {
  computeExpirationIso,
  detectShoppingLinkType,
  getUtcDateKey,
  isProductExpired,
  slugifyText,
  sortProductsByCreatedAtDesc,
} from './src/utils/formatters.ts';

dotenv.config();

interface AdminAuthRecord {
  salt: string;
  passwordHash: string;
  claimedAt: string;
}

interface AnalyticsEventLog {
  id: string;
  productId: string;
  productTitle: string;
  eventType: 'view' | 'detail_visit' | 'instagram_click' | 'shopping_click';
  createdAt: string;
}

interface PersistedStore extends PublicStoreData {
  adminAuth?: AdminAuthRecord;
  analyticsEvents?: AnalyticsEventLog[];
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const COUNTRY_CODE_REGEX = /^[A-Z]{2,8}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const VALID_CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD'];
const VALID_LINK_TYPES: ShoppingLinkType[] = [
  'amazon',
  'flipkart',
  'meesho',
  'instagram_post',
  'instagram_reel',
  'other_store',
  'custom',
];
const VALID_DURATIONS: ListingDurationOption[] = [
  '1_week',
  '2_weeks',
  '1_month',
  '3_months',
  '1_year',
  'custom',
];
const VALID_LOCALES: SupportedLocale[] = ['en', 'hi', 'es', 'ar'];

// Sliding-window rate limiter & analytics deduplication caches (in-memory)
const rateBuckets = new Map<string, number[]>();
const analyticsCooldowns = new Map<string, number>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    rateBuckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  if (rateBuckets.size > 5000) {
    for (const [k, list] of rateBuckets.entries()) {
      if (list.every((t) => now - t >= windowMs)) rateBuckets.delete(k);
    }
  }
  return true;
}

function createRateLimitMiddleware(scope: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(`${scope}:${ip}`, maxRequests, windowMs)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    next();
  };
}

function getVisitorHash(req: Request): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const ua = String(req.headers['user-agent'] || '').slice(0, 160);
  return crypto.createHash('sha256').update(`${ip}|${ua}`).digest('hex').slice(0, 16);
}

function isAutomatedCrawler(req: Request): boolean {
  const ua = String(req.headers['user-agent'] || '').toLowerCase();
  if (!ua) return false;
  return /(googlebot|bingbot|yandexbot|duckduckbot|baiduspider|slurp|facebookexternalhit|twitterbot|linkedinbot|headlesschrome|puppeteer|playwright)/i.test(
    ua
  );
}

function shouldRecordAnalyticsEvent(
  req: Request,
  productId: string,
  eventType: 'view' | 'detail_visit' | 'instagram_click' | 'shopping_click'
): boolean {
  if (isAutomatedCrawler(req)) return false;
  const visitor = getVisitorHash(req);
  const key = `${visitor}:${productId}:${eventType}`;
  const cooldownMs =
    eventType === 'view' || eventType === 'detail_visit' ? 5 * 60 * 1000 : 30 * 1000;
  const now = Date.now();
  const lastSeen = analyticsCooldowns.get(key) || 0;
  if (now - lastSeen < cooldownMs) {
    return false;
  }
  analyticsCooldowns.set(key, now);
  if (analyticsCooldowns.size > 10000) {
    for (const [k, t] of analyticsCooldowns.entries()) {
      if (now - t > 10 * 60 * 1000) analyticsCooldowns.delete(k);
    }
  }
  return true;
}

function ensureDataDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function getActiveProducts(products: Product[]): Product[] {
  return sortProductsByCreatedAtDesc(products.filter((p) => !p.isArchived));
}

function getArchivedProducts(products: Product[]): Product[] {
  return [...products]
    .filter((p) => Boolean(p.isArchived))
    .sort((a, b) => {
      const timeA = Date.parse(a.archivedAt || a.createdAt || '') || 0;
      const timeB = Date.parse(b.archivedAt || b.createdAt || '') || 0;
      return timeB - timeA;
    });
}

function makeUniqueSlug(baseSlug: string, usedSlugs: Set<string>): string {
  let candidate = slugifyText(baseSlug);
  if (!usedSlugs.has(candidate)) {
    usedSlugs.add(candidate);
    return candidate;
  }
  let counter = 2;
  while (usedSlugs.has(`${candidate}-${counter}`)) {
    counter += 1;
  }
  const unique = `${candidate}-${counter}`;
  usedSlugs.add(unique);
  return unique;
}

function migrateProductsList(rawProducts: Product[]): { products: Product[]; changed: boolean } {
  let changed = false;
  const usedSlugs = new Set<string>();
  const products = rawProducts.map((p) => {
    const hasCreatedAt = typeof p.createdAt === 'string' && Number.isFinite(Date.parse(p.createdAt));
    const hasArchived = typeof p.isArchived === 'boolean';
    const hasVisible = typeof p.isVisible === 'boolean';
    const hasPinned = typeof p.isPinned === 'boolean';
    const hasTrending = typeof p.isTrending === 'boolean';
    const hasSlug = typeof p.slug === 'string' && p.slug.trim().length > 0;
    const hasCurrency = typeof p.currency === 'string' && VALID_CURRENCIES.includes(p.currency);
    const hasCountry = typeof p.countryCode === 'string' && p.countryCode.trim().length > 0;
    const hasStatus = p.status === 'active' || p.status === 'draft' || p.status === 'archived';

    if (
      !hasCreatedAt ||
      !hasArchived ||
      !hasVisible ||
      !hasPinned ||
      !hasTrending ||
      !hasSlug ||
      !hasCurrency ||
      !hasCountry ||
      !hasStatus
    ) {
      changed = true;
    }

    const safeCreatedAt = hasCreatedAt ? p.createdAt : new Date().toISOString();
    const safeArchived = hasArchived ? Boolean(p.isArchived) : false;
    const safeVisible = hasVisible ? Boolean(p.isVisible) : true;
    const safeSlug = makeUniqueSlug(hasSlug ? (p.slug as string) : p.title, usedSlugs);
    const safeStatus: ProductStatus = safeArchived
      ? 'archived'
      : p.status === 'draft'
        ? 'draft'
        : 'active';

    return {
      ...p,
      slug: safeSlug,
      currency: hasCurrency ? p.currency : ('INR' as CurrencyCode),
      countryCode: hasCountry ? p.countryCode : 'IN',
      shoppingLinkType: p.shoppingLinkType || detectShoppingLinkType(p.destinationUrl),
      status: safeStatus,
      isViral: Boolean(p.isViral),
      viralOverride: p.viralOverride || 'auto',
      isLatest: Boolean(p.isLatest),
      latestOverride: p.latestOverride || 'auto',
      isTop: Boolean(p.isTop),
      topOverride: p.topOverride || 'auto',
      isFeatured: Boolean(p.isFeatured),
      listingDuration: p.listingDuration || '1_year',
      publishedAt:
        typeof p.publishedAt === 'string' && Number.isFinite(Date.parse(p.publishedAt))
          ? p.publishedAt
          : safeCreatedAt,
      createdAt: safeCreatedAt,
      isArchived: safeArchived,
      archivedAt: safeArchived ? p.archivedAt || new Date().toISOString() : undefined,
      isVisible: safeVisible,
      isPinned: Boolean(p.isPinned),
      isTrending: Boolean(p.isTrending),
      detailVisits: Math.max(0, Number(p.detailVisits) || 0),
      instagramClicks: Math.max(0, Number(p.instagramClicks) || 0),
      dailyMetrics: Array.isArray(p.dailyMetrics) ? p.dailyMetrics.slice(-60) : [],
    };
  });
  return { products, changed };
}

function runArchiveSweep(store: PersistedStore, now = new Date()): number {
  let newlyArchived = 0;
  const nowIso = now.toISOString();
  store.products = store.products.map((p) => {
    if (!p.isArchived && isProductExpired(p, now)) {
      newlyArchived += 1;
      return {
        ...p,
        isArchived: true,
        status: 'archived',
        archivedAt: nowIso,
      };
    }
    return p;
  });
  return newlyArchived;
}

function readStore(): PersistedStore {
  ensureDataDirs();
  if (!fs.existsSync(STORE_FILE)) {
    const initial: PersistedStore = {
      ...structuredClone(DEFAULT_STORE_DATA),
      products: sortProductsByCreatedAtDesc(structuredClone(DEFAULT_STORE_DATA.products)),
      brands: structuredClone(DEFAULT_BRANDS),
      countries: structuredClone(DEFAULT_COUNTRIES),
      analyticsEvents: [],
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PersistedStore & { archivedProducts?: Product[] };
    const baseProducts = Array.isArray(parsed.products)
      ? parsed.products
      : structuredClone(DEFAULT_STORE_DATA.products);
    const extraArchived = Array.isArray(parsed.archivedProducts)
      ? parsed.archivedProducts.map((p) => ({
          ...p,
          isArchived: true,
          status: 'archived' as const,
          archivedAt: p.archivedAt || new Date().toISOString(),
        }))
      : [];
    const mergedRaw =
      extraArchived.length > 0
        ? [
            ...baseProducts,
            ...extraArchived.filter((ea) => !baseProducts.some((bp) => bp.id === ea.id)),
          ]
        : baseProducts;

    const { products: migratedProducts, changed } = migrateProductsList(mergedRaw);

    const store: PersistedStore = {
      products: sortProductsByCreatedAtDesc(migratedProducts),
      categories: Array.isArray(parsed.categories)
        ? parsed.categories
        : structuredClone(DEFAULT_STORE_DATA.categories),
      brands:
        Array.isArray(parsed.brands) && parsed.brands.length > 0
          ? parsed.brands
          : structuredClone(DEFAULT_BRANDS),
      countries:
        Array.isArray(parsed.countries) && parsed.countries.length > 0
          ? parsed.countries
          : structuredClone(DEFAULT_COUNTRIES),
      settings: parsed.settings
        ? { ...DEFAULT_STORE_DATA.settings, ...parsed.settings }
        : structuredClone(DEFAULT_STORE_DATA.settings),
      ads: Array.isArray(parsed.ads) ? parsed.ads : [],
      adminAuth: parsed.adminAuth,
      analyticsEvents: Array.isArray(parsed.analyticsEvents)
        ? parsed.analyticsEvents.slice(0, 500)
        : [],
    };

    const archivedNow = runArchiveSweep(store);
    if (changed || extraArchived.length > 0 || archivedNow > 0) {
      writeStore(store);
      if (archivedNow > 0) {
        console.log(`[archive-scheduler] Automatically archived ${archivedNow} expired product(s).`);
      }
    }
    return store;
  } catch (err) {
    console.error('[store] Failed to read store.json, loading fallback:', err);
    const fallback: PersistedStore = {
      ...structuredClone(DEFAULT_STORE_DATA),
      products: sortProductsByCreatedAtDesc(structuredClone(DEFAULT_STORE_DATA.products)),
      brands: structuredClone(DEFAULT_BRANDS),
      countries: structuredClone(DEFAULT_COUNTRIES),
      analyticsEvents: [],
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

function writeStore(store: PersistedStore): void {
  ensureDataDirs();
  const tempFile = `${STORE_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tempFile, STORE_FILE);
}

function toPublicStore(store: PersistedStore): PublicStoreData {
  return {
    products: getActiveProducts(store.products),
    categories: store.categories,
    brands: store.brands || DEFAULT_BRANDS,
    countries: store.countries || DEFAULT_COUNTRIES,
    settings: store.settings,
    ads: store.ads || [],
  };
}

function isSafeUrl(value: unknown, allowRelative = false): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function incrementDailyMetric(
  product: Product,
  field: keyof Omit<DailyMetric, 'date'>,
  date = new Date()
): void {
  const key = getUtcDateKey(date);
  const metrics = Array.isArray(product.dailyMetrics) ? [...product.dailyMetrics] : [];
  const existingIdx = metrics.findIndex((m) => m.date === key);
  if (existingIdx >= 0) {
    metrics[existingIdx] = {
      ...metrics[existingIdx],
      [field]: (metrics[existingIdx][field] || 0) + 1,
    };
  } else {
    metrics.push({
      date: key,
      views: field === 'views' ? 1 : 0,
      detailVisits: field === 'detailVisits' ? 1 : 0,
      instagramClicks: field === 'instagramClicks' ? 1 : 0,
      shoppingClicks: field === 'shoppingClicks' ? 1 : 0,
    });
  }
  metrics.sort((a, b) => a.date.localeCompare(b.date));
  product.dailyMetrics = metrics.slice(-60);
}

function appendAnalyticsEvent(
  store: PersistedStore,
  product: Product,
  eventType: AnalyticsEventLog['eventType'],
  nowIso: string
): void {
  const existing = Array.isArray(store.analyticsEvents) ? store.analyticsEvents : [];
  const nextEvent: AnalyticsEventLog = {
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    productId: product.id,
    productTitle: product.title,
    eventType,
    createdAt: nowIso,
  };
  store.analyticsEvents = [nextEvent, ...existing].slice(0, 500);
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyPassword(password: string, store: PersistedStore): boolean {
  const envPass = getEnvPasscode();
  if (envPass) {
    return safeEqualStrings(password, envPass);
  }
  if (!store.adminAuth) {
    return false;
  }
  const computed = hashPassword(password, store.adminAuth.salt);
  const bufA = Buffer.from(computed, 'hex');
  const bufB = Buffer.from(store.adminAuth.passwordHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp: expiresAt })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifySessionToken(token: string | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'Unauthorized. Please sign in to the Admin Dashboard.' });
    return;
  }
  next();
}

function slugify(name: string): string {
  return slugifyText(name);
}

function getBaseUrl(req: Request, settings?: SiteSettings): string {
  const configured = settings?.canonicalBaseUrl?.trim() || process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured) && !configured.includes('MY_APP_URL')) {
    return configured.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function startServer(): Promise<void> {
  ensureDataDirs();
  readStore();

  const app = express();
  app.set('trust proxy', 1);

  const generalApiLimiter = createRateLimitMiddleware('api', 180, 60 * 1000);
  const authLimiter = createRateLimitMiddleware('auth', 15, 10 * 60 * 1000);
  const analyticsLimiter = createRateLimitMiddleware('analytics', 60, 60 * 1000);

  app.use('/api', generalApiLimiter);

  // Protected Image & Video Media Upload (supports up to 15 MB MP4/WebM video and 3 MB images)
  app.post(
    '/api/admin/upload-media',
    express.json({ limit: '22mb' }),
    requireAdmin,
    (req: Request, res: Response) => {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match =
        /^data:(image\/(png|jpeg|jpg|webp|gif)|video\/(mp4|webm));base64,([A-Za-z0-9+/=]+)$/.exec(
          dataUrl
        );
      if (!match) {
        res
          .status(400)
          .json({ error: 'Invalid file format. Upload PNG, JPG, WEBP, GIF, MP4, or WEBM.' });
        return;
      }
      const isVideo = match[1].startsWith('video/');
      const rawExt = match[2] ? (match[2] === 'jpeg' ? 'jpg' : match[2]) : match[3];
      const buffer = Buffer.from(match[4], 'base64');
      const maxBytes = isVideo ? 15 * 1024 * 1024 : 3 * 1024 * 1024;
      if (buffer.length === 0 || buffer.length > maxBytes) {
        res.status(400).json({
          error: isVideo ? 'Video file must be under 15 MB.' : 'Image file must be under 3 MB.',
        });
        return;
      }
      const filename = `${crypto.randomUUID()}.${rawExt}`;
      const dest = path.resolve(UPLOADS_DIR, filename);
      if (!dest.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(dest, buffer);
      res.status(201).json({ url: `/uploads/${filename}`, kind: isVideo ? 'video' : 'image' });
    }
  );

  app.use(express.json({ limit: '3mb' }));

  // Serve uploaded product, brand & ad media safely
  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const rawName = req.params.filename;
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif|mp4|webm)$/.test(rawName)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, rawName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  // Dynamic SEO: robots.txt & sitemap.xml
  app.get('/robots.txt', (req: Request, res: Response) => {
    const store = readStore();
    const allowIndexing = store.settings.allowSearchIndexing !== false;
    const baseUrl = getBaseUrl(req, store.settings);
    const lines = allowIndexing
      ? [
          'User-agent: *',
          'Allow: /',
          'Disallow: /admin',
          'Disallow: /api/',
          `Sitemap: ${baseUrl}/sitemap.xml`,
        ]
      : ['User-agent: *', 'Disallow: /'];
    res.type('text/plain').send(lines.join('\n') + '\n');
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const store = readStore();
    const baseUrl = getBaseUrl(req, store.settings);
    const staticPaths = ['/', '/viral', '/latest', '/top', '/trending', '/categories', '/search'];
    const activeProducts = getActiveProducts(store.products).filter(
      (p) => p.isVisible !== false && p.status !== 'draft'
    );

    const urlsXml = [
      ...staticPaths.map(
        (p) =>
          `  <url>\n    <loc>${xmlEscape(baseUrl + p)}</loc>\n    <changefreq>daily</changefreq>\n    <priority>${p === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
      ),
      ...activeProducts.map((p) => {
        const slug = p.slug || slugify(p.title);
        const lastmod = (p.publishedAt || p.createdAt || new Date().toISOString()).slice(0, 10);
        return `  <url>\n    <loc>${xmlEscape(`${baseUrl}/product/${encodeURIComponent(slug)}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.9</priority>\n  </url>`;
      }),
    ].join('\n');

    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`
      );
  });

  // Safe External Redirect Route with Click Tracking & URL Validation
  app.get('/go/:id', analyticsLimiter, (req: Request, res: Response) => {
    const { id } = req.params;
    const linkKind = String(req.query.type || 'shop');
    const extraIdx = Number(req.query.index);

    const store = readStore();
    const product = store.products.find(
      (p) => (p.id === id || p.slug === id) && !p.isArchived && p.isVisible !== false
    );
    if (!product) {
      res.status(404).send('Product link unavailable.');
      return;
    }

    let targetUrl = product.destinationUrl;
    let eventType: AnalyticsEventLog['eventType'] = 'shopping_click';

    if (linkKind === 'instagram_post') {
      targetUrl = product.instagramPostUrl || product.reelUrl || '';
      eventType = 'instagram_click';
    } else if (linkKind === 'instagram_reel' || linkKind === 'instagram') {
      targetUrl = product.reelUrl || product.instagramPostUrl || '';
      eventType = 'instagram_click';
    } else if (linkKind === 'extra' && Number.isInteger(extraIdx) && Array.isArray(product.extraLinks)) {
      const item = product.extraLinks[extraIdx];
      targetUrl = item?.url || '';
      if (item?.type === 'instagram_post' || item?.type === 'instagram_reel') {
        eventType = 'instagram_click';
      }
    }

    if (!isSafeUrl(targetUrl, false)) {
      res.status(400).send('Invalid external link.');
      return;
    }

    if (shouldRecordAnalyticsEvent(req, product.id, eventType)) {
      const now = new Date();
      if (eventType === 'instagram_click') {
        product.instagramClicks = (product.instagramClicks || 0) + 1;
        incrementDailyMetric(product, 'instagramClicks', now);
      } else {
        product.buyClicks = (product.buyClicks || 0) + 1;
        incrementDailyMetric(product, 'shoppingClicks', now);
      }
      appendAnalyticsEvent(store, product, eventType, now.toISOString());
      writeStore(store);
    }

    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, targetUrl);
  });

  // Public Storefront API
  app.get('/api/store', (_req: Request, res: Response) => {
    const store = readStore();
    res.setHeader('Cache-Control', 'no-store');
    res.json(toPublicStore(store));
  });

  // Public Analytics Counters (Deduplicated & Anti-Abuse Protected)
  app.post('/api/analytics/view/:id', analyticsLimiter, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const store = readStore();
    const product = store.products.find((p) => p.id === id && !p.isArchived);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const isDetailVisit = req.body?.detailVisit === true;
    const recordedView = shouldRecordAnalyticsEvent(req, product.id, 'view');
    const recordedDetail = isDetailVisit
      ? shouldRecordAnalyticsEvent(req, product.id, 'detail_visit')
      : false;

    const now = new Date();
    if (recordedView) {
      product.views = (product.views || 0) + 1;
      incrementDailyMetric(product, 'views', now);
      appendAnalyticsEvent(store, product, 'view', now.toISOString());
    }
    if (recordedDetail) {
      product.detailVisits = (product.detailVisits || 0) + 1;
      incrementDailyMetric(product, 'detailVisits', now);
      appendAnalyticsEvent(store, product, 'detail_visit', now.toISOString());
    }
    if (recordedView || recordedDetail) {
      writeStore(store);
    }

    res.json({
      views: product.views,
      detailVisits: product.detailVisits || 0,
      deduplicated: !recordedView && !recordedDetail,
    });
  });

  app.post('/api/analytics/click/:id', analyticsLimiter, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const store = readStore();
    const product = store.products.find((p) => p.id === id && !p.isArchived);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const clickType = req.body?.clickType === 'instagram' ? 'instagram_click' : 'shopping_click';
    const recorded = shouldRecordAnalyticsEvent(req, product.id, clickType);
    if (recorded) {
      const now = new Date();
      if (clickType === 'instagram_click') {
        product.instagramClicks = (product.instagramClicks || 0) + 1;
        incrementDailyMetric(product, 'instagramClicks', now);
      } else {
        product.buyClicks = (product.buyClicks || 0) + 1;
        incrementDailyMetric(product, 'shoppingClicks', now);
      }
      appendAnalyticsEvent(store, product, clickType, now.toISOString());
      writeStore(store);
    }
    res.json({
      buyClicks: product.buyClicks,
      instagramClicks: product.instagramClicks || 0,
      deduplicated: !recorded,
    });
  });

  app.post('/api/analytics/ad-view/:id', analyticsLimiter, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid ad ID.' });
      return;
    }
    const store = readStore();
    const ads = Array.isArray(store.ads) ? store.ads : [];
    const ad = ads.find((a) => a.id === id);
    if (!ad) {
      res.status(404).json({ error: 'Ad not found.' });
      return;
    }
    ad.impressions = (ad.impressions || 0) + 1;
    store.ads = ads;
    writeStore(store);
    res.json({ impressions: ad.impressions });
  });

  app.post('/api/analytics/ad-click/:id', analyticsLimiter, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid ad ID.' });
      return;
    }
    const store = readStore();
    const ads = Array.isArray(store.ads) ? store.ads : [];
    const ad = ads.find((a) => a.id === id);
    if (!ad) {
      res.status(404).json({ error: 'Ad not found.' });
      return;
    }
    ad.clicks = (ad.clicks || 0) + 1;
    store.ads = ads;
    writeStore(store);
    res.json({ clicks: ad.clicks });
  });

  // Admin Authentication Routes
  app.get('/api/admin/auth-status', (req: Request, res: Response) => {
    const store = readStore();
    const envOverride = Boolean(getEnvPasscode());
    const configured = envOverride || Boolean(store.adminAuth);
    const authenticated = verifySessionToken(extractBearerToken(req));
    res.json({ configured, envOverride, authenticated });
  });

  app.post('/api/admin/claim', authLimiter, (req: Request, res: Response) => {
    const store = readStore();
    if (getEnvPasscode() || store.adminAuth) {
      res.status(409).json({ error: 'Admin password is already configured.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    store.adminAuth = {
      salt,
      passwordHash,
      claimedAt: new Date().toISOString(),
    };
    writeStore(store);
    const session = signSessionToken();
    res.status(201).json(session);
  });

  app.post('/api/admin/login', authLimiter, (req: Request, res: Response) => {
    const store = readStore();
    const envOverride = Boolean(getEnvPasscode());
    if (!envOverride && !store.adminAuth) {
      res.status(400).json({ error: 'Admin password has not been set up yet.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password || !verifyPassword(password, store)) {
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }
    const session = signSessionToken();
    res.json(session);
  });

  app.put('/api/admin/password', authLimiter, requireAdmin, (req: Request, res: Response) => {
    if (getEnvPasscode()) {
      res.status(400).json({
        error: 'Password is managed by the ADMIN_PASSCODE environment secret.',
      });
      return;
    }
    const store = readStore();
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword.trim() : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';

    if (!currentPassword || !verifyPassword(currentPassword, store)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(newPassword, salt);
    store.adminAuth = {
      salt,
      passwordHash,
      claimedAt: new Date().toISOString(),
    };
    writeStore(store);
    const session = signSessionToken();
    res.json(session);
  });

  // Admin Detailed Analytics Events & Charts Feed
  app.get('/api/admin/analytics/summary', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    const active = getActiveProducts(store.products);
    const daysMap = new Map<string, DailyMetric>();

    const today = new Date();
    for (let i = 29; i >= 0; i -= 1) {
      const d = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
      const key = getUtcDateKey(d);
      daysMap.set(key, {
        date: key,
        views: 0,
        detailVisits: 0,
        instagramClicks: 0,
        shoppingClicks: 0,
      });
    }

    for (const p of active) {
      for (const m of p.dailyMetrics || []) {
        const slot = daysMap.get(m.date);
        if (slot) {
          slot.views += m.views || 0;
          slot.detailVisits += m.detailVisits || 0;
          slot.instagramClicks += m.instagramClicks || 0;
          slot.shoppingClicks += m.shoppingClicks || 0;
        }
      }
    }

    res.json({
      dailySeries30d: Array.from(daysMap.values()),
      recentEvents: (store.analyticsEvents || []).slice(0, 60),
    });
  });

  app.post('/api/admin/analytics/reset', requireAdmin, (req: Request, res: Response) => {
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
    if (productId && !ID_REGEX.test(productId)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const store = readStore();
    store.products = store.products.map((p) => {
      if (!productId || p.id === productId) {
        return {
          ...p,
          views: 0,
          detailVisits: 0,
          instagramClicks: 0,
          buyClicks: 0,
          dailyMetrics: [],
        };
      }
      return p;
    });
    if (!productId) {
      store.analyticsEvents = [];
      if (Array.isArray(store.ads)) {
        store.ads = store.ads.map((a) => ({ ...a, impressions: 0, clicks: 0 }));
      }
    }
    writeStore(store);
    res.json({ store: toPublicStore(store) });
  });

  // Protected Image Upload (base64 data URL from admin file picker)
  app.post('/api/admin/upload', requireAdmin, (req: Request, res: Response) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const match = /^data:(image\/(png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Invalid image format. Upload PNG, JPG, WEBP, or GIF.' });
      return;
    }
    const rawExt = match[2] === 'jpeg' ? 'jpg' : match[2];
    const buffer = Buffer.from(match[3], 'base64');
    if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Image file must be under 2 MB.' });
      return;
    }
    const filename = `${crypto.randomUUID()}.${rawExt}`;
    const dest = path.resolve(UPLOADS_DIR, filename);
    if (!dest.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }
    fs.writeFileSync(dest, buffer);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  function sanitizeExtraLinks(raw: unknown): ProductLinkItem[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .slice(0, 6)
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object' && isSafeUrl((item as Record<string, unknown>).url, false)
      )
      .map((item) => {
        const url = sanitizeText(item.url, 2048);
        const type = VALID_LINK_TYPES.includes(item.type as ShoppingLinkType)
          ? (item.type as ShoppingLinkType)
          : detectShoppingLinkType(url);
        const label = sanitizeText(item.label, 40) || 'Shop Now';
        return { type, label, url };
      });
  }

  // Protected Product CRUD
  app.post('/api/admin/products', requireAdmin, (req: Request, res: Response) => {
    const body = req.body || {};
    const title = sanitizeText(body.title, 140);
    const reelCode = sanitizeText(body.reelCode, 16).replace(/^#/, '');
    const priceInr = Number(body.priceInr);
    const originalPriceInr = body.originalPriceInr ? Number(body.originalPriceInr) : undefined;
    const categoryId = sanitizeText(body.categoryId, 64);
    const brand = sanitizeText(body.brand, 60) || 'Sofriday Picks';
    const countryCodeRaw = sanitizeText(body.countryCode, 10).toUpperCase();
    const countryCode = COUNTRY_CODE_REGEX.test(countryCodeRaw) ? countryCodeRaw : 'IN';
    const currency: CurrencyCode = VALID_CURRENCIES.includes(body.currency) ? body.currency : 'INR';
    const imageUrl = sanitizeText(body.imageUrl, 2048);
    const galleryUrls = Array.isArray(body.galleryUrls)
      ? body.galleryUrls
          .filter((u: unknown): u is string => isSafeUrl(u, true))
          .map((u: string) => sanitizeText(u, 2048))
          .slice(0, 6)
      : [];
    const highlightTag = sanitizeText(body.highlightTag, 48) || 'Trending on Reels';
    const description = sanitizeText(body.description, 2500);
    const destinationUrl = sanitizeText(body.destinationUrl, 2048);
    const instagramPostUrl = sanitizeText(body.instagramPostUrl, 2048);
    const reelUrl = sanitizeText(body.reelUrl, 2048);
    const shoppingLinkType: ShoppingLinkType = VALID_LINK_TYPES.includes(body.shoppingLinkType)
      ? body.shoppingLinkType
      : detectShoppingLinkType(destinationUrl);
    const extraLinks = sanitizeExtraLinks(body.extraLinks);
    const ctaLabel: CtaLabel =
      body.ctaLabel === 'Check Deal'
        ? 'Check Deal'
        : body.ctaLabel === 'Shop Now'
          ? 'Shop Now'
          : 'Buy Now';
    const specs = Array.isArray(body.specs)
      ? body.specs.map((s: unknown) => sanitizeText(s, 140)).filter(Boolean).slice(0, 10)
      : [];
    const status: ProductStatus = body.status === 'draft' ? 'draft' : 'active';
    const listingDuration: ListingDurationOption = VALID_DURATIONS.includes(body.listingDuration)
      ? body.listingDuration
      : '1_year';
    const customDurationDays =
      listingDuration === 'custom' && Number.isFinite(Number(body.customDurationDays))
        ? Math.min(365, Math.max(1, Math.round(Number(body.customDurationDays))))
        : undefined;

    if (!title || !Number.isFinite(priceInr) || priceInr <= 0) {
      res.status(400).json({ error: 'Valid product title and positive price are required.' });
      return;
    }
    if (!isSafeUrl(imageUrl, true)) {
      res.status(400).json({ error: 'Valid image URL or uploaded image is required.' });
      return;
    }
    if (!isSafeUrl(destinationUrl, false)) {
      res.status(400).json({ error: 'Valid http/https destination Shopping URL is required.' });
      return;
    }
    if (reelUrl && !isSafeUrl(reelUrl, false)) {
      res.status(400).json({ error: 'Instagram Reel / Video URL must start with http:// or https://.' });
      return;
    }
    if (instagramPostUrl && !isSafeUrl(instagramPostUrl, false)) {
      res.status(400).json({ error: 'Instagram Post URL must start with http:// or https://.' });
      return;
    }

    const store = readStore();
    const validCategory = store.categories.some((c) => c.id === categoryId && !c.isAllCategory);
    if (!validCategory) {
      res.status(400).json({ error: 'Please select a valid category.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const usedSlugs = new Set(store.products.map((p) => p.slug || slugify(p.title)));
    const slug = makeUniqueSlug(sanitizeText(body.slug, 80) || title, usedSlugs);
    const autoCode = String(getActiveProducts(store.products).length + 1).padStart(2, '0');
    const expiresAt = computeExpirationIso(nowIso, listingDuration, customDurationDays);

    const newProduct: Product = {
      id: `prod-${crypto.randomUUID().slice(0, 8)}`,
      slug,
      reelCode: reelCode || autoCode,
      title,
      priceInr: currency === 'INR' ? Math.round(priceInr) : Number(priceInr.toFixed(2)),
      currency,
      originalPriceInr:
        originalPriceInr && Number.isFinite(originalPriceInr) && originalPriceInr > priceInr
          ? currency === 'INR'
            ? Math.round(originalPriceInr)
            : Number(originalPriceInr.toFixed(2))
          : undefined,
      categoryId,
      brand,
      countryCode,
      imageUrl,
      galleryUrls,
      highlightTag,
      description,
      specs,
      instagramPostUrl: instagramPostUrl || undefined,
      reelUrl: reelUrl || undefined,
      destinationUrl,
      shoppingLinkType,
      extraLinks,
      ctaLabel,
      status,
      isViral: Boolean(body.isViral),
      viralOverride: body.isViral
        ? 'approved'
        : body.viralOverride === 'excluded'
          ? 'excluded'
          : 'auto',
      isLatest: body.isLatest !== undefined ? Boolean(body.isLatest) : true,
      latestOverride: body.latestOverride === 'excluded' ? 'excluded' : 'auto',
      isTop: Boolean(body.isTop),
      topOverride: body.isTop ? 'promoted' : body.topOverride === 'excluded' ? 'excluded' : 'auto',
      isTrending: Boolean(body.isTrending),
      isFeatured: Boolean(body.isFeatured),
      isPinned: Boolean(body.isPinned),
      isVisible: status === 'draft' ? false : body.isVisible !== undefined ? Boolean(body.isVisible) : true,
      isArchived: false,
      listingDuration,
      customDurationDays,
      expiresAt,
      publishedAt: nowIso,
      seoTitle: sanitizeText(body.seoTitle, 120) || undefined,
      seoDescription: sanitizeText(body.seoDescription, 240) || undefined,
      views: 0,
      detailVisits: 0,
      instagramClicks: 0,
      buyClicks: 0,
      dailyMetrics: [],
      createdAt: nowIso,
    };

    store.products = sortProductsByCreatedAtDesc([newProduct, ...store.products]);
    writeStore(store);
    res.status(201).json({ product: newProduct, store: toPublicStore(store) });
  });

  app.put('/api/admin/products/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const store = readStore();
    const index = store.products.findIndex((p) => p.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const existing = store.products[index];
    const body = req.body || {};

    const title = body.title !== undefined ? sanitizeText(body.title, 140) : existing.title;
    const reelCode =
      body.reelCode !== undefined
        ? sanitizeText(body.reelCode, 16).replace(/^#/, '')
        : existing.reelCode;
    const currency: CurrencyCode =
      body.currency !== undefined && VALID_CURRENCIES.includes(body.currency)
        ? body.currency
        : existing.currency || 'INR';
    const priceInr = body.priceInr !== undefined ? Number(body.priceInr) : existing.priceInr;
    const originalPriceInr =
      body.originalPriceInr === null || body.originalPriceInr === ''
        ? undefined
        : body.originalPriceInr !== undefined
          ? Number(body.originalPriceInr)
          : existing.originalPriceInr;
    const categoryId =
      body.categoryId !== undefined ? sanitizeText(body.categoryId, 64) : existing.categoryId;
    const brand = body.brand !== undefined ? sanitizeText(body.brand, 60) : existing.brand || 'Sofriday Picks';
    const countryRaw =
      body.countryCode !== undefined
        ? sanitizeText(body.countryCode, 10).toUpperCase()
        : existing.countryCode || 'IN';
    const countryCode = COUNTRY_CODE_REGEX.test(countryRaw) ? countryRaw : 'IN';
    const imageUrl = body.imageUrl !== undefined ? sanitizeText(body.imageUrl, 2048) : existing.imageUrl;
    const galleryUrls =
      body.galleryUrls !== undefined && Array.isArray(body.galleryUrls)
        ? body.galleryUrls
            .filter((u: unknown): u is string => isSafeUrl(u, true))
            .map((u: string) => sanitizeText(u, 2048))
            .slice(0, 6)
        : existing.galleryUrls || [];
    const highlightTag =
      body.highlightTag !== undefined ? sanitizeText(body.highlightTag, 48) : existing.highlightTag;
    const description =
      body.description !== undefined ? sanitizeText(body.description, 2500) : existing.description;
    const destinationUrl =
      body.destinationUrl !== undefined
        ? sanitizeText(body.destinationUrl, 2048)
        : existing.destinationUrl;
    const instagramPostUrl =
      body.instagramPostUrl !== undefined
        ? sanitizeText(body.instagramPostUrl, 2048)
        : existing.instagramPostUrl || '';
    const reelUrl =
      body.reelUrl !== undefined ? sanitizeText(body.reelUrl, 2048) : existing.reelUrl || '';
    const shoppingLinkType: ShoppingLinkType =
      body.shoppingLinkType !== undefined && VALID_LINK_TYPES.includes(body.shoppingLinkType)
        ? body.shoppingLinkType
        : detectShoppingLinkType(destinationUrl);
    const extraLinks =
      body.extraLinks !== undefined ? sanitizeExtraLinks(body.extraLinks) : existing.extraLinks || [];
    const ctaLabel: CtaLabel =
      body.ctaLabel !== undefined
        ? body.ctaLabel === 'Check Deal'
          ? 'Check Deal'
          : body.ctaLabel === 'Shop Now'
            ? 'Shop Now'
            : 'Buy Now'
        : existing.ctaLabel;
    const specs =
      body.specs !== undefined && Array.isArray(body.specs)
        ? body.specs.map((s: unknown) => sanitizeText(s, 140)).filter(Boolean).slice(0, 10)
        : existing.specs;

    if (!title || !Number.isFinite(priceInr) || priceInr <= 0) {
      res.status(400).json({ error: 'Valid product title and positive price are required.' });
      return;
    }
    if (!isSafeUrl(imageUrl, true)) {
      res.status(400).json({ error: 'Valid image URL or uploaded image is required.' });
      return;
    }
    if (!isSafeUrl(destinationUrl, false)) {
      res.status(400).json({ error: 'Valid http/https destination Shopping URL is required.' });
      return;
    }
    if (reelUrl && !isSafeUrl(reelUrl, false)) {
      res.status(400).json({ error: 'Instagram Reel / Video URL must start with http:// or https://.' });
      return;
    }
    if (instagramPostUrl && !isSafeUrl(instagramPostUrl, false)) {
      res.status(400).json({ error: 'Instagram Post URL must start with http:// or https://.' });
      return;
    }

    const usedSlugs = new Set(
      store.products.filter((p) => p.id !== id).map((p) => p.slug || slugify(p.title))
    );
    const slug =
      body.slug !== undefined && sanitizeText(body.slug, 80)
        ? makeUniqueSlug(sanitizeText(body.slug, 80), usedSlugs)
        : existing.slug || makeUniqueSlug(title, usedSlugs);

    const listingDuration: ListingDurationOption =
      body.listingDuration !== undefined && VALID_DURATIONS.includes(body.listingDuration)
        ? body.listingDuration
        : existing.listingDuration || '1_year';
    const customDurationDays =
      listingDuration === 'custom'
        ? Number.isFinite(Number(body.customDurationDays))
          ? Math.min(365, Math.max(1, Math.round(Number(body.customDurationDays))))
          : existing.customDurationDays || 30
        : undefined;

    const anchorIso = existing.createdAt || new Date().toISOString();
    const shouldRecomputeExpiry =
      body.listingDuration !== undefined || body.customDurationDays !== undefined;
    const expiresAt = shouldRecomputeExpiry
      ? computeExpirationIso(anchorIso, listingDuration, customDurationDays)
      : existing.expiresAt;

    const status: ProductStatus = existing.isArchived
      ? 'archived'
      : body.status === 'draft'
        ? 'draft'
        : body.status === 'active'
          ? 'active'
          : existing.status || 'active';

    const nextIsViral = body.isViral !== undefined ? Boolean(body.isViral) : Boolean(existing.isViral);
    const nextViralOverride =
      body.viralOverride !== undefined
        ? body.viralOverride
        : body.isViral === true
          ? 'approved'
          : body.isViral === false
            ? 'excluded'
            : existing.viralOverride || 'auto';

    const nextIsTop = body.isTop !== undefined ? Boolean(body.isTop) : Boolean(existing.isTop);
    const nextTopOverride =
      body.topOverride !== undefined
        ? body.topOverride
        : body.isTop === true
          ? 'promoted'
          : body.isTop === false
            ? 'excluded'
            : existing.topOverride || 'auto';

    const nextIsLatest =
      body.isLatest !== undefined ? Boolean(body.isLatest) : Boolean(existing.isLatest);
    const nextLatestOverride =
      body.latestOverride !== undefined
        ? body.latestOverride
        : body.isLatest === true
          ? 'included'
          : body.isLatest === false
            ? 'excluded'
            : existing.latestOverride || 'auto';

    const updated: Product = {
      ...existing,
      slug,
      reelCode: reelCode || undefined,
      title,
      priceInr: currency === 'INR' ? Math.round(priceInr) : Number(priceInr.toFixed(2)),
      currency,
      originalPriceInr:
        originalPriceInr && Number.isFinite(originalPriceInr) && originalPriceInr > priceInr
          ? currency === 'INR'
            ? Math.round(originalPriceInr)
            : Number(originalPriceInr.toFixed(2))
          : undefined,
      categoryId,
      brand,
      countryCode,
      imageUrl,
      galleryUrls,
      highlightTag: highlightTag || 'Trending on Reels',
      description,
      specs,
      instagramPostUrl: instagramPostUrl || undefined,
      reelUrl: reelUrl || undefined,
      destinationUrl,
      shoppingLinkType,
      extraLinks,
      ctaLabel,
      status,
      isViral: nextIsViral,
      viralOverride: nextViralOverride,
      isLatest: nextIsLatest,
      latestOverride: nextLatestOverride,
      isTop: nextIsTop,
      topOverride: nextTopOverride,
      isTrending: body.isTrending !== undefined ? Boolean(body.isTrending) : existing.isTrending,
      isFeatured: body.isFeatured !== undefined ? Boolean(body.isFeatured) : Boolean(existing.isFeatured),
      isPinned: body.isPinned !== undefined ? Boolean(body.isPinned) : existing.isPinned,
      isVisible:
        status === 'draft'
          ? false
          : body.isVisible !== undefined
            ? Boolean(body.isVisible)
            : existing.isVisible !== false,
      isArchived: Boolean(existing.isArchived),
      listingDuration,
      customDurationDays,
      expiresAt,
      archivedAt: existing.archivedAt,
      restoredAt: existing.restoredAt,
      publishedAt: existing.publishedAt || existing.createdAt,
      seoTitle: body.seoTitle !== undefined ? sanitizeText(body.seoTitle, 120) || undefined : existing.seoTitle,
      seoDescription:
        body.seoDescription !== undefined
          ? sanitizeText(body.seoDescription, 240) || undefined
          : existing.seoDescription,
      createdAt: existing.createdAt || new Date().toISOString(),
    };

    store.products[index] = updated;
    store.products = sortProductsByCreatedAtDesc(store.products);
    writeStore(store);
    res.json({ product: updated, store: toPublicStore(store) });
  });

  // Soft-delete / move active product to Deleted / Archive
  app.delete('/api/admin/products/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const store = readStore();
    const index = store.products.findIndex((p) => p.id === id && !p.isArchived);
    if (index === -1) {
      res.status(404).json({ error: 'Active product not found.' });
      return;
    }
    store.products[index] = {
      ...store.products[index],
      isArchived: true,
      status: 'archived',
      archivedAt: new Date().toISOString(),
    };
    writeStore(store);
    res.json({
      store: toPublicStore(store),
      archivedProducts: getArchivedProducts(store.products),
    });
  });

  // Protected Bulk Product Actions
  app.post('/api/admin/products/bulk', requireAdmin, (req: Request, res: Response) => {
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = new Set(
      rawIds.filter((x: unknown): x is string => typeof x === 'string' && ID_REGEX.test(x))
    );
    const action = typeof req.body?.action === 'string' ? req.body.action : '';

    if (ids.size === 0) {
      res.status(400).json({ error: 'Select at least one product.' });
      return;
    }

    const store = readStore();
    const nowIso = new Date().toISOString();
    if (action === 'delete') {
      store.products = store.products.map((p) =>
        ids.has(p.id) && !p.isArchived
          ? { ...p, isArchived: true, status: 'archived', archivedAt: nowIso }
          : p
      );
    } else if (action === 'publish') {
      store.products = store.products.map((p) =>
        ids.has(p.id) && !p.isArchived ? { ...p, isVisible: true, status: 'active' } : p
      );
    } else if (action === 'hide') {
      store.products = store.products.map((p) =>
        ids.has(p.id) && !p.isArchived ? { ...p, isVisible: false } : p
      );
    } else if (action === 'trending') {
      store.products = store.products.map((p) =>
        ids.has(p.id) && !p.isArchived ? { ...p, isTrending: true } : p
      );
    } else if (action === 'untrending') {
      store.products = store.products.map((p) =>
        ids.has(p.id) && !p.isArchived ? { ...p, isTrending: false } : p
      );
    } else if (action === 'viral') {
      store.products = store.products.map((p) =>
        ids.has(p.id) && !p.isArchived ? { ...p, isViral: true, viralOverride: 'approved' } : p
      );
    } else if (action === 'top') {
      store.products = store.products.map((p) =>
        ids.has(p.id) && !p.isArchived ? { ...p, isTop: true, topOverride: 'promoted' } : p
      );
    } else if (action === 'featured') {
      store.products = store.products.map((p) =>
        ids.has(p.id) && !p.isArchived ? { ...p, isFeatured: true } : p
      );
    } else if (action === 'moveCategory') {
      const categoryId = sanitizeText(req.body?.categoryId, 64);
      const validCat = store.categories.some((c) => c.id === categoryId && !c.isAllCategory);
      if (!validCat) {
        res.status(400).json({ error: 'Please select a valid target category.' });
        return;
      }
      store.products = store.products.map((p) =>
        ids.has(p.id) && !p.isArchived ? { ...p, categoryId } : p
      );
    } else {
      res.status(400).json({ error: 'Unsupported bulk action.' });
      return;
    }

    writeStore(store);
    res.json({
      store: toPublicStore(store),
      archivedProducts: getArchivedProducts(store.products),
    });
  });

  // Protected Catalog Reset / Clear Actions (never deletes archived items unintentionally)
  app.post('/api/admin/catalog/action', requireAdmin, (req: Request, res: Response) => {
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const store = readStore();
    const archivedOnly = store.products.filter((p) => Boolean(p.isArchived));

    if (action === 'clearProducts') {
      const nowIso = new Date().toISOString();
      const newlyArchived = store.products
        .filter((p) => !p.isArchived)
        .map((p) => ({ ...p, isArchived: true, status: 'archived' as const, archivedAt: nowIso }));
      store.products = [...newlyArchived, ...archivedOnly];
    } else if (action === 'restoreDefaults') {
      const defaultProducts = structuredClone(DEFAULT_STORE_DATA.products).map((p) => ({
        ...p,
        isArchived: false,
      }));
      store.products = sortProductsByCreatedAtDesc([...defaultProducts, ...archivedOnly]);
      store.categories = structuredClone(DEFAULT_STORE_DATA.categories);
      store.brands = structuredClone(DEFAULT_BRANDS);
      store.countries = structuredClone(DEFAULT_COUNTRIES);
    } else {
      res.status(400).json({ error: 'Invalid catalog action.' });
      return;
    }

    writeStore(store);
    res.json({
      store: toPublicStore(store),
      archivedProducts: getArchivedProducts(store.products),
    });
  });

  // Protected Deleted / Archive Routes
  app.get('/api/admin/archive', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    const archivedProducts = getArchivedProducts(store.products);
    res.json({ archivedProducts, archivedCount: archivedProducts.length });
  });

  app.post('/api/admin/archive/run', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    const archivedNow = runArchiveSweep(store);
    if (archivedNow > 0) {
      writeStore(store);
    }
    const archivedProducts = getArchivedProducts(store.products);
    res.json({
      archivedNow,
      store: toPublicStore(store),
      archivedProducts,
    });
  });

  app.post('/api/admin/archive/:id/restore', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const store = readStore();
    const index = store.products.findIndex((p) => p.id === id && Boolean(p.isArchived));
    if (index === -1) {
      res.status(404).json({ error: 'Archived product not found.' });
      return;
    }
    const existing = store.products[index];
    const nowIso = new Date().toISOString();
    const restored: Product = {
      ...existing,
      isArchived: false,
      status: 'active',
      archivedAt: undefined,
      restoredAt: nowIso,
      expiresAt: computeExpirationIso(
        nowIso,
        existing.listingDuration || '1_year',
        existing.customDurationDays
      ),
      isVisible: true,
    };
    store.products[index] = restored;
    store.products = sortProductsByCreatedAtDesc(store.products);
    writeStore(store);
    res.json({
      product: restored,
      store: toPublicStore(store),
      archivedProducts: getArchivedProducts(store.products),
    });
  });

  app.delete('/api/admin/archive/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const store = readStore();
    const target = store.products.find((p) => p.id === id && Boolean(p.isArchived));
    if (!target) {
      res.status(404).json({ error: 'Archived product not found.' });
      return;
    }
    store.products = store.products.filter((p) => !(p.id === id && Boolean(p.isArchived)));
    writeStore(store);
    res.json({
      store: toPublicStore(store),
      archivedProducts: getArchivedProducts(store.products),
    });
  });

  app.delete('/api/admin/archive', requireAdmin, (req: Request, res: Response) => {
    if (req.body?.confirm !== true) {
      res.status(400).json({
        error: 'Explicit confirmation is required before permanently deleting all archived products.',
      });
      return;
    }
    const store = readStore();
    const archivedCount = store.products.filter((p) => Boolean(p.isArchived)).length;
    store.products = store.products.filter((p) => !p.isArchived);
    writeStore(store);
    res.json({
      deletedCount: archivedCount,
      store: toPublicStore(store),
      archivedProducts: [],
    });
  });

  // Protected Image & Video Ads CRUD
  app.post('/api/admin/ads', requireAdmin, (req: Request, res: Response) => {
    const body = req.body || {};
    const title = sanitizeText(body.title, 120);
    const subtitle = sanitizeText(body.subtitle, 220);
    const type: AdType = body.type === 'video' ? 'video' : 'image';
    const mediaUrl = sanitizeText(body.mediaUrl, 2048);
    const posterUrl = sanitizeText(body.posterUrl, 2048);
    const targetUrl = sanitizeText(body.targetUrl, 2048);
    const ctaLabel = sanitizeText(body.ctaLabel, 32) || 'Shop Now';
    const placement: AdPlacement =
      body.placement === 'in_grid' || body.placement === 'bottom_banner'
        ? body.placement
        : 'top_banner';

    if (!title) {
      res.status(400).json({ error: 'Ad title is required.' });
      return;
    }
    if (!isSafeUrl(mediaUrl, true)) {
      res.status(400).json({ error: 'Valid image/video URL or uploaded media is required.' });
      return;
    }
    if (posterUrl && !isSafeUrl(posterUrl, true)) {
      res.status(400).json({ error: 'Poster thumbnail URL must be valid.' });
      return;
    }
    if (targetUrl && !isSafeUrl(targetUrl, false)) {
      res.status(400).json({ error: 'Click link URL must start with http:// or https://.' });
      return;
    }

    const store = readStore();
    const newAd: AdItem = {
      id: `ad-${crypto.randomUUID().slice(0, 8)}`,
      title,
      subtitle: subtitle || undefined,
      type,
      mediaUrl,
      posterUrl: posterUrl || undefined,
      targetUrl: targetUrl || undefined,
      ctaLabel,
      placement,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      autoplayVideo: type === 'video' ? Boolean(body.autoplayVideo ?? true) : undefined,
      impressions: 0,
      clicks: 0,
      createdAt: new Date().toISOString(),
    };

    const existingAds = Array.isArray(store.ads) ? store.ads : [];
    store.ads = [newAd, ...existingAds];
    writeStore(store);
    res.status(201).json({ ad: newAd, store: toPublicStore(store) });
  });

  app.put('/api/admin/ads/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid ad ID.' });
      return;
    }
    const store = readStore();
    const existingAds = Array.isArray(store.ads) ? store.ads : [];
    const index = existingAds.findIndex((a) => a.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Ad not found.' });
      return;
    }

    const existing = existingAds[index];
    const body = req.body || {};
    const title = body.title !== undefined ? sanitizeText(body.title, 120) : existing.title;
    const subtitle =
      body.subtitle !== undefined ? sanitizeText(body.subtitle, 220) : existing.subtitle || '';
    const type: AdType =
      body.type !== undefined ? (body.type === 'video' ? 'video' : 'image') : existing.type;
    const mediaUrl =
      body.mediaUrl !== undefined ? sanitizeText(body.mediaUrl, 2048) : existing.mediaUrl;
    const posterUrl =
      body.posterUrl !== undefined ? sanitizeText(body.posterUrl, 2048) : existing.posterUrl || '';
    const targetUrl =
      body.targetUrl !== undefined ? sanitizeText(body.targetUrl, 2048) : existing.targetUrl || '';
    const ctaLabel =
      body.ctaLabel !== undefined ? sanitizeText(body.ctaLabel, 32) || 'Shop Now' : existing.ctaLabel;
    const placement: AdPlacement =
      body.placement !== undefined
        ? body.placement === 'in_grid' || body.placement === 'bottom_banner'
          ? body.placement
          : 'top_banner'
        : existing.placement;

    if (!title) {
      res.status(400).json({ error: 'Ad title is required.' });
      return;
    }
    if (!isSafeUrl(mediaUrl, true)) {
      res.status(400).json({ error: 'Valid image/video URL or uploaded media is required.' });
      return;
    }
    if (posterUrl && !isSafeUrl(posterUrl, true)) {
      res.status(400).json({ error: 'Poster thumbnail URL must be valid.' });
      return;
    }
    if (targetUrl && !isSafeUrl(targetUrl, false)) {
      res.status(400).json({ error: 'Click link URL must start with http:// or https://.' });
      return;
    }

    const updated: AdItem = {
      ...existing,
      title,
      subtitle: subtitle || undefined,
      type,
      mediaUrl,
      posterUrl: posterUrl || undefined,
      targetUrl: targetUrl || undefined,
      ctaLabel,
      placement,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
      autoplayVideo:
        type === 'video'
          ? body.autoplayVideo !== undefined
            ? Boolean(body.autoplayVideo)
            : Boolean(existing.autoplayVideo ?? true)
          : undefined,
    };

    existingAds[index] = updated;
    store.ads = existingAds;
    writeStore(store);
    res.json({ ad: updated, store: toPublicStore(store) });
  });

  app.delete('/api/admin/ads/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid ad ID.' });
      return;
    }
    const store = readStore();
    const existingAds = Array.isArray(store.ads) ? store.ads : [];
    const nextAds = existingAds.filter((a) => a.id !== id);
    if (nextAds.length === existingAds.length) {
      res.status(404).json({ error: 'Ad not found.' });
      return;
    }
    store.ads = nextAds;
    writeStore(store);
    res.json({ store: toPublicStore(store) });
  });

  // Protected Category CRUD + Reordering
  app.put('/api/admin/categories', requireAdmin, (req: Request, res: Response) => {
    const list = req.body?.categories;
    if (!Array.isArray(list) || list.length === 0 || list.length > 30) {
      res.status(400).json({ error: 'Categories must be a non-empty list (max 30).' });
      return;
    }
    const normalized: Category[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const name = sanitizeText(item?.name, 48);
      if (!name) {
        res.status(400).json({ error: 'Every category must have a name.' });
        return;
      }
      const rawId = sanitizeText(item?.id, 64);
      const id = rawId && ID_REGEX.test(rawId) ? rawId : `cat-${crypto.randomUUID().slice(0, 6)}`;
      normalized.push({
        id,
        name,
        slug: slugify(name),
        order: i,
        visible: item?.isAllCategory ? true : Boolean(item?.visible ?? true),
        isAllCategory: Boolean(item?.isAllCategory),
      });
    }
    const store = readStore();
    store.categories = normalized;
    writeStore(store);
    res.json({ store: toPublicStore(store) });
  });

  // Protected Brands CRUD
  app.put('/api/admin/brands', requireAdmin, (req: Request, res: Response) => {
    const list = req.body?.brands;
    if (!Array.isArray(list) || list.length > 80) {
      res.status(400).json({ error: 'Brands list is invalid (max 80).' });
      return;
    }
    const normalized: BrandItem[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const name = sanitizeText(item?.name, 60);
      if (!name) {
        res.status(400).json({ error: 'Every brand must have a name.' });
        return;
      }
      const rawId = sanitizeText(item?.id, 64);
      const id = rawId && ID_REGEX.test(rawId) ? rawId : `brand-${crypto.randomUUID().slice(0, 6)}`;
      normalized.push({
        id,
        name,
        slug: slugify(name),
        visible: Boolean(item?.visible ?? true),
      });
    }
    const store = readStore();
    store.brands = normalized;
    writeStore(store);
    res.json({ store: toPublicStore(store) });
  });

  // Protected Countries CRUD
  app.put('/api/admin/countries', requireAdmin, (req: Request, res: Response) => {
    const list = req.body?.countries;
    if (!Array.isArray(list) || list.length === 0 || list.length > 60) {
      res.status(400).json({ error: 'Countries must be a non-empty list (max 60).' });
      return;
    }
    const normalized: CountryItem[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const name = sanitizeText(item?.name, 60);
      const code = sanitizeText(item?.code, 10).toUpperCase();
      if (!name || !COUNTRY_CODE_REGEX.test(code)) {
        res.status(400).json({ error: 'Each country requires a valid name and uppercase code (e.g. IN, US).' });
        return;
      }
      const currency: CurrencyCode = VALID_CURRENCIES.includes(item?.currency)
        ? item.currency
        : 'USD';
      normalized.push({
        code,
        name,
        currency,
        visible: Boolean(item?.visible ?? true),
      });
    }
    const store = readStore();
    store.countries = normalized;
    writeStore(store);
    res.json({ store: toPublicStore(store) });
  });

  // Protected Branding, Banner & SEO Settings
  app.put('/api/admin/settings', requireAdmin, (req: Request, res: Response) => {
    const body = req.body || {};
    const store = readStore();
    const curr = store.settings;

    const logoUrl = body.logoUrl !== undefined ? sanitizeText(body.logoUrl, 2048) : curr.logoUrl;
    if (logoUrl && !isSafeUrl(logoUrl, true)) {
      res.status(400).json({ error: 'Logo URL must be a valid http/https URL or uploaded path.' });
      return;
    }

    const instagramUrl =
      body.instagramUrl !== undefined ? sanitizeText(body.instagramUrl, 2048) : curr.instagramUrl;
    if (instagramUrl && !isSafeUrl(instagramUrl, false)) {
      res.status(400).json({ error: 'Instagram URL must start with http:// or https://.' });
      return;
    }

    const whatsappUrl =
      body.whatsappUrl !== undefined ? sanitizeText(body.whatsappUrl, 2048) : curr.whatsappUrl;
    if (whatsappUrl && !isSafeUrl(whatsappUrl, false)) {
      res.status(400).json({ error: 'WhatsApp URL must start with http:// or https://.' });
      return;
    }

    const canonicalBaseUrl =
      body.canonicalBaseUrl !== undefined
        ? sanitizeText(body.canonicalBaseUrl, 256)
        : curr.canonicalBaseUrl || '';
    if (canonicalBaseUrl && !isSafeUrl(canonicalBaseUrl, false)) {
      res.status(400).json({ error: 'Canonical base URL must start with http:// or https://.' });
      return;
    }

    const gradientFrom =
      typeof body.bannerGradientFrom === 'string' && HEX_COLOR_REGEX.test(body.bannerGradientFrom)
        ? body.bannerGradientFrom
        : curr.bannerGradientFrom;
    const gradientTo =
      typeof body.bannerGradientTo === 'string' && HEX_COLOR_REGEX.test(body.bannerGradientTo)
        ? body.bannerGradientTo
        : curr.bannerGradientTo;

    const budgetRaw = Number(body.budgetFilterMaxInr);
    const budgetFilterMaxInr =
      body.budgetFilterMaxInr !== undefined && Number.isFinite(budgetRaw) && budgetRaw >= 100
        ? Math.min(1000000, Math.round(budgetRaw))
        : curr.budgetFilterMaxInr || 1500;

    const defaultLocale: SupportedLocale = VALID_LOCALES.includes(body.defaultLocale)
      ? body.defaultLocale
      : curr.defaultLocale || 'en';

    const updatedSettings: SiteSettings = {
      brandName: sanitizeText(body.brandName, 40) || curr.brandName,
      logoUrl,
      instagramHandle:
        body.instagramHandle !== undefined
          ? sanitizeText(body.instagramHandle, 40)
          : curr.instagramHandle || '',
      heroTitlePrefix: sanitizeText(body.heroTitlePrefix, 60) || curr.heroTitlePrefix,
      heroTitleHighlight: sanitizeText(body.heroTitleHighlight, 30) || curr.heroTitleHighlight,
      heroSubtitle: sanitizeText(body.heroSubtitle, 220) || curr.heroSubtitle,
      heroLeftBadge:
        body.heroLeftBadge !== undefined
          ? sanitizeText(body.heroLeftBadge, 32)
          : curr.heroLeftBadge || '48.2K Likes',
      heroRightBadge:
        body.heroRightBadge !== undefined
          ? sanitizeText(body.heroRightBadge, 32)
          : curr.heroRightBadge || '100% Trending',
      showHeroBadges:
        body.showHeroBadges !== undefined ? Boolean(body.showHeroBadges) : curr.showHeroBadges !== false,
      latestSectionTitle:
        sanitizeText(body.latestSectionTitle, 48) || curr.latestSectionTitle || 'Latest Gadgets',
      budgetFilterMaxInr,
      showQuickFilters:
        body.showQuickFilters !== undefined
          ? Boolean(body.showQuickFilters)
          : curr.showQuickFilters !== false,
      bannerGradientFrom: gradientFrom,
      bannerGradientTo: gradientTo,
      instagramUrl,
      whatsappUrl,
      whatsappLabel: sanitizeText(body.whatsappLabel, 32) || curr.whatsappLabel || 'WhatsApp Help',
      footerTagline:
        body.footerTagline !== undefined
          ? sanitizeText(body.footerTagline, 120)
          : curr.footerTagline || 'Global Instagram viral product discovery & verified shopping links.',
      searchPlaceholderHeader:
        sanitizeText(body.searchPlaceholderHeader, 60) || curr.searchPlaceholderHeader,
      searchPlaceholderHero:
        sanitizeText(body.searchPlaceholderHero, 60) || curr.searchPlaceholderHero,
      maintenanceMode:
        body.maintenanceMode !== undefined ? Boolean(body.maintenanceMode) : Boolean(curr.maintenanceMode),
      maintenanceMessage:
        body.maintenanceMessage !== undefined
          ? sanitizeText(body.maintenanceMessage, 220)
          : curr.maintenanceMessage || 'We are updating new viral gadget deals. Back shortly!',
      seoMetaTitle:
        body.seoMetaTitle !== undefined
          ? sanitizeText(body.seoMetaTitle, 120)
          : curr.seoMetaTitle,
      seoMetaDescription:
        body.seoMetaDescription !== undefined
          ? sanitizeText(body.seoMetaDescription, 240)
          : curr.seoMetaDescription,
      canonicalBaseUrl,
      allowSearchIndexing:
        body.allowSearchIndexing !== undefined
          ? Boolean(body.allowSearchIndexing)
          : curr.allowSearchIndexing !== false,
      defaultCountry:
        body.defaultCountry !== undefined
          ? sanitizeText(body.defaultCountry, 10).toUpperCase() || 'ALL'
          : curr.defaultCountry || 'ALL',
      defaultLocale,
    };

    store.settings = updatedSettings;
    writeStore(store);
    res.json({ store: toPublicStore(store) });
  });

  // Protected JSON Backup Restore
  app.post('/api/admin/restore', requireAdmin, (req: Request, res: Response) => {
    const incoming = req.body;
    if (
      !incoming ||
      !Array.isArray(incoming.products) ||
      !Array.isArray(incoming.categories) ||
      !incoming.settings
    ) {
      res.status(400).json({ error: 'Invalid backup file format.' });
      return;
    }
    const store = readStore();
    const safeProducts: Product[] = incoming.products
      .slice(0, 500)
      .filter(
        (p: Record<string, unknown>) =>
          typeof p?.title === 'string' &&
          Number.isFinite(Number(p?.priceInr)) &&
          Number(p?.priceInr) > 0 &&
          isSafeUrl(p?.imageUrl, true) &&
          isSafeUrl(p?.destinationUrl, false)
      )
      .map((p: Record<string, unknown>, idx: number) => ({
        id:
          typeof p.id === 'string' && ID_REGEX.test(p.id)
            ? p.id
            : `prod-${crypto.randomUUID().slice(0, 8)}`,
        slug:
          typeof p.slug === 'string' && p.slug.trim()
            ? slugify(p.slug)
            : slugify(String(p.title)),
        reelCode:
          typeof p.reelCode === 'string' && p.reelCode.trim()
            ? sanitizeText(p.reelCode, 16).replace(/^#/, '')
            : String(idx + 1).padStart(2, '0'),
        title: sanitizeText(p.title, 140),
        priceInr: Number(Number(p.priceInr).toFixed(2)),
        currency: VALID_CURRENCIES.includes(p.currency as CurrencyCode)
          ? (p.currency as CurrencyCode)
          : 'INR',
        originalPriceInr:
          p.originalPriceInr && Number(p.originalPriceInr) > Number(p.priceInr)
            ? Number(Number(p.originalPriceInr).toFixed(2))
            : undefined,
        categoryId: sanitizeText(p.categoryId, 64) || 'cat-home',
        brand: sanitizeText(p.brand, 60) || 'Sofriday Picks',
        countryCode: sanitizeText(p.countryCode, 10).toUpperCase() || 'IN',
        imageUrl: sanitizeText(p.imageUrl, 2048),
        galleryUrls: Array.isArray(p.galleryUrls)
          ? p.galleryUrls.filter((u): u is string => isSafeUrl(u, true)).slice(0, 6)
          : [],
        highlightTag: sanitizeText(p.highlightTag, 48) || 'Trending on Reels',
        description: sanitizeText(p.description, 2500),
        specs: Array.isArray(p.specs)
          ? p.specs.map((s: unknown) => sanitizeText(s, 140)).filter(Boolean).slice(0, 10)
          : [],
        instagramPostUrl: isSafeUrl(p.instagramPostUrl, false)
          ? sanitizeText(p.instagramPostUrl, 2048)
          : undefined,
        reelUrl: isSafeUrl(p.reelUrl, false) ? sanitizeText(p.reelUrl, 2048) : undefined,
        destinationUrl: sanitizeText(p.destinationUrl, 2048),
        shoppingLinkType: VALID_LINK_TYPES.includes(p.shoppingLinkType as ShoppingLinkType)
          ? (p.shoppingLinkType as ShoppingLinkType)
          : detectShoppingLinkType(String(p.destinationUrl || '')),
        ctaLabel:
          p.ctaLabel === 'Check Deal'
            ? 'Check Deal'
            : p.ctaLabel === 'Shop Now'
              ? 'Shop Now'
              : 'Buy Now',
        status: p.isArchived ? 'archived' : p.status === 'draft' ? 'draft' : 'active',
        isViral: Boolean(p.isViral),
        viralOverride:
          p.viralOverride === 'approved' || p.viralOverride === 'excluded'
            ? p.viralOverride
            : 'auto',
        isLatest: Boolean(p.isLatest),
        latestOverride:
          p.latestOverride === 'included' || p.latestOverride === 'excluded'
            ? p.latestOverride
            : 'auto',
        isTop: Boolean(p.isTop),
        topOverride:
          p.topOverride === 'promoted' || p.topOverride === 'excluded' ? p.topOverride : 'auto',
        isTrending: Boolean(p.isTrending),
        isFeatured: Boolean(p.isFeatured),
        isPinned: Boolean(p.isPinned),
        isVisible: p.isVisible !== false,
        isArchived: Boolean(p.isArchived),
        listingDuration: VALID_DURATIONS.includes(p.listingDuration as ListingDurationOption)
          ? (p.listingDuration as ListingDurationOption)
          : '1_year',
        archivedAt:
          p.isArchived && typeof p.archivedAt === 'string' && Number.isFinite(Date.parse(p.archivedAt))
            ? p.archivedAt
            : p.isArchived
              ? new Date().toISOString()
              : undefined,
        restoredAt:
          typeof p.restoredAt === 'string' && Number.isFinite(Date.parse(p.restoredAt))
            ? p.restoredAt
            : undefined,
        views: Math.max(0, Math.round(Number(p.views) || 0)),
        detailVisits: Math.max(0, Math.round(Number(p.detailVisits) || 0)),
        instagramClicks: Math.max(0, Math.round(Number(p.instagramClicks) || 0)),
        buyClicks: Math.max(0, Math.round(Number(p.buyClicks) || 0)),
        dailyMetrics: Array.isArray(p.dailyMetrics) ? (p.dailyMetrics as DailyMetric[]).slice(-60) : [],
        createdAt:
          typeof p.createdAt === 'string' && Number.isFinite(Date.parse(p.createdAt))
            ? p.createdAt
            : new Date().toISOString(),
      }));

    const safeCategories: Category[] = incoming.categories
      .slice(0, 30)
      .map((c: Record<string, unknown>, i: number) => {
        const name = sanitizeText(c?.name, 48) || `Category ${i + 1}`;
        const rawId = sanitizeText(c?.id, 64);
        return {
          id: rawId && ID_REGEX.test(rawId) ? rawId : `cat-${crypto.randomUUID().slice(0, 6)}`,
          name,
          slug: slugify(name),
          order: i,
          visible: c?.isAllCategory ? true : Boolean(c?.visible ?? true),
          isAllCategory: Boolean(c?.isAllCategory),
        };
      });

    if (safeCategories.length === 0) {
      res.status(400).json({ error: 'Backup must contain at least one category.' });
      return;
    }

    const s = incoming.settings as Record<string, unknown>;
    const restoredBudget = Number(s.budgetFilterMaxInr);
    const updatedSettings: SiteSettings = {
      brandName: sanitizeText(s.brandName, 40) || store.settings.brandName,
      logoUrl: isSafeUrl(s.logoUrl, true) ? sanitizeText(s.logoUrl, 2048) : '',
      instagramHandle: sanitizeText(s.instagramHandle, 40) || store.settings.instagramHandle,
      heroTitlePrefix: sanitizeText(s.heroTitlePrefix, 60) || store.settings.heroTitlePrefix,
      heroTitleHighlight:
        sanitizeText(s.heroTitleHighlight, 30) || store.settings.heroTitleHighlight,
      heroSubtitle: sanitizeText(s.heroSubtitle, 220) || store.settings.heroSubtitle,
      heroLeftBadge: sanitizeText(s.heroLeftBadge, 32) || store.settings.heroLeftBadge || '48.2K Likes',
      heroRightBadge:
        sanitizeText(s.heroRightBadge, 32) || store.settings.heroRightBadge || '100% Trending',
      showHeroBadges:
        s.showHeroBadges !== undefined ? Boolean(s.showHeroBadges) : store.settings.showHeroBadges !== false,
      latestSectionTitle:
        sanitizeText(s.latestSectionTitle, 48) || store.settings.latestSectionTitle || 'Latest Gadgets',
      budgetFilterMaxInr:
        Number.isFinite(restoredBudget) && restoredBudget >= 100
          ? Math.min(1000000, Math.round(restoredBudget))
          : store.settings.budgetFilterMaxInr || 1500,
      showQuickFilters:
        s.showQuickFilters !== undefined
          ? Boolean(s.showQuickFilters)
          : store.settings.showQuickFilters !== false,
      bannerGradientFrom:
        typeof s.bannerGradientFrom === 'string' && HEX_COLOR_REGEX.test(s.bannerGradientFrom)
          ? s.bannerGradientFrom
          : store.settings.bannerGradientFrom,
      bannerGradientTo:
        typeof s.bannerGradientTo === 'string' && HEX_COLOR_REGEX.test(s.bannerGradientTo)
          ? s.bannerGradientTo
          : store.settings.bannerGradientTo,
      instagramUrl: isSafeUrl(s.instagramUrl, false)
        ? sanitizeText(s.instagramUrl, 2048)
        : store.settings.instagramUrl,
      whatsappUrl: isSafeUrl(s.whatsappUrl, false)
        ? sanitizeText(s.whatsappUrl, 2048)
        : store.settings.whatsappUrl,
      whatsappLabel:
        sanitizeText(s.whatsappLabel, 32) || store.settings.whatsappLabel || 'WhatsApp Help',
      footerTagline:
        sanitizeText(s.footerTagline, 120) ||
        store.settings.footerTagline ||
        'Global Instagram viral product discovery & verified shopping links.',
      searchPlaceholderHeader:
        sanitizeText(s.searchPlaceholderHeader, 60) || store.settings.searchPlaceholderHeader,
      searchPlaceholderHero:
        sanitizeText(s.searchPlaceholderHero, 60) || store.settings.searchPlaceholderHero,
      maintenanceMode: Boolean(s.maintenanceMode),
      maintenanceMessage:
        sanitizeText(s.maintenanceMessage, 220) ||
        store.settings.maintenanceMessage ||
        'We are updating new viral gadget deals. Back shortly!',
      seoMetaTitle: sanitizeText(s.seoMetaTitle, 120) || store.settings.seoMetaTitle,
      seoMetaDescription: sanitizeText(s.seoMetaDescription, 240) || store.settings.seoMetaDescription,
      canonicalBaseUrl: isSafeUrl(s.canonicalBaseUrl, false)
        ? sanitizeText(s.canonicalBaseUrl, 256)
        : store.settings.canonicalBaseUrl,
      allowSearchIndexing:
        s.allowSearchIndexing !== undefined ? Boolean(s.allowSearchIndexing) : true,
      defaultCountry: sanitizeText(s.defaultCountry, 10).toUpperCase() || 'ALL',
      defaultLocale: VALID_LOCALES.includes(s.defaultLocale as SupportedLocale)
        ? (s.defaultLocale as SupportedLocale)
        : 'en',
    };

    const safeAds: AdItem[] = Array.isArray(incoming.ads)
      ? incoming.ads
          .slice(0, 50)
          .filter(
            (a: Record<string, unknown>) =>
              typeof a?.title === 'string' && isSafeUrl(a?.mediaUrl, true)
          )
          .map((a: Record<string, unknown>) => ({
            id:
              typeof a.id === 'string' && ID_REGEX.test(a.id)
                ? a.id
                : `ad-${crypto.randomUUID().slice(0, 8)}`,
            title: sanitizeText(a.title, 120),
            subtitle: sanitizeText(a.subtitle, 220) || undefined,
            type: a.type === 'video' ? 'video' : 'image',
            mediaUrl: sanitizeText(a.mediaUrl, 2048),
            posterUrl: isSafeUrl(a.posterUrl, true) ? sanitizeText(a.posterUrl, 2048) : undefined,
            targetUrl: isSafeUrl(a.targetUrl, false)
              ? sanitizeText(a.targetUrl, 2048)
              : undefined,
            ctaLabel: sanitizeText(a.ctaLabel, 32) || 'Shop Now',
            placement:
              a.placement === 'in_grid' || a.placement === 'bottom_banner'
                ? a.placement
                : 'top_banner',
            isActive: Boolean(a.isActive ?? true),
            autoplayVideo: a.type === 'video' ? Boolean(a.autoplayVideo ?? true) : undefined,
            impressions: Math.max(0, Math.round(Number(a.impressions) || 0)),
            clicks: Math.max(0, Math.round(Number(a.clicks) || 0)),
            createdAt:
              typeof a.createdAt === 'string' && Number.isFinite(Date.parse(a.createdAt))
                ? a.createdAt
                : new Date().toISOString(),
          }))
      : store.ads || [];

    store.products = sortProductsByCreatedAtDesc(safeProducts);
    store.categories = safeCategories;
    if (Array.isArray(incoming.brands)) store.brands = incoming.brands;
    if (Array.isArray(incoming.countries)) store.countries = incoming.countries;
    store.settings = updatedSettings;
    store.ads = safeAds;
    writeStore(store);
    res.json({ store: toPublicStore(store) });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Automatic background archive scheduler (runs at startup and hourly, >= once daily)
  const ARCHIVE_SWEEP_INTERVAL_MS = 60 * 60 * 1000;
  const archiveTimer = setInterval(() => {
    try {
      const store = readStore();
      const archivedNow = runArchiveSweep(store);
      if (archivedNow > 0) {
        writeStore(store);
        console.log(`[archive-scheduler] Automatically archived ${archivedNow} expired product(s).`);
      }
    } catch (err) {
      console.error('[archive-scheduler] Error during scheduled archive check:', err);
    }
  }, ARCHIVE_SWEEP_INTERVAL_MS);
  archiveTimer.unref();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
