import {
  ArrowUpRight,
  Check,
  Film,
  Image as ImageIcon,
  ImageOff,
  Play,
  Share2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Product } from '../types/store';
import { formatInr, getReelPreviewInfo, isSafeClientUrl } from '../utils/formatters';

interface ProductModalProps {
  product: Product | null;
  categoryName: string;
  onClose: () => void;
  onBuyClick: (product: Product) => void;
}

export function ProductModal({
  product,
  categoryName,
  onClose,
  onBuyClick,
}: ProductModalProps) {
  const [activeMedia, setActiveMedia] = useState<'photo' | 'reel'>('photo');
  const [imgError, setImgError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActiveMedia('photo');
    setImgError(false);
    setCopied(false);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  if (!product) return null;

  const reelInfo = getReelPreviewInfo(product.reelUrl);
  const canShowImage = !imgError && isSafeClientUrl(product.imageUrl, true);
  const hasSafeBuyUrl = isSafeClientUrl(product.destinationUrl, false);
  const savings =
    product.originalPriceInr && product.originalPriceInr > product.priceInr
      ? Math.round(((product.originalPriceInr - product.priceInr) / product.originalPriceInr) * 100)
      : 0;

  const handleShare = async () => {
    const codePrefix = product.reelCode ? `#${product.reelCode} ` : '';
    const shareText = `${codePrefix}${product.title} — ${formatInr(product.priceInr)}`;
    const shareUrl = `${window.location.origin}/?p=${encodeURIComponent(product.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.title, text: shareText, url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/70"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Mobile Drag Bar & Close */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 bg-white/95 backdrop-blur-sm border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 truncate">
            {product.reelCode && (
              <>
                <span className="font-mono font-semibold text-slate-900">
                  #{product.reelCode}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="text-indigo-600">{product.highlightTag}</span>
            {categoryName && (
              <>
                <span aria-hidden="true">·</span>
                <span>{categoryName}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-5 sm:p-6">
          {/* Left Column: Image / Reel Preview */}
          <div className="flex flex-col gap-3">
            <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-50 border border-slate-200/70 relative">
              {activeMedia === 'reel' && reelInfo ? (
                reelInfo.kind === 'youtube' && reelInfo.embedUrl ? (
                  <iframe
                    src={reelInfo.embedUrl}
                    title={`${product.title} video preview`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : reelInfo.kind === 'video' && reelInfo.embedUrl ? (
                  <video
                    src={reelInfo.embedUrl}
                    controls
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F3EEFF] via-white to-[#E6F2FF]">
                    <div className="w-14 h-14 rounded-2xl bg-white shadow-sm border border-slate-200 flex items-center justify-center mb-3 text-rose-500">
                      <Play className="w-6 h-6 fill-rose-500" />
                    </div>
                    <p className="font-display font-semibold text-sm text-slate-900">
                      Watch Viral Reel Clip
                    </p>
                    <p className="text-xs text-slate-500 mt-1 mb-4 max-w-xs">
                      Preview this gadget in action directly on the creator&apos;s reel link.
                    </p>
                    <a
                      href={reelInfo.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-indigo-600 transition-colors"
                    >
                      <span>Open Reel Video</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )
              ) : canShowImage ? (
                <img
                  src={product.imageUrl}
                  alt={product.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
                  <ImageOff className="w-8 h-8 text-slate-300" />
                  <span className="text-xs text-slate-500">{product.title}</span>
                </div>
              )}
            </div>

            {/* Media Switcher (Photo vs Reel) */}
            {reelInfo && (
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveMedia('photo')}
                  className={`flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    activeMedia === 'photo'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Product Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMedia('reel')}
                  className={`flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    activeMedia === 'reel'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Reel Preview</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Info, Specs & Buy Module */}
          <div className="flex flex-col justify-between gap-5">
            <div>
              <h2
                id="product-modal-title"
                className="font-display font-bold text-xl sm:text-2xl text-slate-900 leading-snug"
              >
                {product.title}
              </h2>

              <div className="mt-3 flex items-baseline gap-2.5 flex-wrap">
                <span className="font-display font-extrabold text-2xl text-slate-900 tabular-nums">
                  {formatInr(product.priceInr)}
                </span>
                {product.originalPriceInr && product.originalPriceInr > product.priceInr && (
                  <>
                    <span className="text-sm text-slate-400 line-through tabular-nums">
                      {formatInr(product.originalPriceInr)}
                    </span>
                    <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                      Save {savings}%
                    </span>
                  </>
                )}
              </div>

              <p className="mt-4 text-sm text-slate-600 leading-relaxed">{product.description}</p>

              {product.specs && product.specs.length > 0 && (
                <div className="mt-5 pt-4 border-t border-slate-100">
                  <h3 className="text-xs font-semibold text-slate-900 mb-2.5">Key Highlights</h3>
                  <ul className="space-y-1.5">
                    {product.specs.map((spec, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-600">
                        <Check className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{spec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2.5 pt-2">
              {hasSafeBuyUrl && (
                <a
                  href={product.destinationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onBuyClick(product)}
                  className="flex-1 inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-[#0F172A] hover:bg-indigo-600 text-white text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <span>{product.ctaLabel || 'Buy Now'}</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              )}

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share product"
                className="h-12 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
