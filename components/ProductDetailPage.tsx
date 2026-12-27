
import React from 'react';
import type { Product } from '../types/store';
import { isSafeClientUrl } from '../utils/formatters';

interface ProductDetailPageProps {
  product: Product | null;
  onBack: () => void;
  onSelectProduct: (product: Product) => void;
  onSelectCategory: (categoryId: string) => void;
}

export function ProductDetailPage({
  product,
  onBack,
  onSelectCategory,
}: ProductDetailPageProps) {
  if (!product) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center">
        <h2 className="text-2xl font-bold">Product not found</h2>
        <button
          onClick={onBack}
          className="mt-5 rounded-lg bg-black px-6 py-3 text-white"
        >
          Back to Home
        </button>
      </div>
    );
  }

  const item = product as Product & Record<string, any>;

  const title = item.title || item.name || 'Product';
  const description = item.description || item.shortDescription || '';
  const image =
    item.image ||
    item.imageUrl ||
    item.thumbnail ||
    item.images?.[0] ||
    '';

  const price = item.price;
  const originalPrice = item.originalPrice || item.original_price;

  const affiliateUrl =
    item.affiliateUrl ||
    item.affiliateLink ||
    item.productUrl ||
    item.productLink ||
    item.amazonUrl ||
    '';

  const categoryId = item.categoryId || item.category_id || '';

  const gallery = Array.isArray(item.images)
    ? item.images.filter((url: unknown) => typeof url === 'string')
    : [];

  const safeImage = isSafeClientUrl(image) ? image : '';

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6">
      <button
        onClick={onBack}
        className="mb-6 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-100"
      >
        ← Back
      </button>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <div>
          <div className="overflow-hidden rounded-2xl bg-gray-100">
            {safeImage ? (
              <img
                src={safeImage}
                alt={title}
                className="h-auto max-h-[600px] w-full object-contain"
              />
            ) : (
              <div className="flex min-h-80 items-center justify-center text-gray-400">
                No product image
              </div>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="mt-3 flex gap-3 overflow-x-auto">
              {gallery.map((url: string, index: number) =>
                isSafeClientUrl(url) ? (
                  <img
                    key={`${url}-${index}`}
                    src={url}
                    alt={`${title} ${index + 1}`}
                    className="h-20 w-20 rounded-lg border object-cover"
                  />
                ) : null
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col items-start">
          {item.category && (
            <span className="mb-3 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-600">
              {typeof item.category === 'string'
                ? item.category
                : item.category.name || ''}
            </span>
          )}

          <h1 className="text-3xl font-bold leading-tight text-gray-900">
            {title}
          </h1>

          {item.brand && (
            <p className="mt-2 text-sm text-gray-500">
              Brand: {typeof item.brand === 'string' ? item.brand : item.brand.name}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {price !== undefined && price !== null && (
              <span className="text-3xl font-bold text-gray-900">
                {item.currency || '₹'}{price}
              </span>
            )}

            {originalPrice && (
              <span className="text-lg text-gray-400 line-through">
                {item.currency || '₹'}{originalPrice}
              </span>
            )}
          </div>

          {description && (
            <div className="mt-6">
              <h2 className="mb-2 text-lg font-semibold">Product Details</h2>
              <p className="whitespace-pre-line leading-7 text-gray-600">
                {description}
              </p>
            </div>
          )}

          {affiliateUrl && isSafeClientUrl(affiliateUrl) && (
            <a
              href={affiliateUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="mt-8 inline-flex w-full items-center justify-center rounded-xl bg-black px-6 py-4 font-semibold text-white hover:bg-gray-800 md:w-auto"
            >
              Buy Now →
            </a>
          )}

          {categoryId && (
            <button
              onClick={() => onSelectCategory(categoryId)}
              className="mt-5 text-sm font-medium text-blue-600 hover:underline"
            >
              View More in This Category
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

