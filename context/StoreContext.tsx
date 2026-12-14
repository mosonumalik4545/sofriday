import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_BRANDS,
  DEFAULT_COUNTRIES,
  DEFAULT_STORE_DATA,
  type AdItem,
  type AdPlacement,
  type AdType,
  type AdminAuthStatus,
  type BrandItem,
  type Category,
  type CountryItem,
  type CtaLabel,
  type CurrencyCode,
  type DailyMetric,
  type ListingDurationOption,
  type Product,
  type ProductLinkItem,
  type ProductStatus,
  type PublicStoreData,
  type ShoppingLinkType,
  type SiteSettings,
  type SupportedLocale,
} from '../types/store';
import { sortProductsByCreatedAtDesc } from '../utils/formatters';
import { getLocaleStrings, LOCALE_OPTIONS, type LocaleStrings } from '../utils/i18n';

const CACHE_KEY = 'sofriday_store_cache_v3';
const SAVED_KEY = 'sofriday_saved_products_v1';
const PREF_COUNTRY_KEY = 'sofriday_country_pref_v1';
const PREF_LOCALE_KEY = 'sofriday_locale_pref_v1';

export interface ProductInput {
  slug?: string;
  reelCode?: string;
  title: string;
  priceInr: number;
  currency?: CurrencyCode;
  originalPriceInr?: number;
  categoryId: string;
  brand?: string;
  countryCode?: string;
  imageUrl: string;
  galleryUrls?: string[];
  highlightTag: string;
  description: string;
  specs: string[];
  instagramPostUrl?: string;
  reelUrl?: string;
  destinationUrl: string;
  shoppingLinkType?: ShoppingLinkType;
  extraLinks?: ProductLinkItem[];
  ctaLabel: CtaLabel;
  status?: ProductStatus;
  isViral?: boolean;
  viralOverride?: 'auto' | 'approved' | 'excluded';
  isLatest?: boolean;
  latestOverride?: 'auto' | 'included' | 'excluded';
  isTop?: boolean;
  topOverride?: 'auto' | 'promoted' | 'excluded';
  isTrending: boolean;
  isFeatured?: boolean;
  isPinned: boolean;
  isVisible?: boolean;
  listingDuration?: ListingDurationOption;
  customDurationDays?: number;
  seoTitle?: string;
  seoDescription?: string;
}

export type BulkProductAction =
  | 'delete'
  | 'publish'
  | 'hide'
  | 'trending'
  | 'untrending'
  | 'viral'
  | 'top'
  | 'featured'
  | 'moveCategory';

export interface AdInput {
  title: string;
  subtitle?: string;
  type: AdType;
  mediaUrl: string;
  posterUrl?: string;
  targetUrl?: string;
  ctaLabel: string;
  placement: AdPlacement;
  isActive: boolean;
  autoplayVideo?: boolean;
}

export interface AdminAnalyticsEvent {
  id: string;
  productId: string;
  productTitle: string;
  eventType: 'view' | 'detail_visit' | 'instagram_click' | 'shopping_click';
  createdAt: string;
}

export interface AdminAnalyticsSummaryData {
  dailySeries30d: DailyMetric[];
  recentEvents: AdminAnalyticsEvent[];
}

