import { ArrowUpRight, Film, ImageOff, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AdItem } from '../types/store';
import { getReelPreviewInfo, isSafeClientUrl } from '../utils/formatters';

interface AdBannerProps {
  ad: AdItem;
  onView: (adId: string) => void;
  onClick: (adId: string) => void;
}

export function AdBanner({ ad, onView, onClick }: AdBannerProps) {
  const [imgError, setImgError] = useState(false);
  const trackedRef = useRef<string | null>(null);

  useEffect(() => {
    setImgError(false);
  }, [ad.mediaUrl, ad.posterUrl]);

  useEffect(() => {
    if (trackedRef.current !== ad.id) {
      trackedRef.current = ad.id;
      onView(ad.id);
    }
  }, [ad.id, onView]);

  const hasTarget = isSafeClientUrl(ad.targetUrl, false);
  const hasSafeMedia = isSafeClientUrl(ad.mediaUrl, true);
  const hasSafePoster = isSafeClientUrl(ad.posterUrl, true);
  const videoInfo = ad.type === 'video' ? getReelPreviewInfo(ad.mediaUrl) : null;
  const isDirectVideoFile =
    ad.type === 'video' &&
    hasSafeMedia &&
    (/\.(mp4|webm|ogg)(\?.*)?$/i.test(ad.mediaUrl) || ad.mediaUrl.startsWith('/uploads/'));

  return (
    <section
      aria-label={`Sponsored promotion: ${ad.title}`}
      className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Media Frame */}
        <div className="lg:col-span-7 relative aspect-video lg:aspect-auto lg:min-h-[240px] bg-slate-950 overflow-hidden">
          {ad.type === 'video' ? (
            isDirectVideoFile ? (
              <video
                src={ad.mediaUrl}
                poster={hasSafePoster ? ad.posterUrl : undefined}
                controls
                playsInline
                autoPlay={Boolean(ad.autoplayVideo)}
                muted={Boolean(ad.autoplayVideo)}
                loop={Boolean(ad.autoplayVideo)}
                className="w-full h-full object-cover max-h-[340px]"
              />
            ) : videoInfo?.kind === 'youtube' && videoInfo.embedUrl ? (
              <iframe
                src={videoInfo.embedUrl}
                title={ad.title}
                className="w-full h-full min-h-[240px]"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center p-6 text-center relative bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white">
                {hasSafePoster && !imgError && (
                  <img
                    src={ad.posterUrl}
                    alt={ad.title}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="absolute inset-0 w-full h-full object-cover opacity-45"
                  />
                )}
                <div className="relative z-10 flex flex-col items-center">
                  <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center mb-2.5">
                    <Play className="w-5 h-5 fill-white text-white" />
                  </div>
                  <p className="text-xs font-medium text-white/90 mb-3">
                    Watch Featured Video Ad
                  </p>
                  {hasSafeMedia && (
                    <a
                      href={ad.mediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onClick(ad.id)}
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-white text-slate-900 text-xs font-semibold hover:bg-indigo-50 transition-colors"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>Open Video</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            )
          ) : hasSafeMedia && !imgError ? (
            hasTarget ? (
              <a
                href={ad.targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onClick(ad.id)}
                className="block w-full h-full group"
              >
                <img
                  src={ad.mediaUrl}
                  alt={ad.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full max-h-[340px] object-cover group-hover:scale-[1.01] transition-transform duration-300"
                />
              </a>
            ) : (
              <img
                src={ad.mediaUrl}
                alt={ad.title}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full max-h-[340px] object-cover"
              />
            )
          ) : (
            <div className="w-full h-full min-h-[200px] bg-slate-100 flex flex-col items-center justify-center gap-2 text-slate-400">
              <ImageOff className="w-7 h-7" />
              <span className="text-xs font-medium text-slate-500">{ad.title}</span>
            </div>
          )}
        </div>

        {/* Copy & Call To Action */}
        <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4 bg-white">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 mb-1.5">
              <span>Sponsored</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500">
                {ad.type === 'video' ? 'Video Ad' : 'Featured Offer'}
              </span>
            </div>
            <h3 className="font-display font-bold text-lg sm:text-xl text-slate-900 leading-snug">
              {ad.title}
            </h3>
            {ad.subtitle && (
              <p className="text-sm text-slate-600 mt-2 leading-relaxed line-clamp-3">
                {ad.subtitle}
              </p>
            )}
          </div>

          {hasTarget && (
            <div>
              <a
                href={ad.targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onClick(ad.id)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 rounded-xl bg-[#0F172A] hover:bg-indigo-600 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span>{ad.ctaLabel || 'Shop Now'}</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
