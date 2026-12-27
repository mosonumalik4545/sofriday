
function toDate(value: any): Date | null {
  if (value === undefined || value === null || value === '') return null;

  try {
    const raw = typeof value?.toDate === 'function' ? value.toDate() : value;
    const date =
      raw instanceof Date
        ? raw
        : typeof raw === 'number'
          ? new Date(raw < 1e12 ? raw * 1000 : raw)
          : new Date(raw);

    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

export function slugifyText(value: unknown): string {
  return String(value || '')
    .normalize('NFKD')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'product';
}

export function getProductSlug(product: any): string {
  if (!product) return '';
  return slugifyText(product.slug || product.title || product.name || product.id || '');
}

export function isSafeClientUrl(
  url?: string | null,
  allowRelative = false
): boolean {
  if (!url || typeof url !== 'string') return false;

  const value = url.trim();
  if (!value || value.length > 2048) return false;

  if (allowRelative && value.startsWith('/') && !value.startsWith('//')) {
    return true;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatPrice(
  price?: number | string | null,
  currency = '₹'
): string {
  if (price === undefined || price === null || price === '') return '';

  const amount = Number(price);
  if (!Number.isFinite(amount)) return String(price);

  return `${currency}${amount.toLocaleString('en-IN')}`;
}

export function formatProductPrice(
  price?: number | string | null,
  currency = 'INR'
): string {
  if (price === undefined || price === null || price === '') return '';

  const amount = Number(price);
  if (!Number.isFinite(amount)) return String(price);

  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: String(currency || 'INR').toUpperCase(),
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return formatPrice(amount);
  }
}

export function getDiscountPercentage(
  price?: number | string,
  originalPrice?: number | string
): number {
  const current = Number(price);
  const original = Number(originalPrice);

  if (
    !Number.isFinite(current) ||
    !Number.isFinite(original) ||
    original <= 0 ||
    current >= original
  ) {
    return 0;
  }

  return Math.round(((original - current) / original) * 100);
}

export function formatShortDate(value: any): string {
  const date = toDate(value);
  if (!date) return '—';

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimeZoneDate(value: any): string {
  const date = toDate(value);
  if (!date) return '—';

  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatAgeLabel(value: any): string {
  const date = toDate(value);
  if (!date) return 'Unknown';

  const difference = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(difference / 60000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;

  return `${Math.floor(days / 365)}y ago`;
}

export function isQualifiedViralProduct(product: any): boolean {
  return Boolean(product && product.isViral === true);
}

export function isQualifiedLatestProduct(product: any): boolean {
  return Boolean(product && product.isLatest === true);
}

export function isQualifiedTopProduct(
  product: any,
  _scope: string = 'all'
): boolean {
  return Boolean(
    product && (product.isTop === true || product.isPinned === true)
  );
}

export function sortProductsByCreatedAtDesc<
  T extends { createdAt?: any }
>(products: T[]): T[] {
  return [...products].sort((a, b) => {
    const dateA = toDate(a.createdAt)?.getTime() || 0;
    const dateB = toDate(b.createdAt)?.getTime() || 0;
    return dateB - dateA;
  });
}

export function detectShoppingLinkType(
  url?: string | null
):
  | 'amazon'
  | 'flipkart'
  | 'meesho'
  | 'instagram_post'
  | 'instagram_reel'
  | 'other_store'
  | 'custom' {
  if (!url || typeof url !== 'string') return 'custom';

  try {
    const hostname = new URL(url).hostname.toLowerCase();

    if (hostname.includes('amazon.')) return 'amazon';
    if (hostname.includes('flipkart.com')) return 'flipkart';
    if (hostname.includes('meesho.com')) return 'meesho';
    if (hostname.includes('instagram.com')) {
      return 'instagram_reel';
    }

    return 'other_store';
  } catch {
    return 'custom';
  }
}

export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function computeExpirationIso(
  createdAt: string,
  duration: string,
  customDays?: number
): string {
  const date = toDate(createdAt) || new Date();

  switch (duration) {
    case '1_week':
      date.setUTCDate(date.getUTCDate() + 7);
      break;
    case '2_weeks':
      date.setUTCDate(date.getUTCDate() + 14);
      break;
    case '1_month':
      date.setUTCMonth(date.getUTCMonth() + 1);
      break;
    case '3_months':
      date.setUTCMonth(date.getUTCMonth() + 3);
      break;
    case '1_year':
      date.setUTCFullYear(date.getUTCFullYear() + 1);
      break;
    case 'custom': {
      const days = Math.min(365, Math.max(1, Math.round(Number(customDays) || 30)));
      date.setUTCDate(date.getUTCDate() + days);
      break;
    }
    default:
      date.setUTCFullYear(date.getUTCFullYear() + 1);
  }

  return date.toISOString();
}

export function isProductExpired(
  product: any,
  now: Date = new Date()
): boolean {
  if (!product || product.isArchived) return false;

  const expiry = toDate(product.expiresAt);
  if (!expiry) return false;

  return expiry.getTime() <= now.getTime();
}
