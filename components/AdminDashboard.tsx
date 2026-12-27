import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Award,
  BarChart3,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Flame,
  FolderKanban,
  Globe2,
  Image as ImageIcon,
  ImageOff,
  Instagram,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Megaphone,
  MousePointerClick,
  Package,
  Palette,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useStore, type AdminAnalyticsSummaryData } from '../context/StoreContext';
import type {
  AdItem,
  AdPlacement,
  BrandItem,
  Category,
  CountryItem,
  CurrencyCode,
  Product,
  PublicStoreData,
  SiteSettings,
  SupportedLocale,
} from '../types/store';
import {
  formatAgeLabel,
  formatProductPrice,
  formatShortDate,
  formatTimeZoneDate,
  getProductSlug,
  isQualifiedLatestProduct,
  isQualifiedTopProduct,
  isQualifiedViralProduct,
  isSafeClientUrl,
  sortProductsByCreatedAtDesc,
} from '../utils/formatters';
import { LOCALE_OPTIONS } from '../utils/i18n';
import { AdEditorModal } from '../AdEditorModal';
import { ProductEditorModal } from '../ProductEditorModal';

type AdminTab = 'products' | 'ads' | 'archive' | 'categories' | 'branding' | 'analytics' | 'security';

const AD_PLACEMENT_LABELS: Record<AdPlacement, string> = {
  top_banner: 'Top Banner',
  in_grid: 'In Product Grid',
  bottom_banner: 'Bottom Banner',
};

const GRADIENT_PRESETS = [
  { label: 'Lavender Sky', from: '#F3EEFF', to: '#E6F2FF' },
  { label: 'Peach Blossom', from: '#FFF1EB', to: '#FCE7F3' },
  { label: 'Mint Breeze', from: '#ECFDF5', to: '#E0F2FE' },
  { label: 'Warm Sand', from: '#FEF9EE', to: '#F3EEFF' },
];