interface StoreContextValue {
  store: PublicStoreData;
  archivedProducts: Product[];
  isLoading: boolean;
  authStatus: AdminAuthStatus;
  authStatusLoading: boolean;
  authToken: string | null;
  selectedCountry: string;
  setSelectedCountry: (countryCode: string) => void;
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  t: LocaleStrings;
  refreshStore: () => Promise<void>;
  refreshArchive: () => Promise<void>;
  trackView: (productId: string, detailVisit?: boolean) => void;
  trackClick: (productId: string, clickType?: 'shopping' | 'instagram') => void;
  trackAdView: (adId: string) => void;
  trackAdClick: (adId: string) => void;
  fetchAuthStatus: (tokenOverride?: string | null) => Promise<void>;
  claimAdminPassword: (password: string) => Promise<void>;
  loginAdmin: (password: string) => Promise<void>;
  logoutAdmin: () => void;
  createProduct: (input: ProductInput) => Promise<Product>;
  updateProduct: (id: string, input: Partial<ProductInput>) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  bulkProductAction: (
    ids: string[],
    action: BulkProductAction,
    categoryId?: string
  ) => Promise<void>;
  catalogAction: (action: 'clearProducts' | 'restoreDefaults') => Promise<void>;
  restoreArchivedProduct: (id: string) => Promise<void>;
  permanentlyDeleteArchivedProduct: (id: string) => Promise<void>;
  deleteAllArchivedProducts: () => Promise<number>;
  runArchiveSweepNow: () => Promise<number>;
  createAd: (input: AdInput) => Promise<AdItem>;
  updateAd: (id: string, input: Partial<AdInput>) => Promise<AdItem>;
  deleteAd: (id: string) => Promise<void>;
  saveCategories: (categories: Category[]) => Promise<void>;
  saveBrands: (brands: BrandItem[]) => Promise<void>;
  saveCountries: (countries: CountryItem[]) => Promise<void>;
  saveSettings: (settings: Partial<SiteSettings>) => Promise<void>;
  fetchAnalyticsSummary: () => Promise<AdminAnalyticsSummaryData>;
  uploadImageFile: (file: File) => Promise<string>;
  uploadMediaFile: (file: File) => Promise<{ url: string; kind: 'image' | 'video' }>;
  changeAdminPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  resetAnalytics: (productId?: string) => Promise<void>;
  restoreBackup: (backup: PublicStoreData) => Promise<void>;
  savedIds: string[];
  toggleSaved: (productId: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function deduplicateActiveProducts(products: Product[]): Product[] {
  const seen = new Set<string>();
  const unique: Product[] = [];
  for (const item of sortProductsByCreatedAtDesc(products)) {
    if (!item || !item.id || item.isArchived || item.status === 'archived') continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    unique.push(item);
  }
  return unique;
}

function loadCachedStore(): PublicStoreData {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PublicStoreData;
      if (Array.isArray(parsed.products) && Array.isArray(parsed.categories) && parsed.settings) {
        return {
          ...parsed,
          settings: { ...DEFAULT_STORE_DATA.settings, ...parsed.settings },
          brands: Array.isArray(parsed.brands) ? parsed.brands : DEFAULT_BRANDS,
          countries: Array.isArray(parsed.countries) ? parsed.countries : DEFAULT_COUNTRIES,
          products: deduplicateActiveProducts(parsed.products),
          ads: Array.isArray(parsed.ads) ? parsed.ads : [],
        };
      }
    }
  } catch {
    // Ignore invalid cache
  }
  return {
    ...DEFAULT_STORE_DATA,
    brands: DEFAULT_BRANDS,
    countries: DEFAULT_COUNTRIES,
    products: deduplicateActiveProducts(DEFAULT_STORE_DATA.products),
  };
}

