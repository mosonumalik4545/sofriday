
import React, { useMemo, useRef, useState } from 'react';
import type { Product } from '../types/store';
import { useStore } from '../context/StoreContext';
import { HeroBanner } from '../HeroBanner';
import { CategoryPills } from '../CategoryPills';
import { ProductCard } from '../ProductCard';
import type { AppDiscoveryRoute } from './Header';

interface StorefrontViewProps {
  activeRoute: AppDiscoveryRoute;
  onNavigateRoute: (route: AppDiscoveryRoute) => void;
  onOpenProduct: (product: Product) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategoryId: string | null;
  onSelectCategoryChange: (categoryId: string | null) => void;
}

export function StorefrontView({
  activeRoute,
  onNavigateRoute,
  onOpenProduct,
  searchQuery,
  onSearchChange,
  selectedCategoryId,
  onSelectCategoryChange,
}: StorefrontViewProps) {
  const { store, isLoading } = useStore();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [savedProducts, setSavedProducts] = useState<string[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem('sofriday_saved_products_v1') || '[]'
      );
    } catch {
      return [];
    }
  });

  const toggleSave = (productId: string) => {
    setSavedProducts((previous) => {
      const updated = previous.includes(productId)
        ? previous.filter((id) => id !== productId)
        : [...previous, productId];

      try {
        localStorage.setItem(
          'sofriday_saved_products_v1',
          JSON.stringify(updated)
        );
      } catch (error) {
        console.error('Unable to save products:', error);
      }

      return updated;
    });
  };

  const products = useMemo(() => {
    let result = [...(store.products || [])];

    if (selectedCategoryId) {
      result = result.filter(
        (product: any) =>
          product.categoryId === selectedCategoryId ||
          product.category_id === selectedCategoryId
      );
    }

    if (activeRoute === 'viral') {
      result = result.filter(
        (product: any) => product.isViral || product.viral
      );
    } else if (activeRoute === 'latest') {
      result = result.filter(
        (product: any) => product.isLatest || product.latest
      );
    } else if (activeRoute === 'top') {
      result = result.filter(
        (product: any) => product.isTop || product.top
      );
    } else if (activeRoute === 'trending') {
      result = result.filter(
        (product: any) => product.isTrending || product.trending
      );
    } else if (activeRoute === 'search') {
      // Search results are filtered below.
    }

    const query = searchQuery.trim().toLowerCase();

    if (query) {
      result = result.filter((product: any) => {
        const searchableText = [
          product.title,
          product.name,
          product.description,
          product.category,
          product.brand,
        ]
          .map((value) =>
            typeof value === 'string' ? value.toLowerCase() : ''
          )
          .join(' ');

        return searchableText.includes(query);
      });
    }

    return result.filter(
      (product: any) => product.isVisible !== false && !product.archived
    );
  }, [store.products, activeRoute, searchQuery, selectedCategoryId]);

  const categories = store.categories || [];

  const getCategoryName = (product: Product) => {
    const item = product as any;
    const categoryId = item.categoryId || item.category_id;

    const category = categories.find(
      (cat: any) => cat.id === categoryId
    );

    return category?.name || item.category || '';
  };

  const pageTitle: Record<string, string> = {
    home: 'Discover Products',
    viral: 'Viral Products',
    latest: 'Latest Products',
    top: 'Top Products',
    trending: 'Trending Products',
    categories: 'Explore Categories',
    search: 'Search Results',
    deals: 'Best Deals',
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-4 border-gray-200 border-t-black" />
          <p className="text-sm text-gray-500">Loading Sofriday...</p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen">
      {activeRoute === 'home' && (
        <HeroBanner
          settings={store.settings}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          searchInputRef={searchInputRef}
        />
      )}

      <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {categories.length > 0 && (
          <div className="mb-8">
            <CategoryPills
              categories={categories}
              activeCategoryId={selectedCategoryId || ''}
              onSelectCategory={(categoryId: string) => {
                onSelectCategoryChange(categoryId || null);
                onNavigateRoute('categories');
              }}
            />
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {pageTitle[activeRoute] || 'Discover Products'}
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Discover products worth sharing.
            </p>
          </div>

          <span className="text-sm text-gray-500">
            {products.length} products
          </span>
        </div>

        {products.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                categoryName={getCategoryName(product)}
                isSaved={savedProducts.includes(product.id)}
                onToggleSave={() => toggleSave(product.id)}
                onSelect={() => onOpenProduct(product)}
                showCountry
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-300 px-5 py-16 text-center">
            <h2 className="text-lg font-semibold">No products found</h2>
            <p className="mt-2 text-sm text-gray-500">
              Try another search or explore a different category.
            </p>
            <button
              onClick={() => {
                onSearchChange('');
                onSelectCategoryChange(null);
                onNavigateRoute('home');
              }}
              className="mt-5 rounded-lg bg-black px-5 py-2.5 text-sm font-semibold text-white"
            >
              Explore Products
            </button>
          </div>
        )}
      </section>
    </main>
  );
}

