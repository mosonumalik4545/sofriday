// Sofriday StoreContext
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react';

import type { Product } from '../types/store';

interface StoreData {
  products: Product[];
  categories: any[];
  brands: any[];
  countries: any[];
  settings: any;
  ads: any[];
}

interface StoreContextValue {
  store: StoreData;
  isLoading: boolean;
  updateStore: (updates: Partial<StoreData>) => void;
  refreshStore: () => Promise<void>;
}

const STORAGE_KEY = 'sofriday_store_cache_v3';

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
  const [isLoading, setIsLoading] = useState(true);

  const refreshStore = useCallback(async () => {
    setIsLoading(true);

    try {
      const response = await fetch('/store.json', { cache: 'no-store' });

      if (!response.ok) throw new Error('Store data not found');

      const data = await response.json();
      setStore({ ...defaultStore, ...data });

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        // Local storage may be unavailable.
      }
    } catch (error) {
      console.error('Store loading error:', error);

      try {
        const cached = localStorage.getItem(STORAGE_KEY);
        if (cached) {
          setStore({ ...defaultStore, ...JSON.parse(cached) });
        }
      } catch (cacheError) {
        console.error('Store cache error:', cacheError);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStore();
  }, [refreshStore]);

  const updateStore = useCallback((updates: Partial<StoreData>) => {
    setStore((previous) => {
      const updated = { ...previous, ...updates };

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch (error) {
        console.error('Store save error:', error);
      }

      return updated;
    });
  }, []);

  const value = useMemo(
    () => ({ store, isLoading, updateStore, refreshStore }),
    [store, isLoading, updateStore, refreshStore]
  );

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
