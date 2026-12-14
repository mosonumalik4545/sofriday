import { Flame, Heart, Instagram, MessageCircle, Search, X } from 'lucide-react';
import type { RefObject } from 'react';
import type { SiteSettings } from '../types/store';
import { isSafeClientUrl } from '../utils/formatters';

interface HeroBannerProps {
  settings: SiteSettings;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
}

export function HeroBanner({
  settings,
  searchQuery,
  onSearchChange,
  searchInputRef,
}: HeroBannerProps) {
  const fromColor = settings.bannerGradientFrom || '#F3EEFF';
  const toColor = settings.bannerGradientTo || '#E6F2FF';
  const hasInstagram = isSafeClientUrl(settings.instagramUrl, false);
  const hasWhatsapp = isSafeClientUrl(settings.whatsappUrl, false);

  return (
    <section
      className="relative overflow-hidden border-b border-slate-200/70"
      style={{
        background: `linear-gradient(135deg, ${fromColor} 0%, ${toColor} 100%)`,
      }}
    >
      {/* Subtle soft ambient glow orbs */}
      <div
        className="pointer-events-none absolute -top-20 -left-20 w-72 h-72 rounded-full opacity-50 blur-3xl"
        style={{ background: 'rgba(167, 139, 250, 0.25)' }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -right-16 w-80 h-80 rounded-full opacity-50 blur-3xl"
        style={{ background: 'rgba(96, 165, 250, 0.25)' }}
        aria-hidden="true"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
        {/* Decorative floating social-media badges (desktop & tablet framing) */}
        {settings.showHeroBadges !== false && settings.heroLeftBadge && (
          <div
            className="hidden md:flex items-center gap-2 bg-white/90 backdrop-blur-sm border border-white shadow-sm rounded-2xl px-3.5 py-2 absolute left-8 top-10 -rotate-3 select-none"
            aria-hidden="true"
          >
            <span className="w-7 h-7 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center">
              <Heart className="w-4 h-4 fill-rose-500" />
            </span>
            <span className="text-xs font-semibold text-slate-800 tabular-nums">
              {settings.heroLeftBadge}
            </span>
          </div>
        )}

        {settings.showHeroBadges !== false && settings.heroRightBadge && (
          <div
            className="hidden md:flex items-center gap-2 bg-white/90 backdrop-blur-sm border border-white shadow-sm rounded-2xl px-3.5 py-2 absolute right-10 top-12 rotate-3 select-none"
            aria-hidden="true"
          >
            <span className="w-7 h-7 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center">
              <Flame className="w-4 h-4 fill-amber-500" />
            </span>
            <span className="text-xs font-semibold text-slate-800 tabular-nums">
              {settings.heroRightBadge}
            </span>
          </div>
        )}

        <div className="max-w-3xl mx-auto text-center">
          <h1 className="font-display font-extrabold tracking-tight text-slate-900 text-3xl sm:text-5xl lg:text-[3.25rem] leading-[1.12] [text-wrap:balance]">
            {settings.heroTitlePrefix}{' '}
            <span
              className="bg-clip-text text-transparent"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #F58529 0%, #DD2A7B 42%, #8134AF 76%, #515BD4 100%)',
              }}
            >
              {settings.heroTitleHighlight}
            </span>
          </h1>

          <p className="mt-3.5 text-sm sm:text-base text-slate-600 max-w-xl mx-auto leading-relaxed">
            {settings.heroSubtitle}
          </p>

          {/* Prominent Centered White Search Input */}
          <div className="mt-7 max-w-xl mx-auto">
            <div className="relative flex items-center bg-white rounded-2xl shadow-md shadow-indigo-950/5 border border-white/90 focus-within:ring-2 focus-within:ring-indigo-500/25 focus-within:border-indigo-300 transition-all">
              <Search
                className="w-5 h-5 text-slate-400 ml-4 shrink-0 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={settings.searchPlaceholderHero || 'Search viral product or #01...'}
                aria-label="Search viral products"
                className="w-full h-13 sm:h-14 px-3.5 text-sm sm:text-base text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="mr-2 p-2 text-slate-400 hover:text-slate-700 rounded-xl min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {(hasInstagram || hasWhatsapp) && (
              <div className="mt-4 flex items-center justify-center gap-4 text-xs font-medium text-slate-600 flex-wrap">
                {hasInstagram && (
                  <a
                    href={settings.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-pink-600 transition-colors"
                  >
                    <Instagram className="w-3.5 h-3.5 text-pink-600" aria-hidden="true" />
                    <span>{settings.instagramHandle || 'Follow on Instagram'}</span>
                  </a>
                )}
                {hasInstagram && hasWhatsapp && (
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                )}
                {hasWhatsapp && (
                  <a
                    href={settings.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-emerald-700 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>{settings.whatsappLabel || 'WhatsApp Help'}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
