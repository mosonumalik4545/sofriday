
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

