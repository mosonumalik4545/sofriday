
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react';

import type {
  Product,
  PublicStoreData,
  AdItem,
  Category,
  BrandItem,
  CountryItem,
  SiteSettings,
} from '../types/store';

export type ProductInput = Partial<Product> & Pick<Product, 'title'>;
export type AdInput = Partial<AdItem> & Pick<AdItem, 'title' | 'mediaUrl'>;

export interface AdminAnalyticsSummaryData {
  [key: string]: any;
}

interface AuthStatus {
  configured: boolean;
  envOverride: boolean;
  authenticated: boolean;
}

interface StoreData extends PublicStoreData {}

interface StoreContextValue {
  store: StoreData;
  archivedProducts: Product[];
  isLoading: boolean;
  authStatus: AuthStatus;
  authStatusLoading: boolean;
  updateStore: (updates: Partial<StoreData>) => void;
  refreshStore: () => Promise<void>;
  fetchAuthStatus: () => Promise<void>;
  claimAdminPassword: (password: string) => Promise<void>;
  loginAdmin: (password: string) => Promise<void>;
  logoutAdmin: () => void;
  createProduct: (payload: ProductInput) => Promise<void>;
  updateProduct: (id: string, payload: Partial<ProductInput>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  bulkProductAction: (ids: string[], action: string, categoryId?: string) => Promise<void>;
  catalogAction: (action: 'clearProducts' | 'restoreDefaults') => Promise<void>;
  restoreArchivedProduct: (id: string) => Promise<void>;
  permanentlyDeleteArchivedProduct: (id: string) => Promise<void>;
  deleteAllArchivedProducts: () => Promise<void>;
  runArchiveSweepNow: () => Promise<void>;
  createAd: (payload: AdInput) => Promise<void>;
  updateAd: (id: string, payload: Partial<AdInput>) => Promise<void>;
  deleteAd: (id: string) => Promise<void>;
  saveCategories: (items: Category[]) => Promise<void>;
  saveBrands: (items: BrandItem[]) => Promise<void>;
  saveCountries: (items: CountryItem[]) => Promise<void>;
  saveSettings: (settings: SiteSettings) => Promise<void>;
  fetchAnalyticsSummary: () => Promise<AdminAnalyticsSummaryData>;
  uploadImageFile: (file: File) => Promise<string>;
  uploadMediaFile: (file: File) => Promise<{ url: string; kind: 'image' | 'video' }>;
  changeAdminPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  resetAnalytics: (productId?: string) => Promise<void>;
  restoreBackup: (backup: PublicStoreData) => Promise<void>;
}

const TOKEN_KEY = 'sofriday_admin_token_v1';

const defaultStore: StoreData = {
  products: [],
  categories: [],
  brands: [],
  countries: [],
  settings: {},
  ads: [],
};

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<StoreData>(defaultStore);
  const [archivedProducts, setArchivedProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    configured: false,
    envOverride: false,
    authenticated: false,
  });

  const getToken = () => {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  };

  const saveToken = (token: string) => {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Storage may be unavailable.
    }
  };

  const api = useCallback(async <T = any,>(
    path: string,
    options: RequestInit = {},
    protectedRequest = false
  ): Promise<T> => {
    const headers = new Headers(options.headers || {});
    if (options.body && !(options.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }

    if (protectedRequest) {
      const token = getToken();
      if (!token) throw new Error('Please sign in to the Admin Dashboard.');
      headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(path, {
      ...options,
      headers,
      cache: 'no-store',
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 401 && protectedRequest) {
        saveToken('');
        setAuthStatus((previous) => ({
          ...previous,
          authenticated: false,
        }));
      }
      throw new Error(data?.error || `Request failed (${response.status}).`);
    }

    return data as T;
  }, []);

  const applyResponse = useCallback((data: any) => {
    if (data?.store) {
      setStore({ ...defaultStore, ...data.store });
    } else if (data && Array.isArray(data.products)) {
      setStore({ ...defaultStore, ...data });
    }

    if (Array.isArray(data?.archivedProducts)) {
      setArchivedProducts(data.archivedProducts);
    }
  }, []);

  const refreshStore = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await api<PublicStoreData>('/api/store');
      setStore({ ...defaultStore, ...data });
    } catch (error) {
      console.error('Store loading error:', error);
    } finally {
      setIsLoading(false);
    }
  }, [api]);

  const fetchAuthStatus = useCallback(async () => {
    setAuthStatusLoading(true);
    try {
      const data = await api<AuthStatus>(
        '/api/admin/auth-status',
        {},
        false
      );
      setAuthStatus(data);

      if (data.authenticated) {
        try {
          const archive = await api<{ archivedProducts: Product[] }>(
            '/api/admin/archive',
            {},
            true
          );
          setArchivedProducts(archive.archivedProducts || []);
        } catch {
          setArchivedProducts([]);
        }
      } else {
        setArchivedProducts([]);
      }
    } catch (error) {
      console.error('Admin status error:', error);
    } finally {
      setAuthStatusLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void refreshStore();
    void fetchAuthStatus();
  }, [refreshStore, fetchAuthStatus]);

  const authRequest = useCallback(async (
    path: string,
    password: string
  ) => {
    const data = await api<{ token: string }>(path, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });

    if (!data.token) throw new Error('Server did not return a login token.');

    saveToken(data.token);
    await fetchAuthStatus();
  }, [api, fetchAuthStatus]);

  const claimAdminPassword = useCallback(
    (password: string) => authRequest('/api/admin/claim', password),
    [authRequest]
  );

  const loginAdmin = useCallback(
    (password: string) => authRequest('/api/admin/login', password),
    [authRequest]
  );

  const logoutAdmin = useCallback(() => {
    saveToken('');
    setAuthStatus((previous) => ({
      ...previous,
      authenticated: false,
    }));
    setArchivedProducts([]);
  }, []);

  const refreshAdminData = useCallback(async () => {
    const [publicData, archiveData] = await Promise.all([
      api<PublicStoreData>('/api/store'),
      api<{ archivedProducts: Product[] }>('/api/admin/archive', {}, true),
    ]);
    setStore({ ...defaultStore, ...publicData });
    setArchivedProducts(archiveData.archivedProducts || []);
  }, [api]);

  const adminMutation = useCallback(async (
    path: string,
    method: string,
    body?: any
  ) => {
    const data = await api<any>(
      path,
      {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      true
    );
    applyResponse(data);
    if (!data?.store) await refreshAdminData();
    return data;
  }, [api, applyResponse, refreshAdminData]);

  const createProduct = useCallback(async (payload: ProductInput) => {
    await adminMutation('/api/admin/products', 'POST', payload);
  }, [adminMutation]);

  const updateProduct = useCallback(async (
    id: string,
    payload: Partial<ProductInput>
  ) => {
    await adminMutation(`/api/admin/products/${encodeURIComponent(id)}`, 'PUT', payload);
  }, [adminMutation]);

  const deleteProduct = useCallback(async (id: string) => {
    await adminMutation(`/api/admin/products/${encodeURIComponent(id)}`, 'DELETE');
  }, [adminMutation]);

  const bulkProductAction = useCallback(async (
    ids: string[],
    action: string,
    categoryId?: string
  ) => {
    await adminMutation('/api/admin/products/bulk', 'POST', {
      ids,
      action,
      categoryId,
    });
  }, [adminMutation]);

  const catalogAction = useCallback(async (
    action: 'clearProducts' | 'restoreDefaults'
  ) => {
    await adminMutation('/api/admin/catalog/action', 'POST', { action });
  }, [adminMutation]);

  const restoreArchivedProduct = useCallback(async (id: string) => {
    await adminMutation(
      `/api/admin/archive/${encodeURIComponent(id)}/restore`,
      'POST',
      {}
    );
  }, [adminMutation]);

  const permanentlyDeleteArchivedProduct = useCallback(async (id: string) => {
    await adminMutation(
      `/api/admin/archive/${encodeURIComponent(id)}`,
      'DELETE'
    );
  }, [adminMutation]);

  const deleteAllArchivedProducts = useCallback(async () => {
    await adminMutation('/api/admin/archive', 'DELETE', { confirm: true });
  }, [adminMutation]);

  const runArchiveSweepNow = useCallback(async () => {
    await adminMutation('/api/admin/archive/run', 'POST', {});
  }, [adminMutation]);

  const createAd = useCallback(async (payload: AdInput) => {
    await adminMutation('/api/admin/ads', 'POST', payload);
  }, [adminMutation]);

  const updateAd = useCallback(async (id: string, payload: Partial<AdInput>) => {
    await adminMutation(`/api/admin/ads/${encodeURIComponent(id)}`, 'PUT', payload);
  }, [adminMutation]);

  const deleteAd = useCallback(async (id: string) => {
    await adminMutation(`/api/admin/ads/${encodeURIComponent(id)}`, 'DELETE');
  }, [adminMutation]);

  const saveCategories = useCallback(async (categories: Category[]) => {
    await adminMutation('/api/admin/categories', 'PUT', { categories });
  }, [adminMutation]);

  const saveBrands = useCallback(async (brands: BrandItem[]) => {
    await adminMutation('/api/admin/brands', 'PUT', { brands });
  }, [adminMutation]);

  const saveCountries = useCallback(async (countries: CountryItem[]) => {
    await adminMutation('/api/admin/countries', 'PUT', { countries });
  }, [adminMutation]);

  const saveSettings = useCallback(async (settings: SiteSettings) => {
    await adminMutation('/api/admin/settings', 'PUT', settings);
  }, [adminMutation]);

  const fetchAnalyticsSummary = useCallback(async () => {
    return api<AdminAnalyticsSummaryData>(
      '/api/admin/analytics/summary',
      {},
      true
    );
  }, [api]);

  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read selected file.'));
      reader.readAsDataURL(file);
    });

  const uploadImageFile = useCallback(async (file: File) => {
    const dataUrl = await fileToDataUrl(file);
    const result = await api<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }, true);
    return result.url;
  }, [api]);

  const uploadMediaFile = useCallback(async (file: File) => {
    const dataUrl = await fileToDataUrl(file);
    return api<{ url: string; kind: 'image' | 'video' }>(
      '/api/admin/upload-media',
      {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      },
      true
    );
  }, [api]);

  const changeAdminPassword = useCallback(async (
    currentPassword: string,
    newPassword: string
  ) => {
    const data = await api<{ token: string }>('/api/admin/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    }, true);

    if (data.token) saveToken(data.token);
    await fetchAuthStatus();
  }, [api, fetchAuthStatus]);

  const resetAnalytics = useCallback(async (productId?: string) => {
    await adminMutation('/api/admin/analytics/reset', 'POST', { productId });
  }, [adminMutation]);

  const restoreBackup = useCallback(async (backup: PublicStoreData) => {
    await adminMutation('/api/admin/restore', 'POST', backup);
  }, [adminMutation]);

  const updateStore = useCallback((updates: Partial<StoreData>) => {
    setStore((previous) => ({ ...previous, ...updates }));
  }, []);

  const value = useMemo<StoreContextValue>(() => ({
    store,
    archivedProducts,
    isLoading,
    authStatus,
    authStatusLoading,
    updateStore,
    refreshStore,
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
  }), [
    store,
    archivedProducts,
    isLoading,
    authStatus,
    authStatusLoading,
    updateStore,
    refreshStore,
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
  ]);

  return (
    <StoreContext.Provider value={value}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return context;
}
