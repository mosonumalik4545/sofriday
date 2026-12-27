
function toDate(value: any): Date | null {
  if (value === undefined || value === null || value === '') return null;

  try {
    const raw = typeof value?.toDate === 'function' ? value.toDate() : value;
    const date = raw instanceof Date
      ? raw
      : typeof raw === 'number'
        ? new Date(raw < 1e12 ? raw * 1000 : raw)
        : new Date(raw);

    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

export function getProductSlug(product: any): string {
  if (!product) return '';

  const name = product.slug || product.title || product.name || product.id || '';

  return String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function isSafeClientUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;

  try {
    const parsed = new URL(url, window.location.origin);
    return ['http:', 'https:'].includes(parsed.protocol);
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

  const code = String(currency || 'INR').toUpperCase();

  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: code,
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
  return Boolean(product && (product.isTop === true || product.isPinned === true));
}

export function sortProductsByCreatedAtDesc<T extends { createdAt?: any }>(
  products: T[]
): T[] {
  return [...products].sort((a, b) => {
    const dateA = toDate(a.createdAt)?.getTime() || 0;
    const dateB = toDate(b.createdAt)?.getTime() || 0;
    return dateB - dateA;
  });
}

export function detectShoppingLinkType(
  url?: string | null
): 'amazon' | 'flipkart' | 'meesho' | 'other_store' | 'custom' {
  if (!url || typeof url !== 'string') return 'custom';

  try {
    const hostname = new URL(url).hostname.toLowerCase();

    if (hostname.includes('amazon.')) return 'amazon';
    if (hostname.includes('flipkart.com')) return 'flipkart';
    if (hostname.includes('meesho.com')) return 'meesho';

    return 'other_store';
  } catch {
    return 'custom';
  }
}
export function detectShoppingLinkType(
  url?: string | null
): 'amazon' | 'flipkart' | 'meesho' | 'other_store' | 'custom' {
  if (!url || typeof url !== 'string') return 'custom';

  try {
    const hostname = new URL(url).hostname.toLowerCase();

    if (hostname.includes('amazon.')) return 'amazon';
    if (hostname.includes('flipkart.com')) return 'flipkart';
    if (hostname.includes('meesho.com')) return 'meesho';

    return 'other_store';
  } catch {
    return 'custom';
  }
}
