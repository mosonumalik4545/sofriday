import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Check,
  ExternalLink,
  Film,
  Globe2,
  ImageOff,
  Instagram,
  Share2,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types/store';
import {
  detectShoppingLinkType,
  formatAgeLabel,
  formatProductPrice,
  formatShortDate,
  getProductSlug,
  getReelPreviewInfo,
  getRollingStats,
  getShoppingLinkLabel,
  isQualifiedLatestProduct,
  isQualifiedTopProduct,
  isQualifiedViralProduct,
  isSafeClientUrl,
} from '../utils/formatters';
import { ProductCard } from './ProductCard';

interface ProductDetailPageProps {
  product: Product;
  onBack: () => void;
  onSelectProduct: (product: Product) => void;
  onSelectCategory: (categoryId: string) => void;
}

export function ProductDetailPage({
  product,
  onBack,
  onSelectProduct,
  onSelectCategory,
}: ProductDetailPageProps) {
  const { store, savedIds, toggleSaved, trackView, trackClick, t } = useStore();
  const [activeMediaTab, setActiveMediaTab] = useState<'photos' | 'reel'>('photos');
  const [selectedImgIdx, setSelectedImgIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [copiedShare, setCopiedShare] = useState(false);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of store.categories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [store.categories]);

  const categoryName = categoryMap.get(product.categoryId) || 'Featured';

  const galleryImages = useMemo(() => {
    const all = [product.imageUrl, ...(product.galleryUrls || [])].filter((url) =>
      isSafeClientUrl(url, true)
    );
    return Array.from(new Set(all));
  }, [product.imageUrl, product.galleryUrls]);

  const activeImageUrl = galleryImages[selectedImgIdx] || galleryImages[0] || '';
  const reelUrl = product.reelUrl || product.instagramPostUrl;
  const reelPreview = useMemo(() => getReelPreviewInfo(reelUrl), [reelUrl]);

  const hasShopUrl = isSafeClientUrl(product.destinationUrl, false);
  const hasIgPost = isSafeClientUrl(product.instagramPostUrl, false);
  const hasIgReel = isSafeClientUrl(product.reelUrl, false);

  const shopType = product.shoppingLinkType || detectShoppingLinkType(product.destinationUrl);
  const shopLabel = getShoppingLinkLabel(shopType, product.ctaLabel || t.shopNowButton);

  const extraLinks = useMemo(
    () => (product.extraLinks || []).filter((l) => isSafeClientUrl(l.url, false)),
    [product.extraLinks]
  );

  const currency = product.currency || 'INR';
  const savingsPct =
    product.originalPriceInr && product.originalPriceInr > product.priceInr
      ? Math.round(((product.originalPriceInr - product.priceInr) / product.originalPriceInr) * 100)
      : 0;

  const isSaved = savedIds.includes(product.id);
  const stats7d = useMemo(() => getRollingStats(product, 7), [product]);
  const isViral = isQualifiedViralProduct(product);
  const isLatest = isQualifiedLatestProduct(product);
  const isTop = isQualifiedTopProduct(product, 'all');

  const statusLabels = [
    isViral ? 'Viral' : null,
    product.isTrending ? 'Trending' : null,
    isTop ? 'Top Product' : null,
    isLatest ? 'Latest' : null,
  ].filter(Boolean) as string[];

  const countryLabel = useMemo(() => {
    const code = product.countryCode || 'GLOBAL';
    const match = (store.countries || []).find((c) => c.code === code);
    return match ? match.name : code;
  }, [product.countryCode, store.countries]);

  // Reset gallery state & track detailed product visit on product change
  useEffect(() => {
    setActiveMediaTab('photos');
    setSelectedImgIdx(0);
    setFailedImages({});
    trackView(product.id, true);
  }, [product.id, trackView]);

  // Dynamic SEO meta tags, Canonical URL & honest Schema.org JSON-LD
  useEffect(() => {
    const baseOrigin = (store.settings.canonicalBaseUrl || window.location.origin).replace(/\/+$/, '');
    const productUrl = `${baseOrigin}/product/${encodeURIComponent(getProductSlug(product))}`;
    const pageTitle = product.seoTitle?.trim() || `${product.title} — ${store.settings.brandName}`;
    const pageDesc =
      product.seoDescription?.trim() ||
      product.description.slice(0, 155) ||
      store.settings.seoMetaDescription ||
      '';

    document.title = pageTitle;

    const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setMeta('meta[name="description"]', 'name', 'description', pageDesc);
    setMeta('meta[property="og:title"]', 'property', 'og:title', pageTitle);
    setMeta('meta[property="og:description"]', 'property', 'og:description', pageDesc);
    setMeta('meta[property="og:type"]', 'property', 'og:type', 'product');
    if (isSafeClientUrl(product.imageUrl, true)) {
      const absImg = product.imageUrl.startsWith('http')
        ? product.imageUrl
        : `${baseOrigin}${product.imageUrl}`;
      setMeta('meta[property="og:image"]', 'property', 'og:image', absImg);
    }

    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = productUrl;

    // Honest Schema.org JSON-LD (no invented ratings, reviews, or stock claims)
    const ldJson = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.title,
      description: product.description || pageDesc,
      sku: product.reelCode || product.id,
      url: productUrl,
      image: galleryImages.map((img) => (img.startsWith('http') ? img : `${baseOrigin}${img}`)),
      ...(product.brand
        ? {
            brand: {
              '@type': 'Brand',
              name: product.brand,
            },
          }
        : {}),
      offers: {
        '@type': 'Offer',
        price: product.priceInr,
        priceCurrency: currency,
        url: isSafeClientUrl(product.destinationUrl, false) ? product.destinationUrl : productUrl,
      },
    };

    let ldEl = document.getElementById('sofriday-product-jsonld') as HTMLScriptElement | null;
    if (!ldEl) {
      ldEl = document.createElement('script');
      ldEl.id = 'sofriday-product-jsonld';
      ldEl.type = 'application/ld+json';
      document.head.appendChild(ldEl);
    }
    ldEl.textContent = JSON.stringify(ldJson);

    return () => {
      const existing = document.getElementById('sofriday-product-jsonld');
      if (existing) existing.remove();
    };
  }, [product, store.settings, currency, galleryImages]);

  // Related Products (same category)
  const relatedProducts = useMemo(() => {
    return store.products
      .filter(
        (p) =>
          p.id !== product.id &&
          !p.isArchived &&
          p.isVisible !== false &&
          p.status !== 'draft' &&
          p.categoryId === product.categoryId
      )
      .slice(0, 4);
  }, [store.products, product.id, product.categoryId]);

  // Similar Products (same brand or country or closest price band, excluding related)
  const similarProducts = useMemo(() => {
    const relatedIds = new Set(relatedProducts.map((r) => r.id));
    return store.products
      .filter(
        (p) =>
          p.id !== product.id &&
          !relatedIds.has(p.id) &&
          !p.isArchived &&
          p.isVisible !== false &&
          p.status !== 'draft'
      )
      .sort((a, b) => {
        const brandScoreA = product.brand && a.brand === product.brand ? 10 : 0;
        const brandScoreB = product.brand && b.brand === product.brand ? 10 : 0;
        const countryScoreA =
          product.countryCode && a.countryCode === product.countryCode ? 4 : 0;
        const countryScoreB =
          product.countryCode && b.countryCode === product.countryCode ? 4 : 0;
        const priceDiffA = Math.abs((a.priceInr || 0) - (product.priceInr || 0)) / 1000;
        const priceDiffB = Math.abs((b.priceInr || 0) - (product.priceInr || 0)) / 1000;
        return brandScoreB + countryScoreB - priceDiffB - (brandScoreA + countryScoreA - priceDiffA);
      })
      .slice(0, 4);
  }, [store.products, product, relatedProducts]);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/product/${encodeURIComponent(getProductSlug(product))}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: product.title,
          text: product.highlightTag || product.title,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2500);
      } catch {
        // Ignore clipboard errors
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-14">
      {/* Top Breadcrumb Navigation */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-200/80 mb-6"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-indigo-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.backToHome}</span>
          </button>
          <span aria-hidden="true" className="text-slate-300">
            /
          </span>
          <button
            type="button"
            onClick={() => onSelectCategory(product.categoryId)}
            className="hover:text-indigo-600 transition-colors"
          >
            {categoryName}
          </button>
          <span aria-hidden="true" className="text-slate-300">
            /
          </span>
          <span className="text-slate-900 font-medium truncate max-w-[240px] sm:max-w-md">
            {product.title}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleSaved(product.id)}
            aria-pressed={isSaved}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
              isSaved
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-white' : ''}`} />
            <span>{isSaved ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
          >
            {copiedShare ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Share2 className="w-3.5 h-3.5" />
            )}
            <span>{copiedShare ? 'Link Copied' : t.shareProduct}</span>
          </button>
        </div>
      </nav>

      {/* Main Two-Column Product Details Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* Media Column */}
        <div className="lg:col-span-6 space-y-3">
          {reelPreview && (
            <div className="inline-flex p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveMediaTab('photos')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeMediaTab === 'photos'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Product Photos ({galleryImages.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveMediaTab('reel')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeMediaTab === 'reel'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Film className="w-3.5 h-3.5 text-pink-600" />
                <span>Watch Reel / Video</span>
              </button>
            </div>
          )}

          <div className="aspect-[4/3] w-full rounded-3xl overflow-hidden bg-slate-100 border border-slate-200/80 shadow-sm">
            {activeMediaTab === 'reel' && reelPreview ? (
              reelPreview.kind === 'video' && reelPreview.embedUrl ? (
                <video
                  src={reelPreview.embedUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
              ) : reelPreview.embedUrl ? (
                <iframe
                  src={reelPreview.embedUrl}
                  title={`${product.title} video preview`}
                  className="w-full h-full border-0 bg-white"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-pink-50 via-white to-indigo-50">
                  <Instagram className="w-10 h-10 text-pink-600 mb-3" />
                  <p className="text-sm font-semibold text-slate-900">
                    Watch Official Instagram Reel
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    Opens the creator post directly on Instagram in a new tab.
                  </p>
                  <a
                    href={`/go/${encodeURIComponent(product.id)}?type=instagram_reel`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackClick(product.id, 'instagram')}
                    className="mt-4 inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#0F172A] hover:bg-pink-600 text-white text-xs font-semibold transition-colors"
                  >
                    <span>Open Reel on Instagram</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )
            ) : activeImageUrl && !failedImages[activeImageUrl] ? (
              <img
                src={activeImageUrl}
                alt={product.title}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [activeImageUrl]: true }))
                }
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400">
                <ImageOff className="w-8 h-8" />
                <span className="text-xs font-medium">{product.title}</span>
              </div>
            )}
          </div>

          {/* Thumbnail Strip */}
          {galleryImages.length > 1 && activeMediaTab === 'photos' && (
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImgIdx(idx)}
                  aria-label={`View photo ${idx + 1}`}
                  className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                    selectedImgIdx === idx
                      ? 'border-indigo-600 ring-2 ring-indigo-500/20'
                      : 'border-slate-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={imgUrl}
                    alt={`${product.title} thumbnail ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details & Conversion Column */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            {/* Clean Unboxed Status & Metadata Line */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-indigo-600 mb-2">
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
              {statusLabels.length > 0 && (
                <>
                  <span className="text-indigo-600 font-semibold">
                    {statusLabels.slice(0, 2).join(' · ')}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                </>
              )}
              <span className="text-slate-600">{categoryName}</span>
              {product.brand && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-700 font-semibold">{product.brand}</span>
                </>
              )}
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
                {countryLabel}
              </span>
            </div>

            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 leading-tight tracking-tight">
              {product.title}
            </h1>

            {product.highlightTag && (
              <p className="text-sm font-medium text-slate-500 mt-1.5">{product.highlightTag}</p>
            )}
          </div>

          {/* Price Block */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 space-y-2">
            <div className="flex items-baseline flex-wrap gap-3">
              <span className="font-display font-extrabold text-3xl text-slate-900 tabular-nums">
                {formatProductPrice(product.priceInr, currency)}
              </span>
              {product.originalPriceInr && product.originalPriceInr > product.priceInr && (
                <>
                  <span className="text-base text-slate-400 line-through tabular-nums">
                    {formatProductPrice(product.originalPriceInr, currency)}
                  </span>
                  <span className="text-xs font-bold text-emerald-700 tabular-nums">
                    Save {savingsPct}%
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              Listed currency: {currency} · Added {formatShortDate(product.publishedAt || product.createdAt)} (
              {formatAgeLabel(product.publishedAt || product.createdAt)})
            </p>
          </div>

          {/* Primary Action Buttons (Shopping + Instagram Links) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {hasShopUrl && (
                <a
                  href={`/go/${encodeURIComponent(product.id)}?type=shop`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackClick(product.id, 'shopping')}
                  className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-[#0F172A] hover:bg-indigo-600 text-white text-sm font-semibold transition-colors"
                >
                  <span>{shopLabel}</span>
                  <ArrowUpRight className="w-4 h-4" />
                </a>
              )}

              {hasIgPost && (
                <a
                  href={`/go/${encodeURIComponent(product.id)}?type=instagram_post`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackClick(product.id, 'instagram')}
                  className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl border border-slate-200 bg-white hover:border-pink-300 hover:text-pink-600 text-slate-800 text-sm font-semibold transition-colors"
                >
                  <Instagram className="w-4 h-4 text-pink-600" />
                  <span>View Post</span>
                </a>
              )}

              {hasIgReel && (
                <a
                  href={`/go/${encodeURIComponent(product.id)}?type=instagram_reel`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackClick(product.id, 'instagram')}
                  className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl border border-slate-200 bg-white hover:border-pink-300 hover:text-pink-600 text-slate-800 text-sm font-semibold transition-colors"
                >
                  <Film className="w-4 h-4 text-pink-600" />
                  <span>Watch Reel</span>
                </a>
              )}
            </div>

            {extraLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {extraLinks.map((link, idx) => (
                  <a
                    key={`${link.url}-${idx}`}
                    href={`/go/${encodeURIComponent(product.id)}?type=extra&index=${idx}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackClick(
                        product.id,
                        link.type.startsWith('instagram') ? 'instagram' : 'shopping'
                      )
                    }
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 transition-colors"
                  >
                    <Tag className="w-3.5 h-3.5 text-slate-500" />
                    <span>{link.label || getShoppingLinkLabel(link.type)}</span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                ))}
              </div>
            )}

            <p className="flex items-start gap-2 text-xs text-slate-500 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>
                External links open the original merchant or Instagram destination safely in a new tab. Final availability and checkout happen on the destination store.
              </span>
            </p>
          </div>

          {/* Verified Engagement Snapshot */}
          <div className="grid grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-100/70 border border-slate-200/70 text-center">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Product Views</p>
              <p className="font-display font-bold text-base sm:text-lg text-slate-900 tabular-nums mt-0.5">
                {(product.views || 0).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Instagram Clicks</p>
              <p className="font-display font-bold text-base sm:text-lg text-pink-600 tabular-nums mt-0.5">
                {(product.instagramClicks || 0).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">Store Clicks (7d: {stats7d.totalClicks})</p>
              <p className="font-display font-bold text-base sm:text-lg text-indigo-600 tabular-nums mt-0.5">
                {(product.buyClicks || 0).toLocaleString()}
              </p>
            </div>
          </div>

          {/* Full Description */}
          {product.description && (
            <div className="space-y-2">
              <h2 className="font-display font-bold text-base text-slate-900">Product Overview</h2>
              <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            </div>
          )}

          {/* Specs / Highlights */}
          {product.specs && product.specs.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="font-display font-bold text-base text-slate-900">
                Key Specifications
              </h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {product.specs.map((spec, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200/80 text-xs sm:text-sm text-slate-700"
                  >
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{spec}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-14 pt-10 border-t border-slate-200/80 space-y-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display font-bold text-xl text-slate-900 tracking-tight">
              {t.relatedProducts}
            </h2>
            <span className="text-xs text-slate-500">{categoryName}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
            {relatedProducts.map((rel) => (
              <ProductCard
                key={rel.id}
                product={rel}
                categoryName={categoryMap.get(rel.categoryId) || ''}
                isSaved={savedIds.includes(rel.id)}
                onToggleSave={toggleSaved}
                onSelect={onSelectProduct}
                onBuyClick={(p) => trackClick(p.id, 'shopping')}
                onInstagramClick={(p) => trackClick(p.id, 'instagram')}
              />
            ))}
          </div>
        </section>
      )}

      {/* Similar Products */}
      {similarProducts.length > 0 && (
        <section className="mt-12 pt-10 border-t border-slate-200/80 space-y-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display font-bold text-xl text-slate-900 tracking-tight">
              {t.similarProducts}
            </h2>
            <span className="text-xs text-slate-500">More creator finds you may like</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
            {similarProducts.map((sim) => (
              <ProductCard
                key={sim.id}
                product={sim}
                categoryName={categoryMap.get(sim.categoryId) || ''}
                isSaved={savedIds.includes(sim.id)}
                onToggleSave={toggleSaved}
                onSelect={onSelectProduct}
                onBuyClick={(p) => trackClick(p.id, 'shopping')}
                onInstagramClick={(p) => trackClick(p.id, 'instagram')}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