export function AdminDashboard() {
  const {
    store,
    archivedProducts,
    authStatus,
    authStatusLoading,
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
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Product manager state
  const [productFilter, setProductFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [adEditorOpen, setAdEditorOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<AdItem | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Archive management state
  const [confirmDeleteAllArchivedOpen, setConfirmDeleteAllArchivedOpen] = useState(false);
  const [deletingAllArchived, setDeletingAllArchived] = useState(false);
  const [pendingPermanentDeleteProduct, setPendingPermanentDeleteProduct] =
    useState<Product | null>(null);
  const [archiveBusyId, setArchiveBusyId] = useState<string | null>(null);
  const [archiveSweepBusy, setArchiveSweepBusy] = useState(false);

  // Analytics & catalog reset confirmations
  const [confirmResetAnalytics, setConfirmResetAnalytics] = useState(false);
  const [analyticsWindow, setAnalyticsWindow] = useState<7 | 30>(7);
  const [analyticsSummaryData, setAnalyticsSummaryData] =
    useState<AdminAnalyticsSummaryData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [confirmCatalogAction, setConfirmCatalogAction] = useState<
    'clearProducts' | 'restoreDefaults' | null
  >(null);
  const [catalogBusy, setCatalogBusy] = useState(false);

  // Security password change state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  // Category, Brand & Country drafts
  const [catDraft, setCatDraft] = useState<Category[]>(store.categories);
  const [newCatName, setNewCatName] = useState('');
  const [catSaving, setCatSaving] = useState(false);

  const [brandsDraft, setBrandsDraft] = useState<BrandItem[]>(store.brands || []);
  const [newBrandName, setNewBrandName] = useState('');
  const [brandSaving, setBrandSaving] = useState(false);

  const [countriesDraft, setCountriesDraft] = useState<CountryItem[]>(store.countries || []);
  const [newCountryCode, setNewCountryCode] = useState('');
  const [newCountryName, setNewCountryName] = useState('');
  const [newCountryCurrency, setNewCountryCurrency] = useState<CurrencyCode>('USD');
  const [countrySaving, setCountrySaving] = useState(false);

  // Branding settings local draft
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings>(store.settings);
  const [settingsSaving, setSettingsSaving] = useState(false);

  useEffect(() => {
    void fetchAuthStatus();
  }, [fetchAuthStatus]);

  useEffect(() => {
    setCatDraft(store.categories);
  }, [store.categories]);

  useEffect(() => {
    setBrandsDraft(store.brands || []);
  }, [store.brands]);

  useEffect(() => {
    setCountriesDraft(store.countries || []);
  }, [store.countries]);

  useEffect(() => {
    setSettingsDraft(store.settings);
  }, [store.settings]);

  useEffect(() => {
    if (activeTab !== 'analytics' || !authStatus.authenticated) return;
    let cancelled = false;
    setAnalyticsLoading(true);
    void fetchAnalyticsSummary()
      .then((data) => {
        if (!cancelled) setAnalyticsSummaryData(data);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setAnalyticsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, authStatus.authenticated, fetchAnalyticsSummary]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (!authStatus.configured) {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        await claimAdminPassword(password);
      } else {
        await loginAdmin(password);
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = productFilter.trim().toLowerCase();
    const list = store.products.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (countryFilter !== 'all' && (p.countryCode || 'GLOBAL') !== countryFilter) return false;
      if (statusFilter === 'active' && (p.isVisible === false || p.status === 'draft')) return false;
      if (statusFilter === 'draft' && p.isVisible !== false && p.status !== 'draft') return false;
      if (statusFilter === 'viral' && !isQualifiedViralProduct(p)) return false;
      if (statusFilter === 'top' && !isQualifiedTopProduct(p, 'all')) return false;
      if (statusFilter === 'featured' && !p.isFeatured && !p.isPinned) return false;
      if (
        q &&
        !`${p.reelCode || ''} #${p.reelCode || ''} ${p.title} ${p.brand || ''} ${p.highlightTag}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    return sortProductsByCreatedAtDesc(list);
  }, [store.products, productFilter, categoryFilter, countryFilter, statusFilter]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    store.categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [store.categories]);

  const analyticsSummary = useMemo(() => {
    const activeCount = store.products.filter(
      (p) => p.isVisible !== false && p.status !== 'draft'
    ).length;
    const viralCount = store.products.filter((p) => isQualifiedViralProduct(p)).length;
    const latestCount = store.products.filter((p) => isQualifiedLatestProduct(p)).length;
    const topCount = store.products.filter((p) => isQualifiedTopProduct(p, 'all')).length;
    const totalViews = store.products.reduce((acc, p) => acc + (p.views || 0), 0);
    const totalInstagramClicks = store.products.reduce(
      (acc, p) => acc + (p.instagramClicks || 0),
      0
    );
    const totalClicks = store.products.reduce((acc, p) => acc + (p.buyClicks || 0), 0);
    const combinedClicks = totalClicks + totalInstagramClicks;
    const ctr = totalViews > 0 ? ((combinedClicks / totalViews) * 100).toFixed(1) : '0.0';
    return {
      totalProducts: store.products.length + archivedProducts.length,
      activeProducts: activeCount,
      viralProducts: viralCount,
      latestProducts: latestCount,
      topProducts: topCount,
      totalViews,
      totalInstagramClicks,
      totalClicks,
      combinedClicks,
      ctr,
      archivedCount: archivedProducts.length,
    };
  }, [store.products, archivedProducts.length]);

  const sortedByAnalytics = useMemo(
    () =>
      [...store.products].sort(
        (a, b) =>
          (b.buyClicks || 0) +
          (b.instagramClicks || 0) -
          ((a.buyClicks || 0) + (a.instagramClicks || 0))
      ),
    [store.products]
  );

  const adsList = useMemo(() => store.ads || [], [store.ads]);

  const adsSummary = useMemo(() => {
    const totalAds = adsList.length;
    const activeAdsCount = adsList.filter((a) => a.isActive).length;
    const totalImpressions = adsList.reduce((acc, a) => acc + (a.impressions || 0), 0);
    const totalClicks = adsList.reduce((acc, a) => acc + (a.clicks || 0), 0);
    return { totalAds, activeAdsCount, totalImpressions, totalClicks };
  }, [adsList]);

  // Auth Gate Screen
  if (authStatusLoading) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-20">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-4 animate-pulse">
          <div className="w-12 h-12 rounded-2xl bg-slate-200" />
          <div className="h-6 w-48 bg-slate-200 rounded-lg" />
          <div className="h-4 w-full bg-slate-100 rounded-lg" />
          <div className="h-11 w-full bg-slate-100 rounded-xl mt-4" />
          <div className="h-11 w-full bg-slate-200 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!authStatus.authenticated) {
    const isClaimMode = !authStatus.configured;
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-20">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8">
          <div className="w-12 h-12 rounded-2xl bg-[#0F172A] text-white flex items-center justify-center mb-5">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            {isClaimMode ? 'Set Up Admin Password' : 'Admin Dashboard Login'}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            {isClaimMode
              ? 'Create your store owner password to lock and manage products, categories, branding, and analytics.'
              : 'Enter your admin passcode to manage products, categories, banner styling, and analytics.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            {authError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {authError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {isClaimMode ? 'Create Admin Password (min 6 chars)' : 'Admin Password'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isClaimMode && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Confirm Admin Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full h-11 rounded-xl bg-[#0F172A] hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              {authBusy ? 'Verifying...' : isClaimMode ? 'Create & Unlock Dashboard' : 'Sign In to Admin'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Handlers for Category Manager
  const handleAddCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const next: Category = {
      id: `cat-${Date.now().toString(36)}`,
      name: trimmed,
      slug: trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      order: catDraft.length,
      visible: true,
    };
    setCatDraft((prev) => [...prev, next]);
    setNewCatName('');
  };

  const handleMoveCategory = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= catDraft.length) return;
    const copy = [...catDraft];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setCatDraft(copy.map((c, idx) => ({ ...c, order: idx })));
  };

  const handleSaveCategories = async () => {
    setCatSaving(true);
    try {
      await saveCategories(catDraft);
      showToast('Categories saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save categories.');
    } finally {
      setCatSaving(false);
    }
  };

  // Handlers for Branding Settings
  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsSaving(true);
    try {
      await saveSettings(settingsDraft);
      showToast('Branding & banner settings saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      setSettingsDraft((prev) => ({ ...prev, logoUrl: url }));
      showToast('Logo uploaded. Click Save Settings to publish.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  const handleDuplicateProduct = async (product: Product) => {
    try {
      await createProduct({
        title: `${product.title} (Copy)`,
        priceInr: product.priceInr,
        originalPriceInr: product.originalPriceInr,
        categoryId: product.categoryId,
        imageUrl: product.imageUrl,
        highlightTag: product.highlightTag,
        description: product.description,
        specs: product.specs || [],
        reelUrl: product.reelUrl,
        destinationUrl: product.destinationUrl,
        ctaLabel: product.ctaLabel || 'Buy Now',
        isTrending: product.isTrending,
        isPinned: false,
        isVisible: product.isVisible !== false,
      });
      showToast('Product duplicated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to duplicate product.');
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (newPwd.length < 6) {
      setPwdError('New password must be at least 6 characters.');
      return;
    }
    if (newPwd !== confirmNewPwd) {
      setPwdError('New passwords do not match.');
      return;
    }
    setPwdSaving(true);
    try {
      await changeAdminPassword(currentPwd, newPwd);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      showToast('Admin password updated.');
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setPwdSaving(false);
    }
  };

  const handleAddBrand = () => {
    const trimmed = newBrandName.trim();
    if (!trimmed) return;
    const next: BrandItem = {
      id: `brand-${Date.now().toString(36)}`,
      name: trimmed,
      slug: trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      visible: true,
    };
    setBrandsDraft((prev) => [...prev, next]);
    setNewBrandName('');
  };

  const handleSaveBrands = async () => {
    setBrandSaving(true);
    try {
      await saveBrands(brandsDraft);
      showToast('Brands saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save brands.', 'error');
    } finally {
      setBrandSaving(false);
    }
  };

  const handleAddCountry = () => {
    const code = newCountryCode.trim().toUpperCase();
    const name = newCountryName.trim();
    if (!code || !name) return;
    if (countriesDraft.some((c) => c.code === code)) {
      showToast('Country code already exists.', 'error');
      return;
    }
    setCountriesDraft((prev) => [
      ...prev,
      { code, name, currency: newCountryCurrency, visible: true },
    ]);
    setNewCountryCode('');
    setNewCountryName('');
  };

  const handleSaveCountries = async () => {
    setCountrySaving(true);
    try {
      await saveCountries(countriesDraft);
      showToast('Countries saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save countries.', 'error');
    } finally {
      setCountrySaving(false);
    }
  };

  const navItems: { id: AdminTab; label: string; Icon: typeof Package; badge?: number }[] = [
    { id: 'products', label: 'Products', Icon: Package },
    { id: 'ads', label: 'Ads (Image & Video)', Icon: Megaphone },
    {
      id: 'archive',
      label: 'Deleted / Archive',
      Icon: Archive,
      badge: archivedProducts.length,
    },
    { id: 'categories', label: 'Categories, Brands & Countries', Icon: FolderKanban },
    { id: 'branding', label: 'Branding & SEO', Icon: Palette },
    { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
    { id: 'security', label: 'Security', Icon: KeyRound },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      {/* Top Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-rose-700 text-white'
              : 'bg-[#0F172A] text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-200 shrink-0" />
          ) : (
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Admin Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">Admin Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Full control over products, 1-year archive, categories, storefront branding, and analytics.
          </p>
        </div>

        <button
          type="button"
          onClick={logoutAdmin}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* 9 Platform KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3 pt-5">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <p className="text-[11px] font-medium text-slate-500 truncate">Total Products</p>
          <p className="mt-1 font-display font-bold text-xl text-slate-900 tabular-nums">
            {analyticsSummary.totalProducts}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <p className="text-[11px] font-medium text-slate-500 truncate">Active Products</p>
          <p className="mt-1 font-display font-bold text-xl text-emerald-600 tabular-nums">
            {analyticsSummary.activeProducts}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <p className="text-[11px] font-medium text-slate-500 truncate">Viral Products</p>
          <p className="mt-1 font-display font-bold text-xl text-rose-600 tabular-nums">
            {analyticsSummary.viralProducts}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <p className="text-[11px] font-medium text-slate-500 truncate">Latest Products</p>
          <p className="mt-1 font-display font-bold text-xl text-indigo-600 tabular-nums">
            {analyticsSummary.latestProducts}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <p className="text-[11px] font-medium text-slate-500 truncate">Top Products</p>
          <p className="mt-1 font-display font-bold text-xl text-amber-600 tabular-nums">
            {analyticsSummary.topProducts}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <p className="text-[11px] font-medium text-slate-500 truncate">Total Views</p>
          <p className="mt-1 font-display font-bold text-xl text-slate-900 tabular-nums">
            {analyticsSummary.totalViews.toLocaleString()}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <p className="text-[11px] font-medium text-slate-500 truncate">Instagram Clicks</p>
          <p className="mt-1 font-display font-bold text-xl text-pink-600 tabular-nums">
            {analyticsSummary.totalInstagramClicks.toLocaleString()}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <p className="text-[11px] font-medium text-slate-500 truncate">Shopping Clicks</p>
          <p className="mt-1 font-display font-bold text-xl text-indigo-600 tabular-nums">
            {analyticsSummary.totalClicks.toLocaleString()}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5">
          <p className="text-[11px] font-medium text-slate-500 truncate">Archived</p>
          <p className="mt-1 font-display font-bold text-xl text-slate-700 tabular-nums">
            {analyticsSummary.archivedCount}
          </p>
        </div>
      </div>

      {/* Admin Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-4">
        {navItems.map(({ id, label, Icon, badge }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#0F172A] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
              {typeof badge === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-xs font-mono tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : badge > 0
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PRODUCT MANAGER */}
      {activeTab === 'products' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={productFilter}
                  onChange={(e) => setProductFilter(e.target.value)}
                  placeholder="Filter products..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="h-11 px-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">All Categories</option>
                {store.categories
                  .filter((c) => !c.isAllCategory)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>

              <select
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                aria-label="Filter by country"
                className="h-11 px-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">All Countries</option>
                {(store.countries || []).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="h-11 px-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="draft">Draft / Hidden</option>
                <option value="viral">Viral</option>
                <option value="top">Top Products</option>
                <option value="featured">Featured / Pinned</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setEditorOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#0F172A] hover:bg-indigo-600 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          </div>

          {selectedProductIds.length > 0 && (
            <div className="bg-indigo-50/90 border border-indigo-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-950">
                <span className="tabular-nums">{selectedProductIds.length} selected</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProductIds([]);
                    setConfirmBulkDelete(false);
                  }}
                  className="text-indigo-700 hover:underline font-medium"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      await bulkProductAction(selectedProductIds, 'publish');
                      showToast('Selected products published.');
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 text-xs font-semibold text-slate-700"
                >
                  Publish
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      await bulkProductAction(selectedProductIds, 'hide');
                      showToast('Selected products hidden.');
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-white border border-slate-200 hover:border-slate-400 text-xs font-semibold text-slate-700"
                >
                  Hide
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      await bulkProductAction(selectedProductIds, 'viral');
                      showToast('Approved selected as Viral.');
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-white border border-slate-200 hover:border-rose-300 text-xs font-semibold text-slate-700"
                >
                  Approve Viral
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      await bulkProductAction(selectedProductIds, 'top');
                      showToast('Promoted selected to Top Products.');
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-white border border-slate-200 hover:border-amber-300 text-xs font-semibold text-slate-700"
                >
                  Promote Top
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      await bulkProductAction(selectedProductIds, 'trending');
                      showToast('Marked selected as trending.');
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-white border border-slate-200 hover:border-amber-300 text-xs font-semibold text-slate-700"
                >
                  Mark Trending
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      await bulkProductAction(selectedProductIds, 'featured');
                      showToast('Marked selected as Featured.');
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 text-xs font-semibold text-slate-700"
                >
                  Mark Featured
                </button>
                <select
                  aria-label="Move selected products to category"
                  value={bulkCategoryId}
                  disabled={bulkBusy}
                  onChange={async (e) => {
                    const nextCat = e.target.value;
                    setBulkCategoryId('');
                    if (!nextCat) return;
                    setBulkBusy(true);
                    try {
                      await bulkProductAction(selectedProductIds, 'moveCategory', nextCat);
                      showToast('Moved selected products to category.');
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  <option value="">Move to Category...</option>
                  {store.categories
                    .filter((c) => !c.isAllCategory)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
                {confirmBulkDelete ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={async () => {
                        setBulkBusy(true);
                        try {
                          await bulkProductAction(selectedProductIds, 'delete');
                          setSelectedProductIds([]);
                          setConfirmBulkDelete(false);
                          showToast('Selected products moved to Deleted / Archive.');
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : 'Failed to archive selected products.',
                            'error'
                          );
                        } finally {
                          setBulkBusy(false);
                        }
                      }}
                      className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBulkDelete(false)}
                      className="h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => setConfirmBulkDelete(true)}
                    className="h-9 px-3 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-xs font-semibold text-rose-700"
                  >
                    Delete Selected
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all visible products"
                        checked={
                          filteredProducts.length > 0 &&
                          filteredProducts.every((p) => selectedProductIds.includes(p.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedProductIds(filteredProducts.map((p) => p.id));
                          } else {
                            setSelectedProductIds([]);
                          }
                          setConfirmBulkDelete(false);
                        }}
                        className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                      />
                    </th>
                    <th className="py-3.5 px-4">Product</th>
                    <th className="py-3.5 px-4">Category / Brand</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Created</th>
                    <th className="py-3.5 px-4 text-right">Price</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-center">Discovery Badges</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredProducts.map((product) => {
                    const isChecked = selectedProductIds.includes(product.id);
                    const isPublished = product.isVisible !== false && product.status !== 'draft';
                    const isViral = isQualifiedViralProduct(product);
                    const isTop = isQualifiedTopProduct(product, 'all');
                    return (
                      <tr
                        key={product.id}
                        className={`hover:bg-slate-50/60 transition-colors ${
                          !isPublished ? 'opacity-65' : ''
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Select ${product.title}`}
                            checked={isChecked}
                            onChange={(e) => {
                              setSelectedProductIds((prev) =>
                                e.target.checked
                                  ? [...prev, product.id]
                                  : prev.filter((id) => id !== product.id)
                              );
                              setConfirmBulkDelete(false);
                            }}
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-[220px]">
                            <img
                              src={product.imageUrl}
                              alt={product.title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-9 rounded-lg object-cover border border-slate-200 bg-slate-50 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate max-w-[260px]">
                                {product.reelCode && (
                                  <span className="font-mono text-xs text-indigo-600 mr-1.5">
                                    #{product.reelCode}
                                  </span>
                                )}
                                {product.title}
                              </p>
                              <p className="text-xs text-slate-500 truncate tabular-nums">
                                {(product.views || 0).toLocaleString()} views ·{' '}
                                {(product.instagramClicks || 0).toLocaleString()} IG ·{' '}
                                {(product.buyClicks || 0).toLocaleString()} shop
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          <div className="text-xs font-medium text-slate-800">
                            {categoryNameMap.get(product.categoryId) || 'Uncategorized'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {product.brand || '—'} · {product.countryCode || 'GLOBAL'}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                          <div className="text-xs font-medium text-slate-900">
                            {formatShortDate(product.createdAt)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatAgeLabel(product.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatProductPrice(product.priceInr, product.currency || 'INR')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={async () => {
                              await updateProduct(product.id, {
                                isVisible: !isPublished,
                                status: isPublished ? 'draft' : 'active',
                              });
                              showToast(
                                isPublished ? 'Product set to Draft.' : 'Product published live.'
                              );
                            }}
                            title={isPublished ? 'Set to Draft' : 'Publish to storefront'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              isPublished
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {isPublished ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>{isPublished ? 'Active' : 'Draft'}</span>
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            <button
                              type="button"
                              onClick={async () => {
                                const next = !product.isViral;
                                await updateProduct(product.id, {
                                  isViral: next,
                                  viralOverride: next ? 'approved' : 'excluded',
                                });
                                showToast(next ? 'Approved as Viral.' : 'Removed from Viral.');
                              }}
                              title="Toggle Viral approval"
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                isViral
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Viral
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const next = !product.isTop;
                                await updateProduct(product.id, {
                                  isTop: next,
                                  topOverride: next ? 'promoted' : 'excluded',
                                });
                                showToast(next ? 'Promoted to Top.' : 'Removed from Top.');
                              }}
                              title="Toggle Top Products promotion"
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                isTop
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Top
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await updateProduct(product.id, { isTrending: !product.isTrending });
                                showToast(
                                  product.isTrending ? 'Removed Trending.' : 'Marked Trending.'
                                );
                              }}
                              title="Toggle Trending"
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                product.isTrending
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Trend
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await updateProduct(product.id, { isPinned: !product.isPinned });
                                showToast(product.isPinned ? 'Unpinned.' : 'Pinned to top.');
                              }}
                              title="Toggle Pin"
                              className={`p-1 rounded-md text-[11px] font-semibold transition-colors ${
                                product.isPinned
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              <Pin className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                const directUrl = `${window.location.origin}/product/${encodeURIComponent(getProductSlug(product))}`;
                                try {
                                  await navigator.clipboard.writeText(directUrl);
                                  showToast('Direct product page URL copied.');
                                } catch {
                                  showToast('Could not copy link.');
                                }
                              }}
                              aria-label={`Copy direct link for ${product.title}`}
                              title="Copy SEO product URL (/product/...)"
                              className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                            >
                              <Link2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(product);
                                setEditorOpen(true);
                              }}
                              aria-label={`Edit ${product.title}`}
                              title="Edit product"
                              className="p-2 rounded-lg text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDuplicateProduct(product)}
                              aria-label={`Duplicate ${product.title}`}
                              title="Duplicate product"
                              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await deleteProduct(product.id);
                                  setSelectedProductIds((prev) =>
                                    prev.filter((id) => id !== product.id)
                                  );
                                  showToast('Product moved to Deleted / Archive.');
                                } catch (err) {
                                  showToast(
                                    err instanceof Error ? err.message : 'Failed to archive product.',
                                    'error'
                                  );
                                }
                              }}
                              aria-label={`Archive ${product.title}`}
                              title="Move to Deleted / Archive"
                              className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-500">
                        No products match your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: IMAGE & VIDEO ADS MANAGER */}
      {activeTab === 'ads' && (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                Image &amp; Video Ads Manager
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Upload image banners or MP4/WebM/YouTube video ads and place them across the storefront.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingAd(null);
                setAdEditorOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#0F172A] hover:bg-indigo-600 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create Image / Video Ad</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">Total Ads</p>
              <p className="mt-1.5 font-display font-bold text-2xl text-slate-900 tabular-nums">
                {adsSummary.totalAds}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">Active Ads</p>
              <p className="mt-1.5 font-display font-bold text-2xl text-emerald-600 tabular-nums">
                {adsSummary.activeAdsCount}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">Total Impressions</p>
              <p className="mt-1.5 font-display font-bold text-2xl text-slate-900 tabular-nums">
                {adsSummary.totalImpressions.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">Total Clicks</p>
              <p className="mt-1.5 font-display font-bold text-2xl text-indigo-600 tabular-nums">
                {adsSummary.totalClicks.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-4">Ad Creative</th>
                    <th className="py-3.5 px-4">Format</th>
                    <th className="py-3.5 px-4">Placement</th>
                    <th className="py-3.5 px-4 text-right">Impressions</th>
                    <th className="py-3.5 px-4 text-right">Clicks / CTR</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {adsList.map((ad) => {
                    const ctr =
                      ad.impressions > 0
                        ? ((ad.clicks / ad.impressions) * 100).toFixed(1)
                        : '0.0';
                    const previewThumb =
                      ad.type === 'image'
                        ? isSafeClientUrl(ad.mediaUrl, true)
                          ? ad.mediaUrl
                          : ''
                        : isSafeClientUrl(ad.posterUrl, true)
                          ? ad.posterUrl || ''
                          : '';
                    return (
                      <tr
                        key={ad.id}
                        className={`hover:bg-slate-50/60 transition-colors ${
                          !ad.isActive ? 'opacity-65' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-[220px]">
                            {previewThumb ? (
                              <img
                                src={previewThumb}
                                alt={ad.title}
                                referrerPolicy="no-referrer"
                                className="w-16 h-10 rounded-lg object-cover border border-slate-200 bg-slate-50 shrink-0"
                              />
                            ) : (
                              <div className="w-16 h-10 rounded-lg border border-slate-200 bg-slate-900 text-white flex items-center justify-center shrink-0">
                                {ad.type === 'video' ? (
                                  <Film className="w-4 h-4 text-rose-400" />
                                ) : (
                                  <ImageIcon className="w-4 h-4 text-indigo-400" />
                                )}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate max-w-[260px]">
                                {ad.title}
                              </p>
                              <p className="text-xs text-slate-500 truncate max-w-[260px]">
                                {ad.subtitle || ad.ctaLabel || 'Sponsored'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                          {ad.type === 'video' ? 'Video Ad' : 'Image Ad'}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                          {AD_PLACEMENT_LABELS[ad.placement] || ad.placement}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                          {(ad.impressions || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-indigo-600">
                            {(ad.clicks || 0).toLocaleString('en-IN')}
                          </span>{' '}
                          <span className="text-xs text-slate-400">({ctr}%)</span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={async () => {
                              await updateAd(ad.id, { isActive: !ad.isActive });
                              showToast(ad.isActive ? 'Ad paused.' : 'Ad is now live.');
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              ad.isActive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {ad.isActive ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>{ad.isActive ? 'Active' : 'Paused'}</span>
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAd(ad);
                                setAdEditorOpen(true);
                              }}
                              aria-label={`Edit ${ad.title}`}
                              title="Edit ad"
                              className="p-2 rounded-lg text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteAd(ad.id);
                                showToast('Ad deleted.');
                              }}
                              aria-label={`Delete ${ad.title}`}
                              title="Delete ad"
                              className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {adsList.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-500">
                        No image or video ads yet. Click &ldquo;Create Image / Video Ad&rdquo; to publish your first ad.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: DELETED / ARCHIVE */}
      {activeTab === 'archive' && (
        <section className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                Deleted / Archive ({archivedProducts.length})
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Products automatically move here after 1 year or when removed from the active catalog. Restore anytime or permanently delete.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={archiveSweepBusy}
                onClick={async () => {
                  setArchiveSweepBusy(true);
                  try {
                    const count = await runArchiveSweepNow();
                    showToast(
                      count > 0
                        ? `Archived ${count} expired product(s) over 1 year old.`
                        : 'Archive check complete: no newly expired products.'
                    );
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Archive check failed.',
                      'error'
                    );
                  } finally {
                    setArchiveSweepBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs sm:text-sm font-semibold text-slate-700 whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{archiveSweepBusy ? 'Checking...' : 'Check 1-Year Expiry'}</span>
              </button>

              <button
                type="button"
                disabled={archivedProducts.length === 0 || deletingAllArchived}
                onClick={() => setConfirmDeleteAllArchivedOpen(true)}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 disabled:pointer-events-none text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>
                  Delete All Archived Products ({archivedProducts.length})
                </span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-4">Product</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Original Created Date</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Archive Date</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Product Link</th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {archivedProducts.map((product) => {
                    const hasSafeImg = isSafeClientUrl(product.imageUrl, true);
                    const hasSafeLink = isSafeClientUrl(product.destinationUrl, false);
                    const busy = archiveBusyId === product.id;
                    return (
                      <tr key={product.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-[220px]">
                            {hasSafeImg ? (
                              <img
                                src={product.imageUrl}
                                alt={product.title}
                                referrerPolicy="no-referrer"
                                className="w-12 h-9 rounded-lg object-cover border border-slate-200 bg-slate-50 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-9 rounded-lg border border-slate-200 bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                <ImageOff className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate max-w-[260px]">
                                {product.reelCode && (
                                  <span className="font-mono text-xs text-indigo-600 mr-1.5">
                                    #{product.reelCode}
                                  </span>
                                )}
                                {product.title}
                              </p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {formatProductPrice(product.priceInr, product.currency || 'INR')} ·{' '}
                                {categoryNameMap.get(product.categoryId) || 'Uncategorized'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap tabular-nums">
                          {formatShortDate(product.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-amber-700 whitespace-nowrap tabular-nums">
                          {formatShortDate(product.archivedAt)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {hasSafeLink ? (
                            <a
                              href={product.destinationUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                            >
                              <span>Open Link</span>
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400">No link</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setArchiveBusyId(product.id);
                                try {
                                  await restoreArchivedProduct(product.id);
                                  showToast('Product restored to active catalog.');
                                } catch (err) {
                                  showToast(
                                    err instanceof Error ? err.message : 'Failed to restore product.',
                                    'error'
                                  );
                                } finally {
                                  setArchiveBusyId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-xs font-semibold text-emerald-700 transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setPendingPermanentDeleteProduct(product)}
                              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-xs font-semibold text-rose-700 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Permanently</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {archivedProducts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500">
                        No archived products right now. Products older than 1 year or removed from catalog appear here safely.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: CATEGORY MANAGER */}
      {activeTab === 'categories' && (
        <section className="max-w-3xl space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCategory();
                  }
                }}
                placeholder="New category name (e.g. Desk Setup)"
                className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleAddCategory}
                className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Category</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {catDraft.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-slate-50/50"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <span className="text-xs font-mono text-slate-400 w-5 tabular-nums">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={cat.name}
                      onChange={(e) =>
                        setCatDraft((prev) =>
                          prev.map((c) => (c.id === cat.id ? { ...c, name: e.target.value } : c))
                        )
                      }
                      className="flex-1 h-9 px-2.5 rounded-lg border border-transparent hover:border-slate-200 focus:border-indigo-500 focus:bg-white text-sm font-medium text-slate-900 bg-transparent focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveCategory(idx, -1)}
                      aria-label="Move up"
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === catDraft.length - 1}
                      onClick={() => handleMoveCategory(idx, 1)}
                      aria-label="Move down"
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>

                    {!cat.isAllCategory && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setCatDraft((prev) =>
                              prev.map((c) =>
                                c.id === cat.id ? { ...c, visible: !c.visible } : c
                              )
                            )
                          }
                          title={cat.visible ? 'Hide tab' : 'Show tab'}
                          className={`p-2 rounded-lg transition-colors ${
                            cat.visible
                              ? 'text-emerald-600 hover:bg-emerald-50'
                              : 'text-slate-400 hover:bg-slate-100'
                          }`}
                        >
                          {cat.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCatDraft((prev) => prev.filter((c) => c.id !== cat.id))
                          }
                          aria-label={`Remove ${cat.name}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={catSaving}
                onClick={handleSaveCategories}
                className="h-11 px-6 rounded-xl bg-[#0F172A] hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {catSaving ? 'Saving...' : 'Save Categories'}
              </button>
            </div>
          </div>

          {/* BRANDS MANAGER */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">Brands Manager</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage brands shown in product creation and Advanced Search filters.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={newBrandName}
                onChange={(e) => setNewBrandName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddBrand();
                  }
                }}
                placeholder="New brand name (e.g. Lumina Home)"
                className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleAddBrand}
                className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Brand</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {brandsDraft.map((brand) => (
                <div
                  key={brand.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white hover:bg-slate-50/50"
                >
                  <input
                    type="text"
                    value={brand.name}
                    onChange={(e) =>
                      setBrandsDraft((prev) =>
                        prev.map((b) =>
                          b.id === brand.id
                            ? {
                                ...b,
                                name: e.target.value,
                                slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                              }
                            : b
                        )
                      )
                    }
                    className="flex-1 h-9 px-2.5 rounded-lg border border-transparent hover:border-slate-200 focus:border-indigo-500 text-sm font-medium text-slate-900 bg-transparent focus:outline-none"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setBrandsDraft((prev) =>
                          prev.map((b) => (b.id === brand.id ? { ...b, visible: !b.visible } : b))
                        )
                      }
                      className={`p-2 rounded-lg transition-colors ${
                        brand.visible
                          ? 'text-emerald-600 hover:bg-emerald-50'
                          : 'text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      {brand.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBrandsDraft((prev) => prev.filter((b) => b.id !== brand.id))
                      }
                      aria-label={`Remove ${brand.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {brandsDraft.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">No brands configured yet.</p>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={brandSaving}
                onClick={handleSaveBrands}
                className="h-11 px-6 rounded-xl bg-[#0F172A] hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {brandSaving ? 'Saving...' : 'Save Brands'}
              </button>
            </div>
          </div>

          {/* COUNTRIES & CURRENCIES MANAGER */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
                <Globe2 className="w-5 h-5 text-indigo-600" />
                <span>Countries &amp; Native Currencies</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure supported countries and their native listing currencies.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                maxLength={8}
                value={newCountryCode}
                onChange={(e) => setNewCountryCode(e.target.value.toUpperCase())}
                placeholder="Code (e.g. JP)"
                className="h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={newCountryName}
                onChange={(e) => setNewCountryName(e.target.value)}
                placeholder="Country Name (e.g. Japan)"
                className="sm:col-span-2 h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
              <div className="flex gap-2">
                <select
                  value={newCountryCurrency}
                  onChange={(e) => setNewCountryCurrency(e.target.value as CurrencyCode)}
                  className="flex-1 h-11 px-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {(['INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD'] as CurrencyCode[]).map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
                <button
                  type="button"
                  onClick={handleAddCountry}
                  className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-sm font-semibold shrink-0"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {countriesDraft.map((country) => (
                <div
                  key={country.code}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white hover:bg-slate-50/50"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <span className="font-mono text-xs font-bold text-indigo-600 w-16 shrink-0">
                      {country.code}
                    </span>
                    <input
                      type="text"
                      value={country.name}
                      onChange={(e) =>
                        setCountriesDraft((prev) =>
                          prev.map((c) =>
                            c.code === country.code ? { ...c, name: e.target.value } : c
                          )
                        )
                      }
                      className="flex-1 h-9 px-2.5 rounded-lg border border-transparent hover:border-slate-200 focus:border-indigo-500 text-sm font-medium text-slate-900 bg-transparent focus:outline-none"
                    />
                    <span className="text-xs font-mono text-slate-500">{country.currency}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setCountriesDraft((prev) =>
                          prev.map((c) =>
                            c.code === country.code ? { ...c, visible: !c.visible } : c
                          )
                        )
                      }
                      className={`p-2 rounded-lg transition-colors ${
                        country.visible
                          ? 'text-emerald-600 hover:bg-emerald-50'
                          : 'text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      {country.visible ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                    {country.code !== 'GLOBAL' && (
                      <button
                        type="button"
                        onClick={() =>
                          setCountriesDraft((prev) =>
                            prev.filter((c) => c.code !== country.code)
                          )
                        }
                        aria-label={`Remove ${country.name}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={countrySaving}
                onClick={handleSaveCountries}
                className="h-11 px-6 rounded-xl bg-[#0F172A] hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {countrySaving ? 'Saving...' : 'Save Countries'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: BRANDING & BANNER SETTINGS */}
      {activeTab === 'branding' && (
        <section className="max-w-3xl">
          <form
            onSubmit={handleSaveSettings}
            className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5"
          >
            {/* Live Gradient Preview */}
            <div
              className="rounded-2xl p-5 border border-slate-200/80 text-center"
              style={{
                background: `linear-gradient(135deg, ${settingsDraft.bannerGradientFrom} 0%, ${settingsDraft.bannerGradientTo} 100%)`,
              }}
            >
              <p className="font-display font-extrabold text-xl text-slate-900">
                {settingsDraft.heroTitlePrefix}{' '}
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      'linear-gradient(90deg, #F58529 0%, #DD2A7B 42%, #8134AF 76%, #515BD4 100%)',
                  }}
                >
                  {settingsDraft.heroTitleHighlight}
                </span>
              </p>
              <p className="text-xs text-slate-600 mt-1">{settingsDraft.heroSubtitle}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Brand Name
                </label>
                <input
                  type="text"
                  required
                  value={settingsDraft.brandName}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, brandName: e.target.value }))
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Logo URL or Upload
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={settingsDraft.logoUrl}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, logoUrl: e.target.value }))
                    }
                    placeholder="Leave blank for monogram"
                    className="flex-1 h-11 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                  />
                  <label className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-4 h-4" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hero Heading Prefix
                </label>
                <input
                  type="text"
                  required
                  value={settingsDraft.heroTitlePrefix}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, heroTitlePrefix: e.target.value }))
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hero Gradient Word
                </label>
                <input
                  type="text"
                  required
                  value={settingsDraft.heroTitleHighlight}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, heroTitleHighlight: e.target.value }))
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hero Subtitle
                </label>
                <textarea
                  rows={2}
                  value={settingsDraft.heroSubtitle}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, heroSubtitle: e.target.value }))
                  }
                  className="w-full p-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Banner Gradient Colors */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Banner Gradient Start
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settingsDraft.bannerGradientFrom}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, bannerGradientFrom: e.target.value }))
                    }
                    className="h-11 w-14 rounded-xl border border-slate-200 cursor-pointer p-1 bg-white"
                  />
                  <input
                    type="text"
                    value={settingsDraft.bannerGradientFrom}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, bannerGradientFrom: e.target.value }))
                    }
                    className="flex-1 h-11 px-3 rounded-xl border border-slate-200 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Banner Gradient End
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settingsDraft.bannerGradientTo}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, bannerGradientTo: e.target.value }))
                    }
                    className="h-11 w-14 rounded-xl border border-slate-200 cursor-pointer p-1 bg-white"
                  />
                  <input
                    type="text"
                    value={settingsDraft.bannerGradientTo}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, bannerGradientTo: e.target.value }))
                    }
                    className="flex-1 h-11 px-3 rounded-xl border border-slate-200 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <span className="block text-[11px] font-medium text-slate-500 mb-2">
                  Pastel Gradient Presets:
                </span>
                <div className="flex flex-wrap gap-2">
                  {GRADIENT_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          bannerGradientFrom: preset.from,
                          bannerGradientTo: preset.to,
                        }))
                      }
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:border-indigo-300"
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-slate-200"
                        style={{
                          background: `linear-gradient(135deg, ${preset.from}, ${preset.to})`,
                        }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Instagram Handle
                </label>
                <input
                  type="text"
                  value={settingsDraft.instagramHandle || ''}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, instagramHandle: e.target.value }))
                  }
                  placeholder="@sofriday"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Instagram Profile URL
                </label>
                <input
                  type="url"
                  value={settingsDraft.instagramUrl}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, instagramUrl: e.target.value }))
                  }
                  placeholder="https://instagram.com/yourhandle"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  WhatsApp Support URL
                </label>
                <input
                  type="url"
                  value={settingsDraft.whatsappUrl}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, whatsappUrl: e.target.value }))
                  }
                  placeholder="https://wa.me/919999999999"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Header Search Placeholder
                </label>
                <input
                  type="text"
                  value={settingsDraft.searchPlaceholderHeader}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({
                      ...prev,
                      searchPlaceholderHeader: e.target.value,
                    }))
                  }
                  placeholder='Search for "Smart Gadgets"'
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hero Search Placeholder
                </label>
                <input
                  type="text"
                  value={settingsDraft.searchPlaceholderHero}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({
                      ...prev,
                      searchPlaceholderHero: e.target.value,
                    }))
                  }
                  placeholder="Search viral product..."
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                <h3 className="font-display font-bold text-sm text-slate-900 mb-3">
                  Storefront Layout, Badges &amp; Controls
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Hero Left Badge Text
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.heroLeftBadge || ''}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({ ...prev, heroLeftBadge: e.target.value }))
                      }
                      placeholder="48.2K Likes"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Hero Right Badge Text
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.heroRightBadge || ''}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({ ...prev, heroRightBadge: e.target.value }))
                      }
                      placeholder="100% Trending"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Latest Section Heading
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.latestSectionTitle || ''}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          latestSectionTitle: e.target.value,
                        }))
                      }
                      placeholder="Latest Gadgets"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Budget Filter Max Price (₹ INR)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={1000000}
                      value={settingsDraft.budgetFilterMaxInr || 1500}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          budgetFilterMaxInr: Number(e.target.value) || 1500,
                        }))
                      }
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      WhatsApp Button Label
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.whatsappLabel || ''}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({ ...prev, whatsappLabel: e.target.value }))
                      }
                      placeholder="WhatsApp Help"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Footer Tagline
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.footerTagline || ''}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({ ...prev, footerTagline: e.target.value }))
                      }
                      placeholder="Curated viral gadgets & verified deal links."
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="sm:col-span-2 flex flex-wrap items-center gap-6 pt-1">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={settingsDraft.showHeroBadges !== false}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            showHeroBadges: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                      />
                      <span className="text-sm font-medium text-slate-800">
                        Show Floating Hero Badges
                      </span>
                    </label>

                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={settingsDraft.showQuickFilters !== false}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            showQuickFilters: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                      />
                      <span className="text-sm font-medium text-slate-800">
                        Show Quick Filter Bar
                      </span>
                    </label>

                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(settingsDraft.maintenanceMode)}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            maintenanceMode: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded text-amber-600 border-slate-300"
                      />
                      <span className="text-sm font-medium text-slate-800">
                        Pause Storefront (Maintenance Mode)
                      </span>
                    </label>
                  </div>

                  {settingsDraft.maintenanceMode && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Maintenance Notice Message
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.maintenanceMessage || ''}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            maintenanceMessage: e.target.value,
                          }))
                        }
                        placeholder="We are updating new viral gadget deals. Back shortly!"
                        className="w-full h-11 px-3.5 rounded-xl border border-amber-300 bg-amber-50/40 text-sm focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* SEO, Sitemap & Global Localization Settings */}
              <div className="sm:col-span-2 pt-4 border-t border-slate-100 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Global Defaults &amp; Search Engine Optimization (SEO)
                  </h3>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <a
                      href="/sitemap.xml"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                    >
                      <span>sitemap.xml</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href="/robots.txt"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                    >
                      <span>robots.txt</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Default SEO Meta Title
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.seoMetaTitle || ''}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({ ...prev, seoMetaTitle: e.target.value }))
                      }
                      placeholder="Sofriday — Global Instagram Viral Products & Discovery Platform"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Default SEO Meta Description
                    </label>
                    <textarea
                      rows={2}
                      value={settingsDraft.seoMetaDescription || ''}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          seoMetaDescription: e.target.value,
                        }))
                      }
                      placeholder="Explore trending Instagram Reels products, viral creator finds..."
                      className="w-full p-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Canonical Base URL (Production Domain)
                    </label>
                    <input
                      type="url"
                      value={settingsDraft.canonicalBaseUrl || ''}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          canonicalBaseUrl: e.target.value,
                        }))
                      }
                      placeholder="https://sofriday.com"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Default Platform Language
                    </label>
                    <select
                      value={settingsDraft.defaultLocale || 'en'}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          defaultLocale: e.target.value as SupportedLocale,
                        }))
                      }
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm"
                    >
                      {LOCALE_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={settingsDraft.allowSearchIndexing !== false}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            allowSearchIndexing: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                      />
                      <span className="text-sm font-medium text-slate-800">
                        Allow Search Engine Indexing (robots.txt Allow: /)
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={settingsSaving}
                className="h-11 px-6 rounded-xl bg-[#0F172A] hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {settingsSaving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 4: ANALYTICS OVERVIEW */}
      {activeTab === 'analytics' && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Total Product Views</span>
                <Eye className="w-4 h-4 text-indigo-500" />
              </div>
              <p className="mt-2 font-display font-bold text-2xl text-slate-900 tabular-nums">
                {analyticsSummary.totalViews.toLocaleString()}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Instagram Clicks</span>
                <Instagram className="w-4 h-4 text-pink-600" />
              </div>
              <p className="mt-2 font-display font-bold text-2xl text-slate-900 tabular-nums">
                {analyticsSummary.totalInstagramClicks.toLocaleString()}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Shopping Clicks</span>
                <MousePointerClick className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="mt-2 font-display font-bold text-2xl text-slate-900 tabular-nums">
                {analyticsSummary.totalClicks.toLocaleString()}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Combined Click-Through Rate</span>
                <BarChart3 className="w-4 h-4 text-amber-500" />
              </div>
              <p className="mt-2 font-display font-bold text-2xl text-slate-900 tabular-nums">
                {analyticsSummary.ctr}%
              </p>
            </div>
          </div>

          {/* Weekly / Monthly Time-Series SVG Engagement Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900">
                  Engagement Trend ({analyticsWindow === 7 ? 'Last 7 Days' : 'Last 30 Days'})
                </h2>
                <p className="text-xs text-slate-500">
                  Deduplicated daily views vs Instagram &amp; shopping outbound clicks.
                </p>
              </div>
              <div className="inline-flex p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setAnalyticsWindow(7)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    analyticsWindow === 7
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Weekly (7d)
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyticsWindow(30)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    analyticsWindow === 30
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Monthly (30d)
                </button>
              </div>
            </div>

            {analyticsLoading && !analyticsSummaryData ? (
              <div className="h-44 rounded-xl bg-slate-50 animate-pulse" />
            ) : (
              (() => {
                const rawSeries = analyticsSummaryData?.dailySeries30d || [];
                const sliced = rawSeries.slice(-analyticsWindow);
                const maxVal = Math.max(
                  1,
                  ...sliced.map((d) =>
                    Math.max(d.views || 0, (d.instagramClicks || 0) + (d.shoppingClicks || 0))
                  )
                );
                return (
                  <div className="space-y-3">
                    <div className="flex items-center gap-4 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" />
                        Views
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-pink-500 inline-block" />
                        IG + Shop Clicks
                      </span>
                    </div>

                    <div className="w-full overflow-x-auto no-scrollbar">
                      <div className="min-w-[460px] h-44 flex items-end gap-1.5 pt-4 pb-1 border-b border-slate-200">
                        {sliced.map((day) => {
                          const totalDayClicks =
                            (day.instagramClicks || 0) + (day.shoppingClicks || 0);
                          const viewHeight = Math.round(((day.views || 0) / maxVal) * 100);
                          const clickHeight = Math.round((totalDayClicks / maxVal) * 100);
                          return (
                            <div
                              key={day.date}
                              title={`${day.date}: ${day.views} views, ${day.instagramClicks} IG clicks, ${day.shoppingClicks} shop clicks`}
                              className="flex-1 h-full flex flex-col justify-end items-center gap-1 group"
                            >
                              <div className="w-full h-full flex items-end justify-center gap-0.5 px-0.5">
                                <div
                                  style={{ height: `${Math.max(day.views > 0 ? 6 : 2, viewHeight)}%` }}
                                  className="w-1/2 max-w-[12px] bg-indigo-500/85 group-hover:bg-indigo-600 rounded-t-sm transition-all"
                                />
                                <div
                                  style={{
                                    height: `${Math.max(totalDayClicks > 0 ? 6 : 2, clickHeight)}%`,
                                  }}
                                  className="w-1/2 max-w-[12px] bg-pink-500/85 group-hover:bg-pink-600 rounded-t-sm transition-all"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="min-w-[460px] flex justify-between text-[10px] font-mono text-slate-400 pt-1.5 tabular-nums">
                        <span>{sliced[0]?.date || ''}</span>
                        <span>{sliced[Math.floor(sliced.length / 2)]?.date || ''}</span>
                        <span>{sliced[sliced.length - 1]?.date || ''}</span>
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display font-semibold text-base text-slate-900">
                Per-Product Engagement Breakdown
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const header = [
                      'ID',
                      'Title',
                      'Country',
                      'Currency',
                      'Price',
                      'Views',
                      'DetailVisits',
                      'InstagramClicks',
                      'ShoppingClicks',
                    ].join(',');
                    const rows = sortedByAnalytics.map((p) =>
                      [
                        `"${p.id}"`,
                        `"${(p.title || '').replace(/"/g, '""')}"`,
                        `"${p.countryCode || 'GLOBAL'}"`,
                        `"${p.currency || 'INR'}"`,
                        p.priceInr,
                        p.views || 0,
                        p.detailVisits || 0,
                        p.instagramClicks || 0,
                        p.buyClicks || 0,
                      ].join(',')
                    );
                    const blob = new Blob([[header, ...rows].join('\n')], {
                      type: 'text/csv;charset=utf-8;',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `sofriday-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                    showToast('Analytics CSV exported.');
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>

                {confirmResetAnalytics ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await resetAnalytics();
                        setConfirmResetAnalytics(false);
                        showToast('All view and click counters reset to 0.');
                      }}
                      className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
                    >
                      Confirm Reset to 0
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAnalytics(false)}
                      className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAnalytics(true)}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Counters</span>
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Country</th>
                    <th className="py-3 px-4 text-right">Price</th>
                    <th className="py-3 px-4 text-right">Views</th>
                    <th className="py-3 px-4 text-right">Detail Visits</th>
                    <th className="py-3 px-4 text-right">IG Clicks</th>
                    <th className="py-3 px-4 text-right">Shop Clicks</th>
                    <th className="py-3 px-4 text-right">CTR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {sortedByAnalytics.map((p) => {
                    const totalClicks = (p.buyClicks || 0) + (p.instagramClicks || 0);
                    const ctr = p.views > 0 ? ((totalClicks / p.views) * 100).toFixed(1) : '0.0';
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-medium text-slate-900">{p.title}</td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-500">
                          {p.countryCode || 'GLOBAL'}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                          {formatProductPrice(p.priceInr, p.currency || 'INR')}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-medium text-slate-900">
                          {(p.views || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                          {(p.detailVisits || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-semibold text-pink-600">
                          {(p.instagramClicks || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-semibold text-indigo-600">
                          {(p.buyClicks || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-700">{ctr}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Timestamped Click & View Events */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-display font-semibold text-base text-slate-900">
                Recent Verified Click &amp; Visit Log
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Deduplicated visitor interactions recorded in real time.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {(analyticsSummaryData?.recentEvents || []).slice(0, 25).map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {ev.productTitle}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono text-indigo-600">
                        {ev.eventType}
                      </td>
                      <td className="py-2.5 px-4 text-right text-xs text-slate-500 tabular-nums">
                        {formatTimeZoneDate(ev.createdAt)}
                      </td>
                    </tr>
                  ))}
                  {(!analyticsSummaryData || analyticsSummaryData.recentEvents.length === 0) && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-xs text-slate-500">
                        No recent events recorded yet. Events appear as visitors browse and click links.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 5: SECURITY & BACKUP */}
      {activeTab === 'security' && (
        <section className="max-w-2xl space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                Store Backup &amp; Restore
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Download a full JSON backup of your products, categories, branding, and click stats, or restore from a saved backup file.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(store, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `sofriday-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast('Store backup downloaded.');
                }}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#0F172A] hover:bg-indigo-600 text-white text-sm font-semibold transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download Backup (.json)</span>
              </button>

              <label className="inline-flex items-center gap-2 h-11 px-5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                <span>Restore from Backup</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    try {
                      const text = await file.text();
                      const parsed = JSON.parse(text) as PublicStoreData;
                      await restoreBackup(parsed);
                      showToast('Store restored from backup.');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Invalid backup file.');
                    }
                  }}
                />
              </label>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                Catalog Reset &amp; Quick Clear
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Start fresh with an empty product catalog or restore the default Sofriday starter products and categories anytime.
              </p>
            </div>

            {confirmCatalogAction ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-amber-900">
                  {confirmCatalogAction === 'clearProducts'
                    ? 'Move all active products to Deleted / Archive? (Download a backup first if needed.)'
                    : 'Restore the 8 default Sofriday sample products and categories?'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={catalogBusy}
                    onClick={async () => {
                      setCatalogBusy(true);
                      try {
                        await catalogAction(confirmCatalogAction);
                        setSelectedProductIds([]);
                        showToast(
                          confirmCatalogAction === 'clearProducts'
                            ? 'Active products moved to Deleted / Archive.'
                            : 'Default catalog restored.'
                        );
                        setConfirmCatalogAction(null);
                      } catch (err) {
                        showToast(
                          err instanceof Error ? err.message : 'Catalog action failed.',
                          'error'
                        );
                      } finally {
                        setCatalogBusy(false);
                      }
                    }}
                    className="h-9 px-3.5 rounded-lg bg-[#0F172A] hover:bg-indigo-600 text-white text-xs font-semibold"
                  >
                    {catalogBusy ? 'Applying...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCatalogAction(null)}
                    className="h-9 px-3 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-600"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmCatalogAction('restoreDefaults')}
                  className="inline-flex items-center gap-2 h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Restore Sample Catalog</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCatalogAction('clearProducts')}
                  className="inline-flex items-center gap-2 h-11 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Clear All Products</span>
                </button>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                Admin Access &amp; Password
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {authStatus.envOverride
                  ? 'Passcode is currently managed via the ADMIN_PASSCODE environment secret.'
                  : 'Update your dashboard password anytime. Changes apply immediately.'}
              </p>
            </div>

            {!authStatus.envOverride && (
              <form onSubmit={handleChangePassword} className="space-y-4">
                {pwdError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                    {pwdError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    New Password (min 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmNewPwd}
                    onChange={(e) => setConfirmNewPwd(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={pwdSaving}
                    className="h-11 px-6 rounded-xl bg-[#0F172A] hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                  >
                    {pwdSaving ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      )}

      <ProductEditorModal
        isOpen={editorOpen}
        editingProduct={editingProduct}
        categories={store.categories}
        brands={store.brands || []}
        countries={store.countries || []}
        onClose={() => setEditorOpen(false)}
        onUploadImage={uploadImageFile}
        onSave={async (payload) => {
          if (editingProduct) {
            await updateProduct(editingProduct.id, payload);
            showToast('Product updated.');
          } else {
            await createProduct(payload);
            showToast('Product created.');
          }
        }}
      />

      <AdEditorModal
        isOpen={adEditorOpen}
        editingAd={editingAd}
        onClose={() => setAdEditorOpen(false)}
        onUploadMedia={uploadMediaFile}
        onSave={async (payload) => {
          if (editingAd) {
            await updateAd(editingAd.id, payload);
            showToast('Ad updated.');
          } else {
            await createAd(payload);
            showToast('Ad published.');
          }
        }}
      />

      {/* Confirmation Dialog: Delete All Archived Products */}
      {confirmDeleteAllArchivedOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-all-archived-title"
          onClick={() => !deletingAllArchived && setConfirmDeleteAllArchivedOpen(false)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="delete-all-archived-title"
                className="font-display font-bold text-lg text-slate-900"
              >
                Delete All Archived Products?
              </h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                You are about to permanently delete{' '}
                <strong className="text-slate-900 tabular-nums">
                  {archivedProducts.length}
                </strong>{' '}
                archived {archivedProducts.length === 1 ? 'product' : 'products'}. This action cannot be undone.
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Active homepage products, categories, website settings, and advertisements will not be deleted.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingAllArchived}
                onClick={() => setConfirmDeleteAllArchivedOpen(false)}
                className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAllArchived}
                onClick={async () => {
                  setDeletingAllArchived(true);
                  try {
                    const deleted = await deleteAllArchivedProducts();
                    setConfirmDeleteAllArchivedOpen(false);
                    showToast(`Permanently deleted ${deleted} archived product(s).`);
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Failed to delete archived products.',
                      'error'
                    );
                  } finally {
                    setDeletingAllArchived(false);
                  }
                }}
                className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {deletingAllArchived
                  ? 'Deleting...'
                  : `Permanently Delete All (${archivedProducts.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Individual Permanent Delete */}
      {pendingPermanentDeleteProduct && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-single-archived-title"
          onClick={() =>
            archiveBusyId !== pendingPermanentDeleteProduct.id &&
            setPendingPermanentDeleteProduct(null)
          }
        >
          <div
            className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="delete-single-archived-title"
                className="font-display font-bold text-lg text-slate-900"
              >
                Permanently Delete Archived Product?
              </h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Permanently remove{' '}
                <strong className="text-slate-900">{pendingPermanentDeleteProduct.title}</strong> from
                the archive? This cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={archiveBusyId === pendingPermanentDeleteProduct.id}
                onClick={() => setPendingPermanentDeleteProduct(null)}
                className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={archiveBusyId === pendingPermanentDeleteProduct.id}
                onClick={async () => {
                  const target = pendingPermanentDeleteProduct;
                  setArchiveBusyId(target.id);
                  try {
                    await permanentlyDeleteArchivedProduct(target.id);
                    setPendingPermanentDeleteProduct(null);
                    showToast('Archived product permanently deleted.');
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Failed to permanently delete product.',
                      'error'
                    );
                  } finally {
                    setArchiveBusyId(null);
                  }
                }}
                className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {archiveBusyId === pendingPermanentDeleteProduct.id
                  ? 'Deleting...'
                  : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
