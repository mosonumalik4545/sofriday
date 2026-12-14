import { Search, ShieldCheck, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext';
import type { SiteSettings } from '../types/store';
import { isSafeClientUrl } from '../utils/formatters';

export type AppDiscoveryRoute =
  | 'home'
  | 'viral'
  | 'latest'
  | 'top'
  | 'trending'
  | 'categories'
  | 'search'
  | 'product'
  | 'admin';

interface HeaderProps {
  settings: SiteSettings;
  activeRoute: AppDiscoveryRoute;
  onNavigate: (route: AppDiscoveryRoute) => void;
}

export function Header({ settings, activeRoute, onNavigate }: HeaderProps) {
  const { t } = useStore();
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [settings.logoUrl]);

  const hasCustomLogo = !logoError && isSafeClientUrl(settings.logoUrl, true);
  const isAdmin = activeRoute === 'admin';

  const navLinks: { id: AppDiscoveryRoute; label: string }[] = [
    { id: 'home', label: t.navHome },
    { id: 'viral', label: t.navViral },
    { id: 'latest', label: t.navLatest },
    { id: 'top', label: t.navTop },
    { id: 'trending', label: t.navTrending },
    { id: 'categories', label: t.navCategories },
    { id: 'search', label: t.navSearch },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg py-1"
        >
          {hasCustomLogo ? (
            <img
              src={settings.logoUrl}
              alt={settings.brandName}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="h-10 w-10 rounded-full object-contain shadow-sm shrink-0"
            />
          ) : (
            <span className="h-8 w-8 rounded-lg bg-[#0F172A] text-white font-display font-bold text-sm flex items-center justify-center tracking-tight">
              {settings.brandName.slice(0, 2).toUpperCase()}
            </span>
          )}
          <span className="font-display font-bold text-lg tracking-tight text-slate-900">
            {settings.brandName}
          </span>
        </button>

        {/* Zone 2: Horizontal Primary Navigation (Single Row) */}
        {!isAdmin ? (
          <nav
            aria-label="Primary discovery navigation"
            className="hidden lg:flex items-center gap-1 min-w-0"
          >
            {navLinks.map((item) => {
              const isCurrent = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`px-3 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    isCurrent
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        ) : (
          <div className="hidden sm:flex flex-1 items-center justify-center">
            <span className="text-sm font-medium text-slate-500">Store Control Center</span>
          </div>
        )}

        {/* Zone 3: Quick Search Trigger + Admin / Store Action */}
        <div className="flex items-center gap-2 shrink-0">
          {!isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('search')}
              aria-label={t.navSearch}
              className={`lg:hidden inline-flex items-center justify-center h-10 w-10 rounded-xl border transition-colors ${
                activeRoute === 'search'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate(isAdmin ? 'home' : 'admin')}
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isAdmin
                ? 'bg-slate-100 text-slate-900 hover:bg-slate-200 border border-slate-200'
                : 'bg-[#0F172A] text-white hover:bg-slate-800'
            }`}
          >
            {!isAdmin ? (
              <>
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{t.adminButton}</span>
              </>
            ) : (
              <>
                <Store className="w-4 h-4" aria-hidden="true" />
                <span>{t.viewStoreButton}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact single-row horizontal discovery bar for tablet screens (< lg) */}
      {!isAdmin && (
        <div className="lg:hidden border-t border-slate-100 bg-white/90 px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {navLinks.map((item) => {
            const isCurrent = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isCurrent
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 bg-slate-100/70'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
