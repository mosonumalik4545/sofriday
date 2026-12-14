import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bookmark,
  Clock,
  Flame,
  FolderKanban,
  Globe2,
  Instagram,
  MessageCircle,
  Search,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext';
import type { Product, SupportedLocale } from '../types/store';
import {
  getLifetimePopularityScore,
  getProductAgeSectionId,
  getRollingStats,
  isProductExpired,
  isQualifiedLatestProduct,
  isQualifiedTopProduct,
  isQualifiedViralProduct,
  isSafeClientUrl,
  PRODUCT_AGE_SECTIONS,
  sortProductsByCreatedAtDesc,
  type ProductAgeSectionId,
} from '../utils/formatters';
import { LOCALE_OPTIONS } from '../utils/i18n';
import { AdBanner } from './AdBanner';
import { CategoryPills } from './CategoryPills';
import type { AppDiscoveryRoute } from './Header';
import { HeroBanner } from './HeroBanner';
import { MobileBottomNav, type MobileTab } from './MobileBottomNav';
import { ProductCard } from './ProductCard';

interface StorefrontViewProps {
  activeRoute: Exclude<AppDiscoveryRoute, 'product' | 'admin'>;
  onNavigateRoute: (route: AppDiscoveryRoute) => void;
  onOpenProduct: (product: Product) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategoryId?: string;
  onSelectCategoryChange?: (categoryId: string) => void;
}

type HomeExpandedSection = null | 'saved';

type TopPeriod = 7 | 30 | 'all';
type SortOption = 'latest' | 'popular' | 'viewed' | 'clicked' | 'price_asc' | 'price_desc';

const LATEST_HOME_LIMIT = 4;
const ALL_PRODUCTS_PAGE_SIZE = 8;