function saveCachedStore(data: PublicStoreData): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [store, setStore] = useState<PublicStoreData>(() => loadCachedStore());
  const [archivedProducts, setArchivedProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedCountry, setSelectedCountryState] = useState<string>(() => {
    try {
      return localStorage.getItem(PREF_COUNTRY_KEY) || 'ALL';
    } catch {
      return 'ALL';
    }
  });
  const [locale, setLocaleState] = useState<SupportedLocale>(() => {
    try {
      const saved = localStorage.getItem(PREF_LOCALE_KEY) as SupportedLocale | null;
      if (saved && LOCALE_OPTIONS.some((o) => o.code === saved)) return saved;
    } catch {
      // Ignore storage error
    }
    return 'en';
  });

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string');
      }
    } catch {
      // Ignore invalid saved list
    }
    return [];
  });
  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const [authStatusLoading, setAuthStatusLoading] = useState<boolean>(true);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus>({
    configured: false,
    envOverride: false,
    authenticated: false,
  });

  useEffect(() => {
    const meta = LOCALE_OPTIONS.find((o) => o.code === locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = meta?.dir || 'ltr';
  }, [locale]);

  const setSelectedCountry = useCallback((countryCode: string) => {
    const normalized = (countryCode || 'ALL').toUpperCase();
    setSelectedCountryState(normalized);
    try {
      localStorage.setItem(PREF_COUNTRY_KEY, normalized);
    } catch {
      // Ignore storage error
    }
  }, []);

  const setLocale = useCallback((nextLocale: SupportedLocale) => {
    setLocaleState(nextLocale);
    try {
      localStorage.setItem(PREF_LOCALE_KEY, nextLocale);
    } catch {
      // Ignore storage error
    }
  }, []);

  const toggleSaved = useCallback((productId: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      try {
        localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const applyStoreUpdate = useCallback((nextStore: PublicStoreData) => {
    const normalized: PublicStoreData = {
      ...nextStore,
      settings: { ...DEFAULT_STORE_DATA.settings, ...nextStore.settings },
      brands: Array.isArray(nextStore.brands) ? nextStore.brands : DEFAULT_BRANDS,
      countries: Array.isArray(nextStore.countries) ? nextStore.countries : DEFAULT_COUNTRIES,
      products: deduplicateActiveProducts(nextStore.products),
      ads: Array.isArray(nextStore.ads) ? nextStore.ads : [],
    };
    setStore(normalized);
    saveCachedStore(normalized);
  }, []);

  const refreshStore = useCallback(async () => {
    try {
      const res = await fetch('/api/store', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as PublicStoreData;
        applyStoreUpdate(data);
      }
    } catch {
      // Retain cached fallback if offline
    } finally {
      setIsLoading(false);
    }
  }, [applyStoreUpdate]);

  const fetchArchiveWithToken = useCallback(async (token: string | null) => {
    if (!token) {
      setArchivedProducts([]);
      return;
    }
    try {
      const res = await fetch('/api/admin/archive', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { archivedProducts?: Product[] };
        setArchivedProducts(Array.isArray(data.archivedProducts) ? data.archivedProducts : []);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const refreshArchive = useCallback(async () => {
    const token = authTokenRef.current || authToken;
    await fetchArchiveWithToken(token);
  }, [authToken, fetchArchiveWithToken]);

  const fetchAuthStatus = useCallback(
    async (tokenOverride?: string | null) => {
      const token = tokenOverride !== undefined ? tokenOverride : authTokenRef.current;
      try {
        const res = await fetch('/api/admin/auth-status', {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (res.ok) {
          const data = (await res.json()) as AdminAuthStatus;
          setAuthStatus(data);
          if (data.authenticated && token) {
            void fetchArchiveWithToken(token);
          } else if (!data.authenticated && token) {
            authTokenRef.current = null;
            setAuthToken(null);
            setArchivedProducts([]);
          }
        }
      } catch {
        // Ignore transient network errors
      } finally {
        setAuthStatusLoading(false);
      }
    },
    [fetchArchiveWithToken]
  );

  useEffect(() => {
    void refreshStore();
    void fetchAuthStatus();
  }, [refreshStore, fetchAuthStatus]);

  // Keep product listings automatically refreshed across tabs or when returning to storefront
  useEffect(() => {
    let lastAutoRefresh = Date.now();
    const triggerRefresh = () => {
      const now = Date.now();
      if (now - lastAutoRefresh < 2500) return;
      lastAutoRefresh = now;
      void refreshStore();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerRefresh();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === CACHE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as PublicStoreData;
          if (Array.isArray(parsed.products)) {
            applyStoreUpdate(parsed);
          }
        } catch {
          // Ignore malformed storage payload
        }
      }
    };
    window.addEventListener('focus', triggerRefresh);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('focus', triggerRefresh);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [refreshStore, applyStoreUpdate]);

  const trackView = useCallback((productId: string, detailVisit = false) => {
    void fetch(`/api/analytics/view/${encodeURIComponent(productId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ detailVisit }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          views?: number;
          detailVisits?: number;
          deduplicated?: boolean;
        };
        if (data.deduplicated) return;
        setStore((prev) => {
          const next: PublicStoreData = {
            ...prev,
            products: prev.products.map((p) =>
              p.id === productId
                ? {
                    ...p,
                    views: typeof data.views === 'number' ? data.views : (p.views || 0) + 1,
                    detailVisits:
                      typeof data.detailVisits === 'number'
                        ? data.detailVisits
                        : (p.detailVisits || 0) + (detailVisit ? 1 : 0),
                  }
                : p
            ),
          };
          saveCachedStore(next);
          return next;
        });
      })
      .catch(() => undefined);
  }, []);

  const trackClick = useCallback((productId: string, clickType: 'shopping' | 'instagram' = 'shopping') => {
    void fetch(`/api/analytics/click/${encodeURIComponent(productId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clickType }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          buyClicks?: number;
          instagramClicks?: number;
          deduplicated?: boolean;
        };
        if (data.deduplicated) return;
        setStore((prev) => {
          const next: PublicStoreData = {
            ...prev,
            products: prev.products.map((p) =>
              p.id === productId
                ? {
                    ...p,
                    buyClicks:
                      typeof data.buyClicks === 'number' ? data.buyClicks : p.buyClicks || 0,
                    instagramClicks:
                      typeof data.instagramClicks === 'number'
                        ? data.instagramClicks
                        : p.instagramClicks || 0,
                  }
                : p
            ),
          };
          saveCachedStore(next);
          return next;
        });
      })
      .catch(() => undefined);
  }, []);

  const trackAdView = useCallback((adId: string) => {
    setStore((prev) => {
      const next: PublicStoreData = {
        ...prev,
        ads: (prev.ads || []).map((a) =>
          a.id === adId ? { ...a, impressions: (a.impressions || 0) + 1 } : a
        ),
      };
      saveCachedStore(next);
      return next;
    });
    void fetch(`/api/analytics/ad-view/${encodeURIComponent(adId)}`, { method: 'POST' }).catch(
      () => undefined
    );
  }, []);

  const trackAdClick = useCallback((adId: string) => {
    setStore((prev) => {
      const next: PublicStoreData = {
        ...prev,
        ads: (prev.ads || []).map((a) =>
          a.id === adId ? { ...a, clicks: (a.clicks || 0) + 1 } : a
        ),
      };
      saveCachedStore(next);
      return next;
    });
    void fetch(`/api/analytics/ad-click/${encodeURIComponent(adId)}`, { method: 'POST' }).catch(
      () => undefined
    );
  }, []);

  const claimAdminPassword = useCallback(
    async (password: string) => {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Failed to set admin password.');
      }
      authTokenRef.current = data.token;
      setAuthToken(data.token);
      setAuthStatus({ configured: true, envOverride: false, authenticated: true });
      setAuthStatusLoading(false);
      void fetchArchiveWithToken(data.token);
    },
    [fetchArchiveWithToken]
  );

  const loginAdmin = useCallback(
    async (password: string) => {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Invalid password.');
      }
      authTokenRef.current = data.token;
      setAuthToken(data.token);
      setAuthStatus((prev) => ({ ...prev, configured: true, authenticated: true }));
      setAuthStatusLoading(false);
      void fetchArchiveWithToken(data.token);
    },
    [fetchArchiveWithToken]
  );

  const logoutAdmin = useCallback(() => {
    authTokenRef.current = null;
    setAuthToken(null);
    setArchivedProducts([]);
    setAuthStatus((prev) => ({ ...prev, authenticated: false }));
  }, []);

  const authedFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const token = authTokenRef.current || authToken;
      if (!token) {
        throw new Error('Admin session expired. Please sign in again.');
      }
      const res = await fetch(url, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init.headers || {}),
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (res.status === 401) {
        logoutAdmin();
      }
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Request failed.');
      }
      return data;
    },
    [authToken, logoutAdmin]
  );

  const createProduct = useCallback(
    async (input: ProductInput) => {
      const data = (await authedFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify(input),
      })) as { product: Product; store: PublicStoreData };
      applyStoreUpdate(data.store);
      return data.product;
    },
    [authedFetch, applyStoreUpdate]
  );

  const updateProduct = useCallback(
    async (id: string, input: Partial<ProductInput>) => {
      const data = (await authedFetch(`/api/admin/products/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      })) as { product: Product; store: PublicStoreData };
      applyStoreUpdate(data.store);
      return data.product;
    },
    [authedFetch, applyStoreUpdate]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      const data = (await authedFetch(`/api/admin/products/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })) as { store: PublicStoreData; archivedProducts?: Product[] };
      applyStoreUpdate(data.store);
      if (Array.isArray(data.archivedProducts)) {
        setArchivedProducts(data.archivedProducts);
      }
    },
    [authedFetch, applyStoreUpdate]
  );

  const bulkProductAction = useCallback(
    async (ids: string[], action: BulkProductAction, categoryId?: string) => {
      const data = (await authedFetch('/api/admin/products/bulk', {
        method: 'POST',
        body: JSON.stringify({ ids, action, categoryId }),
      })) as { store: PublicStoreData; archivedProducts?: Product[] };
      applyStoreUpdate(data.store);
      if (Array.isArray(data.archivedProducts)) {
        setArchivedProducts(data.archivedProducts);
      }
    },
    [authedFetch, applyStoreUpdate]
  );

  const catalogAction = useCallback(
    async (action: 'clearProducts' | 'restoreDefaults') => {
      const data = (await authedFetch('/api/admin/catalog/action', {
        method: 'POST',
        body: JSON.stringify({ action }),
      })) as { store: PublicStoreData; archivedProducts?: Product[] };
      applyStoreUpdate(data.store);
      if (Array.isArray(data.archivedProducts)) {
        setArchivedProducts(data.archivedProducts);
      }
    },
    [authedFetch, applyStoreUpdate]
  );

  const restoreArchivedProduct = useCallback(
    async (id: string) => {
      const data = (await authedFetch(`/api/admin/archive/${encodeURIComponent(id)}/restore`, {
        method: 'POST',
      })) as { store: PublicStoreData; archivedProducts?: Product[] };
      applyStoreUpdate(data.store);
      if (Array.isArray(data.archivedProducts)) {
        setArchivedProducts(data.archivedProducts);
      }
    },
    [authedFetch, applyStoreUpdate]
  );

  const permanentlyDeleteArchivedProduct = useCallback(
    async (id: string) => {
      const data = (await authedFetch(`/api/admin/archive/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })) as { store: PublicStoreData; archivedProducts?: Product[] };
      applyStoreUpdate(data.store);
      if (Array.isArray(data.archivedProducts)) {
        setArchivedProducts(data.archivedProducts);
      }
    },
    [authedFetch, applyStoreUpdate]
  );

  const deleteAllArchivedProducts = useCallback(async () => {
    const data = (await authedFetch('/api/admin/archive', {
      method: 'DELETE',
      body: JSON.stringify({ confirm: true }),
    })) as { deletedCount: number; store: PublicStoreData; archivedProducts?: Product[] };
    applyStoreUpdate(data.store);
    setArchivedProducts(Array.isArray(data.archivedProducts) ? data.archivedProducts : []);
    return data.deletedCount || 0;
  }, [authedFetch, applyStoreUpdate]);

  const runArchiveSweepNow = useCallback(async () => {
    const data = (await authedFetch('/api/admin/archive/run', {
      method: 'POST',
    })) as { archivedNow: number; store: PublicStoreData; archivedProducts?: Product[] };
    applyStoreUpdate(data.store);
    if (Array.isArray(data.archivedProducts)) {
      setArchivedProducts(data.archivedProducts);
    }
    return data.archivedNow || 0;
  }, [authedFetch, applyStoreUpdate]);

  const createAd = useCallback(
    async (input: AdInput) => {
      const data = (await authedFetch('/api/admin/ads', {
        method: 'POST',
        body: JSON.stringify(input),
      })) as { ad: AdItem; store: PublicStoreData };
      applyStoreUpdate(data.store);
      return data.ad;
    },
    [authedFetch, applyStoreUpdate]
  );

  const updateAd = useCallback(
    async (id: string, input: Partial<AdInput>) => {
      const data = (await authedFetch(`/api/admin/ads/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      })) as { ad: AdItem; store: PublicStoreData };
      applyStoreUpdate(data.store);
      return data.ad;
    },
    [authedFetch, applyStoreUpdate]
  );

  const deleteAd = useCallback(
    async (id: string) => {
      const data = (await authedFetch(`/api/admin/ads/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })) as { store: PublicStoreData };
      applyStoreUpdate(data.store);
    },
    [authedFetch, applyStoreUpdate]
  );

  const saveCategories = useCallback(
    async (categories: Category[]) => {
      const data = (await authedFetch('/api/admin/categories', {
        method: 'PUT',
        body: JSON.stringify({ categories }),
      })) as { store: PublicStoreData };
      applyStoreUpdate(data.store);
    },
    [authedFetch, applyStoreUpdate]
  );

  const saveBrands = useCallback(
    async (brands: BrandItem[]) => {
      const data = (await authedFetch('/api/admin/brands', {
        method: 'PUT',
        body: JSON.stringify({ brands }),
      })) as { store: PublicStoreData };
      applyStoreUpdate(data.store);
    },
    [authedFetch, applyStoreUpdate]
  );

  const saveCountries = useCallback(
    async (countries: CountryItem[]) => {
      const data = (await authedFetch('/api/admin/countries', {
        method: 'PUT',
        body: JSON.stringify({ countries }),
      })) as { store: PublicStoreData };
      applyStoreUpdate(data.store);
    },
    [authedFetch, applyStoreUpdate]
  );

  const saveSettings = useCallback(
    async (settings: Partial<SiteSettings>) => {
      const data = (await authedFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      })) as { store: PublicStoreData };
      applyStoreUpdate(data.store);
    },
    [authedFetch, applyStoreUpdate]
  );

  const fetchAnalyticsSummary = useCallback(async () => {
    return (await authedFetch('/api/admin/analytics/summary')) as AdminAnalyticsSummaryData;
  }, [authedFetch]);

  const uploadImageFile = useCallback(
    async (file: File): Promise<string> => {
      if (file.size > 2 * 1024 * 1024) {
        throw new Error('Please choose an image smaller than 2 MB.');
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const data = (await authedFetch('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      })) as { url: string };
      return data.url;
    },
    [authedFetch]
  );

  const uploadMediaFile = useCallback(
    async (file: File): Promise<{ url: string; kind: 'image' | 'video' }> => {
      const isVideo = file.type.startsWith('video/');
      const maxSize = isVideo ? 15 * 1024 * 1024 : 3 * 1024 * 1024;
      if (file.size > maxSize) {
        throw new Error(
          isVideo
            ? 'Please choose a video smaller than 15 MB.'
            : 'Please choose an image smaller than 3 MB.'
        );
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read media file.'));
        reader.readAsDataURL(file);
      });
      const data = (await authedFetch('/api/admin/upload-media', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      })) as { url: string; kind: 'image' | 'video' };
      return data;
    },
    [authedFetch]
  );

  const changeAdminPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const data = (await authedFetch('/api/admin/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      })) as { token?: string };
      if (data.token) {
        authTokenRef.current = data.token;
        setAuthToken(data.token);
      }
    },
    [authedFetch]
  );

  const resetAnalytics = useCallback(
    async (productId?: string) => {
      const data = (await authedFetch('/api/admin/analytics/reset', {
        method: 'POST',
        body: JSON.stringify({ productId }),
      })) as { store: PublicStoreData };
      applyStoreUpdate(data.store);
    },
    [authedFetch, applyStoreUpdate]
  );

  const restoreBackup = useCallback(
    async (backup: PublicStoreData) => {
      const data = (await authedFetch('/api/admin/restore', {
        method: 'POST',
        body: JSON.stringify(backup),
      })) as { store: PublicStoreData };
      applyStoreUpdate(data.store);
      await refreshArchive();
    },
    [authedFetch, applyStoreUpdate, refreshArchive]
  );

  const t = getLocaleStrings(locale);

  return (
    <StoreContext.Provider
      value={{
        store,
        archivedProducts,
        isLoading,
        authStatus,
        authStatusLoading,
        authToken,
        selectedCountry,
        setSelectedCountry,
        locale,
        setLocale,
        t,
        refreshStore,
        refreshArchive,
        trackView,
        trackClick,
        trackAdView,
        trackAdClick,
        fetchAuthStatus,
        claimAdminPassword,
        loginAdmin,
        logoutAdmin,
        createProduct,
        updateProduct,
        deleteProduct,
        bulkProductAction,
        catalogAction,
        restoreArchivedProduct,
        permanentlyDeleteArchivedProduct,
        deleteAllArchivedProducts,
        runArchiveSweepNow,
        createAd,
        updateAd,
        deleteAd,
        saveCategories,
        saveBrands,
        saveCountries,
        saveSettings,
        fetchAnalyticsSummary,
        uploadImageFile,
        uploadMediaFile,
        changeAdminPassword,
        resetAnalytics,
        restoreBackup,
        savedIds,
        toggleSaved,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
