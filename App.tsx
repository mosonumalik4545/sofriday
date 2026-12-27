import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { Header, type AppDiscoveryRoute } from './components/Header';
import { ProductDetailPage } from './components/ProductDetailPage';
import { StorefrontView } from './components/StorefrontView';
import { StoreProvider, useStore } from './context/StoreContext';
import type { Product } from './types/store';
import { getProductSlug, isSafeClientUrl } from './utils/formatters';

interface ParsedRouteState {
  route: AppDiscoveryRoute;
  productParam: string | null;
}

function parseLocationToRoute(): ParsedRouteState {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const legacyProductId = params.get('p');

  if (legacyProductId) {
    return { route: 'product', productParam: legacyProductId };
  }
  if (path.startsWith('/admin')) {
    return { route: 'admin', productParam: null };
  }
  if (path.startsWith('/product/')) {
    const slugOrId = decodeURIComponent(path.slice('/product/'.length));
    return { route: 'product', productParam: slugOrId || null };
  }
  if (path === '/viral') return { route: 'viral', productParam: null };
  if (path === '/latest') return { route: 'latest', productParam: null };
  if (path === '/top') return { route: 'top', productParam: null };
  if (path === '/trending') return { route: 'trending', productParam: null };
  if (path === '/categories') return { route: 'categories', productParam: null };
  if (path === '/search') return { route: 'search', productParam: null };
  return { route: 'home', productParam: null };
}

function getPathForRoute(route: AppDiscoveryRoute, productSlugOrId?: string): string {
  switch (route) {
    case 'admin':
      return '/admin';
    case 'viral':
      return '/viral';
    case 'latest':
      return '/latest';
    case 'top':
      return '/top';
    case 'trending':
      return '/trending';
    case 'categories':
      return '/categories';
    case 'search':
      return '/search';
    case 'product':
      return productSlugOrId ? `/product/${encodeURIComponent(productSlugOrId)}` : '/';
    default:
      return '/';
  }
}

function AppShell() {
  const { store, isLoading } = useStore();
  const [routeState, setRouteState] = useState<ParsedRouteState>(() => parseLocationToRoute());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>('cat-latest');

  useEffect(() => {
    const onPopState = () => {
      setRouteState(parseLocationToRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const selectedProduct = useMemo(() => {
    if (routeState.route !== 'product' || !routeState.productParam) return null;
    const key = routeState.productParam.toLowerCase();
    return (
      store.products.find(
        (p) =>
          !p.isArchived &&
          p.isVisible !== false &&
          p.status !== 'draft' &&
          (p.id.toLowerCase() === key ||
            (p.slug || '').toLowerCase() === key ||
            getProductSlug(p).toLowerCase() === key)
      ) || null
    );
  }, [routeState, store.products]);

  // Keep SEO document title, meta description & canonical URL synced for non-PDP views
  useEffect(() => {
    if (routeState.route === 'product' && selectedProduct) return;

    const baseOrigin = (store.settings.canonicalBaseUrl || window.location.origin).replace(/\/+$/, '');
    const routeTitles: Record<AppDiscoveryRoute, string> = {
      home: store.settings.seoMetaTitle || `${store.settings.brandName} — Global Instagram Viral Products`,
      viral: `Instagram Viral Products — ${store.settings.brandName}`,
      latest: `Latest Products — ${store.settings.brandName}`,
      top: `Top Products — ${store.settings.brandName}`,
      trending: `Trending Products — ${store.settings.brandName}`,
      categories: `Explore Categories — ${store.settings.brandName}`,
      search: `Search Products — ${store.settings.brandName}`,
      product: `${store.settings.brandName}`,
      admin: `Admin Dashboard — ${store.settings.brandName}`,
    };

    const title = routeTitles[routeState.route] || routeTitles.home;
    const desc =
      store.settings.seoMetaDescription ||
      store.settings.heroSubtitle ||
      'Discover trending Instagram products and verified store links.';
    const currentPath = getPathForRoute(routeState.route);
    const canonicalUrl = `${baseOrigin}${currentPath}`;

    document.title = title;

    const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setMeta('meta[name="description"]', 'name', 'description', desc);
    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', desc);
    setMeta('meta[property="og:type"]', 'property', 'og:type', 'website');
    if (isSafeClientUrl(store.settings.logoUrl)) {
      const absLogo = store.settings.logoUrl.startsWith('http')
        ? store.settings.logoUrl
        : `${baseOrigin}${store.settings.logoUrl}`;
      setMeta('meta[property="og:image"]', 'property', 'og:image', absLogo);
    }

    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;
  }, [routeState.route, selectedProduct, store.settings]);

  const handleNavigate = useCallback((nextRoute: AppDiscoveryRoute) => {
    const targetPath = getPathForRoute(nextRoute);
    if (window.location.pathname + window.location.search !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRouteState({ route: nextRoute, productParam: null });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenProduct = useCallback((product: Product) => {
    const slug = getProductSlug(product);
    const targetPath = getPathForRoute('product', slug);
    if (window.location.pathname + window.location.search !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRouteState({ route: 'product', productParam: slug });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      <Header
        settings={store.settings}
        activeRoute={routeState.route}
        onNavigate={handleNavigate}
      />

      <div className="flex-1">
        {routeState.route === 'admin' ? (
          <AdminDashboard />
        ) : routeState.route === 'product' ? (
          selectedProduct ? (
            <ProductDetailPage
              product={selectedProduct}
              onBack={() => handleNavigate('home')}
              onSelectProduct={handleOpenProduct}
              onSelectCategory={(catId) => {
                setSelectedCategoryId(catId);
                handleNavigate('categories');
              }}
            />
          ) : isLoading ? (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-pulse">
                <div className="aspect-[4/3] rounded-3xl bg-slate-200" />
                <div className="space-y-4">
                  <div className="h-6 w-36 bg-slate-200 rounded-lg" />
                  <div className="h-10 w-3/4 bg-slate-200 rounded-xl" />
                  <div className="h-24 w-full bg-slate-100 rounded-2xl" />
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
              <h1 className="font-display font-bold text-2xl text-slate-900">
                Product Not Available
              </h1>
              <p className="text-sm text-slate-500">
                This product may have expired, been archived, or moved.
              </p>
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                className="h-11 px-6 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-indigo-600 transition-colors"
              >
                Back to Home
              </button>
            </div>
          )
        ) : (
          <StorefrontView
            activeRoute={routeState.route}
            onNavigateRoute={handleNavigate}
            onOpenProduct={handleOpenProduct}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategoryId={selectedCategoryId}
            onSelectCategoryChange={setSelectedCategoryId}
          />
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
