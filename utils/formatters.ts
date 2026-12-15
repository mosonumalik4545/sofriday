import type { Product } from '../types/store';

export function getProductSlug(product: Product): string {
  const existingSlug = product.slug?.trim();

  if (existingSlug) {
    return existingSlug;
  }

  return (product.title || product.name || product.id || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || product.id;
}

export function isSafeClientUrl(
  value: string | undefined | null,
  allowRelative = false
): boolean {
  if (!value) return false;

  const url = value.trim();

  if (!url) return false;

  if (
    allowRelative &&
    url.startsWith('/') &&
    !url.startsWith('//')
  ) {
    return true;
  }

  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function sortProductsByCreatedAtDesc<T extends { createdAt?: string | number }>(
  products: T[]
): T[] {
  return [...products].sort((a, b) => {
    const dateA = new Date(a.createdAt || 0).getTime();
    const dateB = new Date(b.createdAt || 0).getTime();

    return dateB - dateA;
  });
}