export function StorefrontView({
  activeRoute,
  onNavigateRoute,
  onOpenProduct,
  searchQuery,
  onSearchChange,
  selectedCategoryId,
  onSelectCategoryChange,
}: StorefrontViewProps) {
  const {
    store,
    savedIds,
    toggleSaved,
    trackClick,
    trackAdView,
    trackAdClick,
    selectedCountry,
    setSelectedCountry,
    locale,
    setLocale,
    t,
  } = useStore();

  const [localCategoryId, setLocalCategoryId] = useState<string>('cat-latest');
  const activeCategoryId = selectedCategoryId || localCategoryId;
  const setActiveCategoryId = (id: string) => {
    setLocalCategoryId(id);
    onSelectCategoryChange?.(id);
  };

  const [expandedSection, setExpandedSection] = useState<HomeExpandedSection>(null);
  const [allVisibleCount, setAllVisibleCount] = useState<number>(ALL_PRODUCTS_PAGE_SIZE);
  const [topPeriod, setTopPeriod] = useState<TopPeriod>(7);
  const [ageSectionFilter, setAgeSectionFilter] = useState<ProductAgeSectionId | 'all'>('all');
  const [showCategorySheet, setShowCategorySheet] = useState(false);

  // Advanced Search page filters
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [onlyInstagram, setOnlyInstagram] = useState(false);
  const [onlyViral, setOnlyViral] = useState(false);
  const [onlyLatest, setOnlyLatest] = useState(false);
  const [onlyTop, setOnlyTop] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('latest');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const contentTopRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setExpandedSection(null);
    setAllVisibleCount(ALL_PRODUCTS_PAGE_SIZE);
  }, [activeRoute, selectedCountry]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of store.categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [store.categories]);

  const activeCategory = useMemo(
    () => store.categories.find((c) => c.id === activeCategoryId),
    [store.categories, activeCategoryId]
  );

  // Visible active non-expired products (deduplicated & filtered by Country global preference)
  const activeProducts = useMemo(() => {
    const visibleCatIds = new Set(
      store.categories.filter((c) => c.visible && !c.isAllCategory).map((c) => c.id)
    );
    const now = new Date();
    const seenIds = new Set<string>();
    const filtered = store.products.filter((p) => {
      if (!p || !p.id || seenIds.has(p.id)) return false;
      if (
        p.isArchived ||
        p.status === 'archived' ||
        p.status === 'draft' ||
        p.isVisible === false ||
        isProductExpired(p, now)
      ) {
        return false;
      }
      if (
        !visibleCatIds.has(p.categoryId) &&
        store.categories.some((c) => c.id === p.categoryId)
      ) {
        return false;
      }
      if (selectedCountry && selectedCountry !== 'ALL') {
        const pCountry = (p.countryCode || 'GLOBAL').toUpperCase();
        if (pCountry !== selectedCountry && pCountry !== 'GLOBAL') return false;
      }
      seenIds.add(p.id);
      return true;
    });
    return sortProductsByCreatedAtDesc(filtered);
  }, [store.products, store.categories, selectedCountry]);

  // Helper to filter a subset by active category & live search text
  const filterByCategoryAndQuery = (list: Product[], applyCategory = true): Product[] => {
    const rawQ = searchQuery.trim().toLowerCase();
    const cleanCodeQuery = rawQ.replace(/^#/, '');

    return list.filter((product) => {
      if (applyCategory && activeCategory && !activeCategory.isAllCategory) {
        if (product.categoryId !== activeCategory.id) return false;
      }
      if (rawQ) {
        const catName = (categoryMap.get(product.categoryId) || '').toLowerCase();
        const code = (product.reelCode || '').toLowerCase();
        if (rawQ.startsWith('#') && code) {
          return code === cleanCodeQuery || code.includes(cleanCodeQuery);
        }
        const haystack =
          `${code} #${code} ${product.title} ${product.brand || ''} ${product.highlightTag} ${product.description} ${catName}`.toLowerCase();
        if (!haystack.includes(rawQ)) return false;
      }
      return true;
    });
  };

  // Compute all 10 discovery section datasets
  const sectionsData = useMemo(() => {
    const nowMs = Date.now();
    const base = activeProducts;

    // 1. Instagram Viral Products (rolling 7d popularity >= threshold OR admin-approved)
    const viral = [...base]
      .filter((p) => isQualifiedViralProduct(p, nowMs))
      .sort((a, b) => {
        const scoreDiff =
          getRollingStats(b, 7, nowMs).popularityScore -
          getRollingStats(a, 7, nowMs).popularityScore;
        if (scoreDiff !== 0) return scoreDiff;
        return getLifetimePopularityScore(b) - getLifetimePopularityScore(a);
      });

    // 2. Latest Products (newest published active products first; fall back to all sorted active if needed)
    const eligibleLatest = sortProductsByCreatedAtDesc(
      base.filter((p) => p.latestOverride !== 'excluded')
    );
    const latest = eligibleLatest.length > 0 ? eligibleLatest : sortProductsByCreatedAtDesc(base);

    // 3. Top Products (respects Weekly 7d / Monthly 30d / All Time)
    const top = [...base]
      .filter((p) => isQualifiedTopProduct(p, topPeriod, nowMs))
      .sort((a, b) => {
        if (topPeriod === 'all') {
          const scoreA = (a.buyClicks || 0) * 3 + (a.instagramClicks || 0) * 2 + (a.views || 0);
          const scoreB = (b.buyClicks || 0) * 3 + (b.instagramClicks || 0) * 2 + (b.views || 0);
          return scoreB - scoreA;
        }
        const rA = getRollingStats(a, topPeriod, nowMs);
        const rB = getRollingStats(b, topPeriod, nowMs);
        const diff = rB.popularityScore - rA.popularityScore;
        if (diff !== 0) return diff;
        return getLifetimePopularityScore(b) - getLifetimePopularityScore(a);
      });

    // 4. Trending Products
    const trending = [...base]
      .filter((p) => p.isTrending)
      .sort((a, b) => getLifetimePopularityScore(b) - getLifetimePopularityScore(a));

    // 5. All Active Products (new and old active non-expired products, newest first)
    const recentlyAdded = sortProductsByCreatedAtDesc(base);

    // 6. Saved items
    const saved = sortProductsByCreatedAtDesc(base.filter((p) => savedIds.includes(p.id)));

    return {
      viral,
      latest,
      top,
      trending,
      recentlyAdded,
      saved,
    };
  }, [activeProducts, topPeriod, savedIds]);

  // Brands available across store & products for Advanced Search
  const availableBrands = useMemo(() => {
    const names = new Set<string>();
    (store.brands || []).filter((b) => b.visible).forEach((b) => names.add(b.name));
    activeProducts.forEach((p) => {
      if (p.brand && p.brand.trim()) names.add(p.brand.trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [store.brands, activeProducts]);

  // Visible countries
  const visibleCountries = useMemo(
    () => (store.countries || []).filter((c) => c.visible),
    [store.countries]
  );

  // Category counts for Explore Categories section
  const categoryCards = useMemo(() => {
    return store.categories
      .filter((c) => c.visible && !c.isAllCategory)
      .sort((a, b) => a.order - b.order)
      .map((cat) => ({
        category: cat,
        count: activeProducts.filter((p) => p.categoryId === cat.id).length,
      }));
  }, [store.categories, activeProducts]);

  // Advanced search filtered & sorted list
  const advancedSearchResults = useMemo(() => {
    const minP = minPrice.trim() ? Number(minPrice) : null;
    const maxP = maxPrice.trim() ? Number(maxPrice) : null;
    const base = filterByCategoryAndQuery(activeProducts, true).filter((p) => {
      if (brandFilter !== 'all' && (p.brand || '') !== brandFilter) return false;
      if (minP !== null && Number.isFinite(minP) && p.priceInr < minP) return false;
      if (maxP !== null && Number.isFinite(maxP) && p.priceInr > maxP) return false;
      if (
        onlyInstagram &&
        !isSafeClientUrl(p.instagramPostUrl, false) &&
        !isSafeClientUrl(p.reelUrl, false)
      ) {
        return false;
      }
      if (onlyViral && !isQualifiedViralProduct(p)) return false;
      if (onlyLatest && !isQualifiedLatestProduct(p)) return false;
      if (onlyTop && !isQualifiedTopProduct(p, 'all')) return false;
      return true;
    });

    const copy = [...base];
    switch (sortBy) {
      case 'popular':
        return copy.sort((a, b) => getLifetimePopularityScore(b) - getLifetimePopularityScore(a));
      case 'viewed':
        return copy.sort((a, b) => (b.views || 0) - (a.views || 0));
      case 'clicked':
        return copy.sort(
          (a, b) =>
            (b.buyClicks || 0) +
            (b.instagramClicks || 0) -
            ((a.buyClicks || 0) + (a.instagramClicks || 0))
        );
      case 'price_asc':
        return copy.sort((a, b) => (a.priceInr || 0) - (b.priceInr || 0));
      case 'price_desc':
        return copy.sort((a, b) => (b.priceInr || 0) - (a.priceInr || 0));
      default:
        return sortProductsByCreatedAtDesc(copy);
    }
  }, [
    activeProducts,
    activeCategory,
    searchQuery,
    brandFilter,
    minPrice,
    maxPrice,
    onlyInstagram,
    onlyViral,
    onlyLatest,
    onlyTop,
    sortBy,
  ]);

  // Ads
  const activeAds = useMemo(() => (store.ads || []).filter((ad) => ad.isActive), [store.ads]);
  const topAds = useMemo(() => activeAds.filter((ad) => ad.placement === 'top_banner'), [activeAds]);
  const bottomAds = useMemo(() => activeAds.filter((ad) => ad.placement === 'bottom_banner'), [activeAds]);

  const hasInstagram = isSafeClientUrl(store.settings.instagramUrl, false);
  const hasWhatsapp = isSafeClientUrl(store.settings.whatsappUrl, false);

  const handleMobileTab = (tab: MobileTab) => {
    if (tab === 'home') {
      onNavigateRoute('home');
      setActiveCategoryId('cat-latest');
      setExpandedSection(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tab === 'search') {
      onNavigateRoute('search');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tab === 'explore') {
      onNavigateRoute('viral');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tab === 'categories') {
      setShowCategorySheet(true);
    } else if (tab === 'deals') {
      onNavigateRoute('top');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const activeMobileTab: MobileTab =
    activeRoute === 'search'
      ? 'search'
      : activeRoute === 'viral' || activeRoute === 'trending'
        ? 'explore'
        : activeRoute === 'categories'
          ? 'categories'
          : activeRoute === 'top'
            ? 'deals'
            : 'home';

  const resetAllFilters = () => {
    onSearchChange('');
    setActiveCategoryId('cat-latest');
    setBrandFilter('all');
    setSelectedCountry('ALL');
    setMinPrice('');
    setMaxPrice('');
    setOnlyInstagram(false);
    setOnlyViral(false);
    setOnlyLatest(false);
    setOnlyTop(false);
    setAgeSectionFilter('all');
    setExpandedSection(null);
  };

  if (store.settings.maintenanceMode) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-8 sm:p-12">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            {store.settings.brandName}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
            {store.settings.maintenanceMessage ||
              'We are updating new viral product deals. Back shortly!'}
          </p>
          {(hasInstagram || hasWhatsapp) && (
            <div className="mt-6 flex items-center justify-center gap-3 flex-wrap">
              {hasInstagram && (
                <a
                  href={store.settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-indigo-600 transition-colors"
                >
                  <Instagram className="w-4 h-4" />
                  <span>{store.settings.instagramHandle || 'Instagram'}</span>
                </a>
              )}
              {hasWhatsapp && (
                <a
                  href={store.settings.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:border-emerald-300 hover:text-emerald-700 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{store.settings.whatsappLabel || 'WhatsApp Help'}</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  const renderProductGrid = (items: Product[], showCountryTag = false) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
      {items.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          categoryName={categoryMap.get(product.categoryId) || ''}
          isSaved={savedIds.includes(product.id)}
          onToggleSave={toggleSaved}
          onSelect={onOpenProduct}
          onBuyClick={(p) => trackClick(p.id, 'shopping')}
          onInstagramClick={(p) => trackClick(p.id, 'instagram')}
          showCountry={showCountryTag}
        />
      ))}
    </div>
  );

  // Global Country + Language Selector Bar
  const globalUtilityBar = (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-slate-200/70 mb-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-xl px-3 h-9">
          <Globe2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <select
            aria-label="Filter by country"
            value={selectedCountry}
            onChange={(e) => setSelectedCountry(e.target.value)}
            className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
          >
            <option value="ALL">{t.allCountries}</option>
            {visibleCountries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name} ({country.currency})
              </option>
            ))}
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-xl px-3 h-9">
          <select
            aria-label="Select language"
            value={locale}
            onChange={(e) => setLocale(e.target.value as SupportedLocale)}
            className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
          >
            {LOCALE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {savedIds.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onNavigateRoute('home');
              setExpandedSection((prev) => (prev === 'saved' ? null : 'saved'));
            }}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold transition-colors ${
              expandedSection === 'saved'
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Saved ({savedIds.length})</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        {activeRoute !== 'search' && (
          <button
            type="button"
            onClick={() => onNavigateRoute('search')}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:text-indigo-600 text-xs font-semibold text-slate-700 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Advanced Filters</span>
          </button>
        )}
      </div>
    </div>
  );

  // Common Category + Country Filter Bar for Viral / Latest / Top / Trending pages
  const renderSectionFilterToolbar = (extraControls?: React.ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl p-3.5 mb-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          aria-label="Filter by category"
          value={activeCategoryId}
          onChange={(e) => setActiveCategoryId(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
        >
          {store.categories
            .filter((c) => c.visible)
            .sort((a, b) => a.order - b.order)
            .map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.isAllCategory ? 'All Categories' : cat.name}
              </option>
            ))}
        </select>

        <select
          aria-label="Filter by country"
          value={selectedCountry}
          onChange={(e) => setSelectedCountry(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
        >
          <option value="ALL">{t.allCountries}</option>
          {visibleCountries.map((country) => (
            <option key={country.code} value={country.code}>
              {country.name}
            </option>
          ))}
        </select>
      </div>

      {extraControls && <div className="flex flex-wrap items-center gap-2">{extraControls}</div>}
    </div>
  );

  const hasActiveQuickSearchOrCategory =
    activeRoute === 'home' &&
    (Boolean(searchQuery.trim()) || (activeCategory && !activeCategory.isAllCategory));

  const homeFilteredQuickList = useMemo(() => {
    if (!hasActiveQuickSearchOrCategory) return [];
    return sortProductsByCreatedAtDesc(filterByCategoryAndQuery(activeProducts, true));
  }, [hasActiveQuickSearchOrCategory, activeProducts, activeCategory, searchQuery]);

  // Expanded "View All" subset for Saved items
  const expandedHomeMeta = useMemo(() => {
    if (expandedSection === 'saved') {
      return {
        title: 'Saved Products',
        subtitle: 'Your bookmarked discoveries stored locally in your browser.',
        items: sectionsData.saved,
      };
    }
    return null;
  }, [expandedSection, sectionsData.saved]);

  return (
    <div className="pb-24 md:pb-12">
      {/* Show Hero + Category Pills on Home */}
      {activeRoute === 'home' && (
        <>
          <HeroBanner
            settings={store.settings}
            searchQuery={searchQuery}
            onSearchChange={onSearchChange}
            searchInputRef={searchInputRef}
          />
          <CategoryPills
            categories={store.categories}
            activeCategoryId={activeCategoryId}
            onSelectCategory={(id) => {
              setActiveCategoryId(id);
              setExpandedSection(null);
            }}
          />
        </>
      )}

      <main ref={contentTopRef} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10">
        {globalUtilityBar}

        {topAds.length > 0 && (
          <div className="space-y-4 mb-8">
            {topAds.map((ad) => (
              <AdBanner key={ad.id} ad={ad} onView={trackAdView} onClick={trackAdClick} />
            ))}
          </div>
        )}

        {/* ROUTE: SEARCH (/search) */}
        {activeRoute === 'search' && (
          <section className="space-y-6">
            <div>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight">
                Advanced Product Search
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Filter global Instagram finds by name, brand, country, price range, status, and engagement.
              </p>
            </div>

            {/* Advanced Filter Panel */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search name, brand, description, or #01..."
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <select
                  aria-label="Category"
                  value={activeCategoryId}
                  onChange={(e) => setActiveCategoryId(e.target.value)}
                  className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                >
                  {store.categories
                    .filter((c) => c.visible)
                    .sort((a, b) => a.order - b.order)
                    .map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.isAllCategory ? 'All Categories' : cat.name}
                      </option>
                    ))}
                </select>

                <select
                  aria-label="Brand"
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                >
                  <option value="all">All Brands</option>
                  {availableBrands.map((brand) => (
                    <option key={brand} value={brand}>
                      {brand}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Country"
                  value={selectedCountry}
                  onChange={(e) => setSelectedCountry(e.target.value)}
                  className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">{t.allCountries}</option>
                  {visibleCountries.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.name}
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="Min Price"
                  className="h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-indigo-500"
                />

                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Max Price"
                  className="h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-indigo-500"
                />

                <select
                  aria-label="Sort results"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
                >
                  <option value="latest">Sort: Latest</option>
                  <option value="popular">Sort: Most Popular</option>
                  <option value="viewed">Sort: Most Viewed</option>
                  <option value="clicked">Sort: Most Clicked</option>
                  <option value="price_asc">Sort: Price Low to High</option>
                  <option value="price_desc">Sort: Price High to Low</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyInstagram}
                      onChange={(e) => setOnlyInstagram(e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                    />
                    <span>Instagram Products</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyViral}
                      onChange={(e) => setOnlyViral(e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                    />
                    <span>Viral</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyLatest}
                      onChange={(e) => setOnlyLatest(e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                    />
                    <span>Latest</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyTop}
                      onChange={(e) => setOnlyTop(e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                    />
                    <span>Top Products</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  {t.resetFilters}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs sm:text-sm text-slate-500">
              <span className="tabular-nums">
                Showing {advancedSearchResults.length}{' '}
                {advancedSearchResults.length === 1 ? 'product' : 'products'}
              </span>
            </div>

            {advancedSearchResults.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                <p className="font-display font-semibold text-base text-slate-900">
                  {t.noResultsTitle}
                </p>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="mt-4 h-10 px-5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
                >
                  {t.resetFilters}
                </button>
              </div>
            ) : (
              renderProductGrid(advancedSearchResults, true)
            )}
          </section>
        )}

        {/* ROUTE: VIRAL (/viral) */}
        {activeRoute === 'viral' && (
          <section className="space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight flex items-center gap-2">
                  <Flame className="w-6 h-6 text-rose-500" />
                  <span>{t.sectionViral}</span>
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Products qualified by rolling 7-day click &amp; view momentum or verified creator approval.
                </p>
              </div>
            </div>

            {renderSectionFilterToolbar()}

            {(() => {
              const list = filterByCategoryAndQuery(sectionsData.viral, true);
              if (list.length === 0) {
                return (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                    <p className="font-display font-semibold text-base text-slate-900">
                      {t.noResultsTitle}
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-4 h-10 px-5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
                    >
                      {t.resetFilters}
                    </button>
                  </div>
                );
              }
              return renderProductGrid(list, true);
            })()}
          </section>
        )}

        {/* ROUTE: LATEST (/latest) */}
        {activeRoute === 'latest' && (
          <section className="space-y-4">
            <div>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight flex items-center gap-2">
                <Clock className="w-6 h-6 text-indigo-600" />
                <span>{t.sectionLatest}</span>
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Recently published products sorted newest-first with age-wise &amp; country filters.
              </p>
            </div>

            {renderSectionFilterToolbar(
              <select
                aria-label="Filter by product age"
                value={ageSectionFilter}
                onChange={(e) =>
                  setAgeSectionFilter(e.target.value as ProductAgeSectionId | 'all')
                }
                className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">All Active Ages (0–12 Months)</option>
                {PRODUCT_AGE_SECTIONS.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.title}
                  </option>
                ))}
              </select>
            )}

            {(() => {
              const source =
                ageSectionFilter === 'all'
                  ? sectionsData.recentlyAdded
                  : sectionsData.recentlyAdded.filter(
                      (p) => getProductAgeSectionId(p.createdAt) === ageSectionFilter
                    );
              const list = filterByCategoryAndQuery(source, true);
              if (list.length === 0) {
                return (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                    <p className="font-display font-semibold text-base text-slate-900">
                      {t.noResultsTitle}
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-4 h-10 px-5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
                    >
                      {t.resetFilters}
                    </button>
                  </div>
                );
              }
              return renderProductGrid(list, true);
            })()}
          </section>
        )}

        {/* ROUTE: TOP PRODUCTS (/top) */}
        {activeRoute === 'top' && (
          <section className="space-y-4">
            <div>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight flex items-center gap-2">
                <Award className="w-6 h-6 text-amber-500" />
                <span>{t.sectionTop}</span>
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Ranked using deduplicated clicks and views across weekly (7-day), monthly (30-day), or all-time windows.
              </p>
            </div>

            {renderSectionFilterToolbar(
              <div className="inline-flex p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 7, label: 'Weekly (7d)' },
                    { id: 30, label: 'Monthly (30d)' },
                    { id: 'all', label: 'All Time' },
                  ] as { id: TopPeriod; label: string }[]
                ).map((tab) => (
                  <button
                    key={String(tab.id)}
                    type="button"
                    onClick={() => setTopPeriod(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      topPeriod === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {(() => {
              const list = filterByCategoryAndQuery(sectionsData.top, true);
              if (list.length === 0) {
                return (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                    <p className="font-display font-semibold text-base text-slate-900">
                      {t.noResultsTitle}
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-4 h-10 px-5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
                    >
                      {t.resetFilters}
                    </button>
                  </div>
                );
              }
              return renderProductGrid(list, true);
            })()}
          </section>
        )}

        {/* ROUTE: TRENDING (/trending) */}
        {activeRoute === 'trending' && (
          <section className="space-y-4">
            <div>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight flex items-center gap-2">
                <TrendingUp className="w-6 h-6 text-indigo-600" />
                <span>{t.sectionTrending}</span>
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Active trending products currently highlighted across Instagram &amp; discovery feeds.
              </p>
            </div>

            {renderSectionFilterToolbar()}

            {(() => {
              const list = filterByCategoryAndQuery(sectionsData.trending, true);
              if (list.length === 0) {
                return (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                    <p className="font-display font-semibold text-base text-slate-900">
                      {t.noResultsTitle}
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-4 h-10 px-5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
                    >
                      {t.resetFilters}
                    </button>
                  </div>
                );
              }
              return renderProductGrid(list, true);
            })()}
          </section>
        )}

        {/* ROUTE: CATEGORIES (/categories) */}
        {activeRoute === 'categories' && (
          <section className="space-y-6">
            <div>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight flex items-center gap-2">
                <FolderKanban className="w-6 h-6 text-indigo-600" />
                <span>{t.sectionExploreCategories}</span>
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Pick any category below to filter products worldwide.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              <button
                type="button"
                onClick={() => setActiveCategoryId('cat-latest')}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  activeCategoryId === 'cat-latest'
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-900'
                }`}
              >
                <p className="font-display font-bold text-sm sm:text-base">All Categories</p>
                <p
                  className={`text-xs mt-1 tabular-nums ${
                    activeCategoryId === 'cat-latest' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {activeProducts.length} products
                </p>
              </button>

              {categoryCards.map(({ category, count }) => {
                const isSelected = activeCategoryId === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setActiveCategoryId(category.id)}
                    className={`p-4 rounded-2xl border text-left transition-all ${
                      isSelected
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-900'
                    }`}
                  >
                    <p className="font-display font-bold text-sm sm:text-base truncate">
                      {category.name}
                    </p>
                    <p
                      className={`text-xs mt-1 tabular-nums ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {count} {count === 1 ? 'product' : 'products'}
                    </p>
                  </button>
                );
              })}
            </div>

            {(() => {
              const list = sortProductsByCreatedAtDesc(
                filterByCategoryAndQuery(activeProducts, true)
              );
              if (list.length === 0) {
                return (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                    <p className="font-display font-semibold text-base text-slate-900">
                      {t.noResultsTitle}
                    </p>
                  </div>
                );
              }
              return renderProductGrid(list, true);
            })()}
          </section>
        )}

        {/* ROUTE: HOME (/) */}
        {activeRoute === 'home' && (
          <>
            {hasActiveQuickSearchOrCategory ? (
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900">
                      {searchQuery.trim()
                        ? `Results for "${searchQuery.trim()}"`
                        : activeCategory?.name || 'Filtered Products'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 tabular-nums mt-0.5">
                      {homeFilteredQuickList.length}{' '}
                      {homeFilteredQuickList.length === 1 ? 'product' : 'products'} found
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateRoute('search')}
                      className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      Advanced Filters
                    </button>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="h-10 px-4 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
                    >
                      {t.resetFilters}
                    </button>
                  </div>
                </div>

                {homeFilteredQuickList.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                    <p className="font-display font-semibold text-base text-slate-900">
                      {t.noResultsTitle}
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-4 h-10 px-5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
                    >
                      {t.resetFilters}
                    </button>
                  </div>
                ) : (
                  renderProductGrid(homeFilteredQuickList, true)
                )}
              </section>
            ) : expandedHomeMeta ? (
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
                  <div>
                    <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900">
                      {expandedHomeMeta.title} ({expandedHomeMeta.items.length})
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                      {expandedHomeMeta.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedSection(null)}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>All Home Sections</span>
                  </button>
                </div>

                {expandedHomeMeta.items.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                    <p className="font-display font-semibold text-base text-slate-900">
                      {t.noResultsTitle}
                    </p>
                  </div>
                ) : (
                  renderProductGrid(expandedHomeMeta.items, true)
                )}
              </section>
            ) : (
              /* SIMPLE HOMEPAGE LAYOUT: ONLY 1. LATEST PRODUCTS AND 2. ALL PRODUCTS */
              <div className="space-y-12">
                {/* 1. Latest Products (newest published active products first) */}
                {sectionsData.latest.length > 0 && (
                  <section aria-labelledby="sec-latest" className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2.5">
                          <h2
                            id="sec-latest"
                            className="font-display font-bold text-lg sm:text-xl text-slate-900 tracking-tight truncate"
                          >
                            {t.sectionLatest}
                          </h2>
                          <span className="text-xs sm:text-sm text-slate-500 tabular-nums shrink-0">
                            {sectionsData.latest.length}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setAgeSectionFilter('all');
                          onNavigateRoute('latest');
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:text-indigo-600 text-xs sm:text-sm font-semibold text-slate-700 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <span>{t.viewAll}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {renderProductGrid(sectionsData.latest.slice(0, LATEST_HOME_LIMIT), true)}
                  </section>
                )}

                {/* 2. All Products (all active non-expired products, newest first, with Load More) */}
                {sectionsData.recentlyAdded.length > 0 && (
                  <section aria-labelledby="sec-all-products" className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2.5">
                          <h2
                            id="sec-all-products"
                            className="font-display font-bold text-lg sm:text-xl text-slate-900 tracking-tight truncate"
                          >
                            {t.sectionAllProducts}
                          </h2>
                          <span className="text-xs sm:text-sm text-slate-500 tabular-nums shrink-0">
                            {sectionsData.recentlyAdded.length}
                          </span>
                        </div>
                      </div>

                      <span className="text-xs sm:text-sm text-slate-500 tabular-nums">
                        Showing {Math.min(allVisibleCount, sectionsData.recentlyAdded.length)} of{' '}
                        {sectionsData.recentlyAdded.length}
                      </span>
                    </div>

                    {renderProductGrid(
                      sectionsData.recentlyAdded.slice(0, allVisibleCount),
                      true
                    )}

                    {allVisibleCount < sectionsData.recentlyAdded.length && (
                      <div className="flex justify-center pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            setAllVisibleCount((prev) => prev + ALL_PRODUCTS_PAGE_SIZE)
                          }
                          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0F172A] hover:bg-indigo-600 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                        >
                          <span>{t.loadMore}</span>
                          <span className="text-xs text-slate-300 tabular-nums">
                            ({sectionsData.recentlyAdded.length - allVisibleCount})
                          </span>
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {activeProducts.length === 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                    <p className="font-display font-semibold text-base text-slate-900">
                      {t.noResultsTitle}
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-4 h-10 px-5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
                    >
                      {t.resetFilters}
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {bottomAds.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6 space-y-4">
          {bottomAds.map((ad) => (
            <AdBanner key={ad.id} ad={ad} onView={trackAdView} onClick={trackAdClick} />
          ))}
        </div>
      )}

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8 border-t border-slate-200/80">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="text-center md:text-left">
            <p className="font-medium text-slate-700">
              {store.settings.brandName} —{' '}
              {store.settings.footerTagline ||
                'Global Instagram viral product discovery & verified shopping links.'}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs font-medium text-slate-500">
              <button
                type="button"
                onClick={() => onNavigateRoute('viral')}
                className="hover:text-indigo-600"
              >
                {t.navViral}
              </button>
              <button
                type="button"
                onClick={() => onNavigateRoute('latest')}
                className="hover:text-indigo-600"
              >
                {t.navLatest}
              </button>
              <button
                type="button"
                onClick={() => onNavigateRoute('top')}
                className="hover:text-indigo-600"
              >
                {t.navTop}
              </button>
              <button
                type="button"
                onClick={() => onNavigateRoute('categories')}
                className="hover:text-indigo-600"
              >
                {t.navCategories}
              </button>
              <button
                type="button"
                onClick={() => onNavigateRoute('search')}
                className="hover:text-indigo-600"
              >
                {t.navSearch}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {hasInstagram && (
              <a
                href={store.settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:border-pink-300 hover:text-pink-600 text-xs font-semibold transition-colors"
              >
                <Instagram className="w-4 h-4" />
                <span>{store.settings.instagramHandle || 'Instagram'}</span>
              </a>
            )}
            {hasWhatsapp && (
              <a
                href={store.settings.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:border-emerald-300 hover:text-emerald-700 text-xs font-semibold transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{store.settings.whatsappLabel || 'WhatsApp Help'}</span>
              </a>
            )}
          </div>
        </div>
      </footer>

      <MobileBottomNav
        activeTab={activeMobileTab}
        onSelectTab={handleMobileTab}
        showCategorySheet={showCategorySheet}
        onCloseCategorySheet={() => setShowCategorySheet(false)}
        categories={store.categories}
        activeCategoryId={activeCategoryId}
        onSelectCategory={(catId) => {
          setActiveCategoryId(catId);
          onNavigateRoute('categories');
        }}
      />
    </div>
  );
}
