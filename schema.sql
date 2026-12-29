
-- Sofriday D1 Database Schema
PRAGMA foreign_keys = ON;

-- 1. Categories
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,
  is_all_category INTEGER NOT NULL DEFAULT 0
);

-- 2. Brands
CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  visible INTEGER NOT NULL DEFAULT 1
);

-- 3. Countries
CREATE TABLE IF NOT EXISTS countries (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  visible INTEGER NOT NULL DEFAULT 1
);

-- 4. Products
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  reel_code TEXT,
  title TEXT NOT NULL,
  price_inr REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  original_price_inr REAL,
  category_id TEXT NOT NULL,
  brand TEXT,
  country_code TEXT DEFAULT 'IN',
  image_url TEXT NOT NULL,
  gallery_urls_json TEXT NOT NULL DEFAULT '[]',
  highlight_tag TEXT NOT NULL DEFAULT 'Trending on Reels',
  description TEXT NOT NULL DEFAULT '',
  specs_json TEXT NOT NULL DEFAULT '[]',
  instagram_post_url TEXT,
  reel_url TEXT,
  destination_url TEXT NOT NULL,
  shopping_link_type TEXT DEFAULT 'other_store',
  extra_links_json TEXT NOT NULL DEFAULT '[]',
  cta_label TEXT NOT NULL DEFAULT 'Buy Now',
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'draft', 'archived')),
  is_viral INTEGER NOT NULL DEFAULT 0,
  viral_override TEXT NOT NULL DEFAULT 'auto'
    CHECK (viral_override IN ('auto', 'approved', 'excluded')),
  is_latest INTEGER NOT NULL DEFAULT 0,
  latest_override TEXT NOT NULL DEFAULT 'auto'
    CHECK (latest_override IN ('auto', 'included', 'excluded')),
  is_top INTEGER NOT NULL DEFAULT 0,
  top_override TEXT NOT NULL DEFAULT 'auto'
    CHECK (top_override IN ('auto', 'promoted', 'excluded')),
  is_trending INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  is_archived INTEGER NOT NULL DEFAULT 0,
  listing_duration TEXT NOT NULL DEFAULT '1_year',
  custom_duration_days INTEGER,
  expires_at TEXT,
  published_at TEXT NOT NULL,
  archived_at TEXT,
  restored_at TEXT,
  seo_title TEXT,
  seo_description TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  detail_visits INTEGER NOT NULL DEFAULT 0,
  instagram_clicks INTEGER NOT NULL DEFAULT 0,
  buy_clicks INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
);

-- Product indexes
CREATE INDEX IF NOT EXISTS idx_products_active_published
ON products(is_archived, is_visible, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_category
ON products(category_id);

CREATE INDEX IF NOT EXISTS idx_products_country
ON products(country_code);

CREATE INDEX IF NOT EXISTS idx_products_expires
ON products(is_archived, expires_at);

-- 5. Daily Metrics
CREATE TABLE IF NOT EXISTS product_daily_metrics (
  product_id TEXT NOT NULL,
  metric_date TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  detail_visits INTEGER NOT NULL DEFAULT 0,
  instagram_clicks INTEGER NOT NULL DEFAULT 0,
  shopping_clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, metric_date),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_daily_metrics_date
ON product_daily_metrics(metric_date DESC);

-- 6. Analytics Events
CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('view', 'detail_visit', 'instagram_click', 'shopping_click')),
  visitor_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_lookup
ON analytics_events(product_id, event_type, visitor_hash, created_at DESC);

-- 7. Advertisements
CREATE TABLE IF NOT EXISTS ads (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT,
  type TEXT NOT NULL CHECK (type IN ('image', 'video')),
  media_url TEXT NOT NULL,
  poster_url TEXT,
  target_url TEXT,
  cta_label TEXT NOT NULL DEFAULT 'Shop Now',
  placement TEXT NOT NULL
    CHECK (placement IN ('top_banner', 'in_grid', 'bottom_banner')),
  is_active INTEGER NOT NULL DEFAULT 1,
  autoplay_video INTEGER DEFAULT 1,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 8. Website Settings
CREATE TABLE IF NOT EXISTS site_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  settings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 9. Admin Authentication
CREATE TABLE IF NOT EXISTS admin_auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  claimed_at TEXT NOT NULL
);
