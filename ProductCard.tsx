import { ArrowUpRight, Bookmark, ImageOff, Instagram } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types/store';
import {
  formatProductPrice,
  isQualifiedLatestProduct,
  isQualifiedTopProduct,
  isQualifiedViralProduct,
  isSafeClientUrl,
} from '../utils/formatters';

interface ProductCardProps {
  product: Product;
  categoryName: string;
  isSaved: boolean;
  onToggleSave: (productId: string) => void;
  onSelect: (product: Product) => void;
  onBuyClick?: (product: Product) => void;
  onInstagramClick?: (product: Product) => void;
  showCountry?: boolean;
}

export function ProductCard({
  product,
  categoryName,
  isSaved,
  onToggleSave,
  onSelect,
  onInstagramClick,
  showCountry = false,
}: ProductCardProps) {
  const { t } = useStore();
  const [imgError, setImgError] = useState(false);

  const canShowImage = !imgError && isSafeClientUrl(product.imageUrl, true);
  const instagramHref = isSafeClientUrl(product.reelUrl, false)
    ? product.reelUrl
    : isSafeClientUrl(product.instagramPostUrl, false)
      ? product.instagramPostUrl
      : undefined;

  const primaryBadge = isQualifiedViralProduct(product)
    ? 'Viral'
    : product.isTrending
      ? 'Trending'
      : isQualifiedTopProduct(product, 'all')
        ? 'Top'
        : isQualifiedLatestProduct(product)
          ? 'Latest'
          : '';

  return (
    <article className="group bg-white rounded-2xl border border-slate-200/80 hover:border-[#C4B5FD] hover:shadow-lg hover:shadow-indigo-500/5 hover:-translate-y-0.5 transition-all duration-200 flex flex-col overflow-hidden">
      {/* 4:3 Studio Product Image */}
      <div className="relative aspect-[4/3] w-full bg-slate-50 overflow-hidden border-b border-slate-100">
        <button
          type="button"
          onClick={() => onSelect(product)}
          aria-label={`View ${product.title}`}
          className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          {canShowImage ? (
            <img
              src={product.imageUrl}
              alt={product.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center bg-gradient-to-br from-slate-50 to-indigo-50/50">
              <ImageOff className="w-7 h-7 text-slate-300" aria-hidden="true" />
              <span className="text-xs font-medium text-slate-500 line-clamp-2">
                {product.title}
              </span>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => onToggleSave(product.id)}
          aria-label={isSaved ? 'Remove from saved products' : 'Save product'}
          aria-pressed={isSaved}
          className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-xl flex items-center justify-center backdrop-blur-sm border transition-colors ${
            isSaved
              ? 'bg-[#0F172A] text-white border-[#0F172A]'
              : 'bg-white/90 text-slate-600 border-white/80 hover:text-slate-900'
          }`}
        >
          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-white' : ''}`} />
        </button>
      </div>

      {/* Card Body */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5 min-w-0">
        <div className="min-w-0">
          {/* Clean unboxed metadata row */}
          <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 mb-1.5 truncate">
            {product.reelCode && (
              <>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  #{product.reelCode}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
              </>
            )}
            {primaryBadge && (
              <>
                <span>{primaryBadge}</span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
              </>
            )}
            {categoryName && <span className="text-slate-500 truncate">{categoryName}</span>}
            {showCountry && product.countryCode && product.countryCode !== 'GLOBAL' && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-400 font-mono text-[11px]">{product.countryCode}</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left w-full focus-visible:outline-none focus-visible:underline"
          >
            <h3 className="font-display font-semibold text-[15px] sm:text-base text-slate-900 leading-snug line-clamp-2 group-hover:text-indigo-700 transition-colors">
              {product.title}
            </h3>
          </button>

          {product.description && (
            <p className="mt-1.5 text-xs text-slate-500 leading-relaxed line-clamp-2">
              {product.description}
            </p>
          )}
        </div>

        {/* Price Row */}
        <div className="space-y-3 pt-1 min-w-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-display font-bold text-base sm:text-lg text-slate-900 tabular-nums">
              {formatProductPrice(product.priceInr, product.currency || 'INR')}
            </span>
            {product.originalPriceInr && product.originalPriceInr > product.priceInr && (
              <span className="text-xs text-slate-400 line-through tabular-nums">
                {formatProductPrice(product.originalPriceInr, product.currency || 'INR')}
              </span>
            )}
          </div>

          {/* Action Buttons: View Product + Instagram (in primary CTA position, fully visible) */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5 min-w-0">
            <button
              type="button"
              onClick={() => onSelect(product)}
              className="flex-1 min-w-[104px] inline-flex items-center justify-center min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
            >
              {t.viewProduct}
            </button>

            {instagramHref && (
              <a
                href={`/go/${encodeURIComponent(product.id)}?type=instagram`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onInstagramClick?.(product)}
                aria-label={`${t.instagramButton} for ${product.title}`}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-pink-600 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500"
              >
                <Instagram className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.instagramButton}</span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
