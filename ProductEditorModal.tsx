import { Check, Loader2, Upload, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { ProductInput } from '../context/StoreContext';
import {
  BUILTIN_PRODUCT_IMAGES,
  type BrandItem,
  type Category,
  type CountryItem,
  type CtaLabel,
  type CurrencyCode,
  type ListingDurationOption,
  type Product,
  type ProductStatus,
  type ShoppingLinkType,
} from '../types/store';
import { detectShoppingLinkType, formatShortDate } from '../utils/formatters';

interface ProductEditorModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  categories: Category[];
  brands: BrandItem[];
  countries: CountryItem[];
  onClose: () => void;
  onSave: (payload: ProductInput) => Promise<void>;
  onUploadImage: (file: File) => Promise<string>;
}

const CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD'];

export function ProductEditorModal({
  isOpen,
  editingProduct,
  categories,
  brands,
  countries,
  onClose,
  onSave,
  onUploadImage,
}: ProductEditorModalProps) {
  const selectableCategories = categories.filter((c) => !c.isAllCategory);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [reelCode, setReelCode] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [originalPriceInr, setOriginalPriceInr] = useState('');
  const [categoryId, setCategoryId] = useState(selectableCategories[0]?.id || 'cat-home');
  const [brand, setBrand] = useState('');
  const [countryCode, setCountryCode] = useState('GLOBAL');
  const [imageUrl, setImageUrl] = useState(BUILTIN_PRODUCT_IMAGES[0].url);
  const [galleryUrlsText, setGalleryUrlsText] = useState('');
  const [highlightTag, setHighlightTag] = useState('Trending on Reels');
  const [description, setDescription] = useState('');
  const [specsText, setSpecsText] = useState('');
  const [instagramPostUrl, setInstagramPostUrl] = useState('');
  const [reelUrl, setReelUrl] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [shoppingLinkType, setShoppingLinkType] = useState<ShoppingLinkType>('amazon');
  const [ctaLabel, setCtaLabel] = useState<CtaLabel>('Buy Now');
  const [status, setStatus] = useState<ProductStatus>('active');
  const [listingDuration, setListingDuration] = useState<ListingDurationOption>('1_year');
  const [customDurationDays, setCustomDurationDays] = useState('30');
  const [isViral, setIsViral] = useState(false);
  const [isLatest, setIsLatest] = useState(true);
  const [isTop, setIsTop] = useState(false);
  const [isTrending, setIsTrending] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingProduct) {
      setTitle(editingProduct.title);
      setSlug(editingProduct.slug || '');
      setReelCode(editingProduct.reelCode || '');
      setPriceInr(String(editingProduct.priceInr));
      setCurrency(editingProduct.currency || 'INR');
      setOriginalPriceInr(
        editingProduct.originalPriceInr ? String(editingProduct.originalPriceInr) : ''
      );
      setCategoryId(editingProduct.categoryId);
      setBrand(editingProduct.brand || '');
      setCountryCode(editingProduct.countryCode || 'GLOBAL');
      setImageUrl(editingProduct.imageUrl);
      setGalleryUrlsText((editingProduct.galleryUrls || []).join('\n'));
      setHighlightTag(editingProduct.highlightTag);
      setDescription(editingProduct.description);
      setSpecsText((editingProduct.specs || []).join('\n'));
      setInstagramPostUrl(editingProduct.instagramPostUrl || '');
      setReelUrl(editingProduct.reelUrl || '');
      setDestinationUrl(editingProduct.destinationUrl);
      setShoppingLinkType(
        editingProduct.shoppingLinkType || detectShoppingLinkType(editingProduct.destinationUrl)
      );
      setCtaLabel(editingProduct.ctaLabel || 'Buy Now');
      setStatus(editingProduct.status || (editingProduct.isVisible === false ? 'draft' : 'active'));
      setListingDuration(editingProduct.listingDuration || '1_year');
      setCustomDurationDays(String(editingProduct.customDurationDays || 30));
      setIsViral(Boolean(editingProduct.isViral));
      setIsLatest(editingProduct.isLatest !== false);
      setIsTop(Boolean(editingProduct.isTop));
      setIsTrending(editingProduct.isTrending);
      setIsFeatured(Boolean(editingProduct.isFeatured));
      setIsPinned(editingProduct.isPinned);
      setIsVisible(editingProduct.isVisible !== false);
      setSeoTitle(editingProduct.seoTitle || '');
      setSeoDescription(editingProduct.seoDescription || '');
    } else {
      setTitle('');
      setSlug('');
      setReelCode('');
      setPriceInr('');
      setCurrency('INR');
      setOriginalPriceInr('');
      setCategoryId(selectableCategories[0]?.id || 'cat-home');
      setBrand(brands[0]?.name || '');
      setCountryCode('GLOBAL');
      setImageUrl(BUILTIN_PRODUCT_IMAGES[0].url);
      setGalleryUrlsText('');
      setHighlightTag('Trending on Reels');
      setDescription('');
      setSpecsText('');
      setInstagramPostUrl('');
      setReelUrl('');
      setDestinationUrl('https://');
      setShoppingLinkType('amazon');
      setCtaLabel('Buy Now');
      setStatus('active');
      setListingDuration('1_year');
      setCustomDurationDays('30');
      setIsViral(false);
      setIsLatest(true);
      setIsTop(false);
      setIsTrending(true);
      setIsFeatured(false);
      setIsPinned(false);
      setIsVisible(true);
      setSeoTitle('');
      setSeoDescription('');
    }
  }, [isOpen, editingProduct]);

  if (!isOpen) return null;

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const uploadedUrl = await onUploadImage(file);
      setImageUrl(uploadedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedPrice = Number(priceInr);
    const parsedMrp = originalPriceInr ? Number(originalPriceInr) : undefined;
    if (!title.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Enter a valid product title and price.');
      return;
    }
    if (!imageUrl.trim()) {
      setError('Please provide an external image URL or upload a product image.');
      return;
    }
    if (!destinationUrl.trim().startsWith('http')) {
      setError('Shopping Destination URL must start with http:// or https://.');
      return;
    }

    const parsedGallery = galleryUrlsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await onSave({
        slug: slug.trim() || undefined,
        reelCode: reelCode.trim().replace(/^#/, '') || undefined,
        title: title.trim(),
        priceInr: Number(parsedPrice.toFixed(2)),
        currency,
        originalPriceInr:
          parsedMrp && parsedMrp > parsedPrice ? Number(parsedMrp.toFixed(2)) : undefined,
        categoryId,
        brand: brand.trim() || undefined,
        countryCode: countryCode || 'GLOBAL',
        imageUrl: imageUrl.trim(),
        galleryUrls: parsedGallery.length > 0 ? parsedGallery : undefined,
        highlightTag: highlightTag.trim() || 'Trending on Reels',
        description: description.trim(),
        specs: specsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        instagramPostUrl: instagramPostUrl.trim() || undefined,
        reelUrl: reelUrl.trim() || undefined,
        destinationUrl: destinationUrl.trim(),
        shoppingLinkType,
        ctaLabel,
        status,
        listingDuration,
        customDurationDays:
          listingDuration === 'custom' ? Math.max(1, Number(customDurationDays) || 30) : undefined,
        isViral,
        viralOverride: isViral ? 'approved' : 'auto',
        isLatest,
        latestOverride: isLatest ? 'included' : 'excluded',
        isTop,
        topOverride: isTop ? 'promoted' : 'auto',
        isTrending,
        isFeatured,
        isPinned,
        isVisible: status === 'draft' ? false : isVisible,
        seoTitle: seoTitle.trim() || undefined,
        seoDescription: seoDescription.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-slate-900">
            {editingProduct ? 'Edit Product' : 'Add Global Product'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              {error}
            </div>
          )}

          {editingProduct && (
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Original Created Date:{' '}
                <strong className="text-slate-900 tabular-nums">
                  {formatShortDate(editingProduct.createdAt)}
                </strong>
                {editingProduct.expiresAt && (
                  <>
                    {' '}
                    · Auto-Archive:{' '}
                    <strong className="text-slate-900 tabular-nums">
                      {formatShortDate(editingProduct.expiresAt)}
                    </strong>
                  </>
                )}
              </span>
              <span className="text-slate-500">Original createdAt preserved on edit</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Magnetic Levitating 3D Moon Lamp"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Reel Code (e.g. 01)
              </label>
              <input
                type="text"
                value={reelCode}
                onChange={(e) => setReelCode(e.target.value)}
                placeholder="Auto if blank"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-indigo-500"
              >
                {selectableCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Brand</label>
              <input
                list="sofriday-brands-list"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Select or enter brand"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
              <datalist id="sofriday-brands-list">
                {brands.map((b) => (
                  <option key={b.id} value={b.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Country</label>
              <select
                value={countryCode}
                onChange={(e) => {
                  const next = e.target.value;
                  setCountryCode(next);
                  const matched = countries.find((c) => c.code === next);
                  if (matched && !editingProduct) setCurrency(matched.currency);
                }}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-indigo-500"
              >
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-indigo-500"
              >
                {CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Selling Price ({currency}) *
              </label>
              <input
                type="number"
                required
                min={0.01}
                step="any"
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                placeholder="2499"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Original Price (Optional)
              </label>
              <input
                type="number"
                min={0.01}
                step="any"
                value={originalPriceInr}
                onChange={(e) => setOriginalPriceInr(e.target.value)}
                placeholder="3499"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Image URL + File Upload + Studio Gallery */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">
              Product Image URL (External CDN URL Recommended) or Upload *
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://cdn.example.com/product.jpg"
                className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
              <label className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {BUILTIN_PRODUCT_IMAGES.map((img) => {
                const selected = imageUrl === img.url;
                return (
                  <button
                    key={img.url}
                    type="button"
                    onClick={() => setImageUrl(img.url)}
                    title={img.label}
                    className={`relative w-14 h-11 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                      selected ? 'border-indigo-600 ring-2 ring-indigo-500/20' : 'border-slate-200'
                    }`}
                  >
                    <img src={img.url} alt={img.label} className="w-full h-full object-cover" />
                    {selected && (
                      <span className="absolute inset-0 bg-indigo-600/25 flex items-center justify-center">
                        <Check className="w-4 h-4 text-white drop-shadow" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Instagram & Shopping Links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Shopping Destination URL *
              </label>
              <input
                type="url"
                required
                value={destinationUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  setDestinationUrl(val);
                  if (val.startsWith('http')) {
                    setShoppingLinkType(detectShoppingLinkType(val));
                  }
                }}
                placeholder="https://www.amazon.in/..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Store Link Type
                </label>
                <select
                  value={shoppingLinkType}
                  onChange={(e) => setShoppingLinkType(e.target.value as ShoppingLinkType)}
                  className="w-full h-11 px-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="amazon">Amazon</option>
                  <option value="flipkart">Flipkart</option>
                  <option value="meesho">Meesho</option>
                  <option value="other_store">Other Store</option>
                  <option value="custom">Custom URL</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  CTA Label
                </label>
                <select
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value as CtaLabel)}
                  className="w-full h-11 px-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="Buy Now">Buy Now</option>
                  <option value="Check Deal">Check Deal</option>
                  <option value="Shop Now">Shop Now</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Instagram Post URL (Optional)
              </label>
              <input
                type="url"
                value={instagramPostUrl}
                onChange={(e) => setInstagramPostUrl(e.target.value)}
                placeholder="https://www.instagram.com/p/..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Instagram Reel / Video URL (Optional)
              </label>
              <input
                type="url"
                value={reelUrl}
                onChange={(e) => setReelUrl(e.target.value)}
                placeholder="https://www.instagram.com/reel/..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Listing Status & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Product Status
              </label>
              <select
                value={status}
                onChange={(e) => {
                  const next = e.target.value as ProductStatus;
                  setStatus(next);
                  setIsVisible(next !== 'draft');
                }}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-indigo-500"
              >
                <option value="active">Active (Live)</option>
                <option value="draft">Draft (Hidden)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Listing Duration
              </label>
              <select
                value={listingDuration}
                onChange={(e) => setListingDuration(e.target.value as ListingDurationOption)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-indigo-500"
              >
                <option value="1_year">1 Year (Standard)</option>
                <option value="1_week">1 Week</option>
                <option value="2_weeks">2 Weeks</option>
                <option value="1_month">1 Month</option>
                <option value="3_months">3 Months</option>
                <option value="custom">Custom Days</option>
              </select>
            </div>

            {listingDuration === 'custom' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Custom Duration (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDurationDays}
                  onChange={(e) => setCustomDurationDays(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-indigo-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Highlight Tag
                </label>
                <input
                  type="text"
                  value={highlightTag}
                  onChange={(e) => setHighlightTag(e.target.value)}
                  placeholder="Trending on Reels"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe why this product went viral and its key benefits..."
                className="w-full p-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Key Specs (One per line)
              </label>
              <textarea
                rows={3}
                value={specsText}
                onChange={(e) => setSpecsText(e.target.value)}
                placeholder={'USB-C fast charging\nSilent magnetic motor'}
                className="w-full p-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Additional Gallery Image URLs (Optional, one URL per line)
            </label>
            <textarea
              rows={2}
              value={galleryUrlsText}
              onChange={(e) => setGalleryUrlsText(e.target.value)}
              placeholder="https://cdn.example.com/angle-2.jpg"
              className="w-full p-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Discovery Placement Flags */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
            <p className="text-xs font-semibold text-slate-700">
              Discovery Sections &amp; Visibility Controls
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isViral}
                  onChange={(e) => setIsViral(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                />
                <span>Approve Viral</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isLatest}
                  onChange={(e) => setIsLatest(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                />
                <span>Show in Latest</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isTop}
                  onChange={(e) => setIsTop(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                />
                <span>Promote to Top</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isTrending}
                  onChange={(e) => setIsTrending(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                />
                <span>Trending</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                />
                <span>Featured</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                />
                <span>Pin to Top</span>
              </label>
            </div>
          </div>

          {/* Optional SEO Overrides */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Custom URL Slug (Optional)
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="auto-generated-from-title"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                SEO Title Override (Optional)
              </label>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder="Leave blank to use product name"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                SEO Meta Description (Optional)
              </label>
              <input
                type="text"
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                placeholder="Custom search engine snippet description..."
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="h-11 px-5 rounded-xl bg-[#0F172A] hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingProduct ? 'Save Changes' : 'Create Product'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
