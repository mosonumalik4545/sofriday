import { useState } from 'react';
import { Menu, X, Search, ShoppingBag } from 'lucide-react';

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
  settings: {
    brandName?: string;
    logoUrl?: string;
  };
  activeRoute: AppDiscoveryRoute;
  onNavigate: (route: AppDiscoveryRoute) => void;
}

export function Header({
  settings,
  activeRoute,
  onNavigate,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const brandName = settings?.brandName || 'Sofriday';

  const navItems: { label: string; route: AppDiscoveryRoute }[] = [
    { label: 'Home', route: 'home' },
    { label: 'Viral Products', route: 'viral' },
    { label: 'Latest', route: 'latest' },
    { label: 'Top Products', route: 'top' },
    { label: 'Trending', route: 'trending' },
    { label: 'Categories', route: 'categories' },
  ];

  const navigate = (route: AppDiscoveryRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-2"
        >
          {settings?.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={brandName}
              className="h-10 max-w-36 object-contain"
            />
          ) : (
            <span className="text-2xl font-extrabold tracking-tight text-slate-900">
              {brandName}
              <span className="text-indigo-600">.</span>
            </span>
          )}
        </button>

        <nav className="hidden items-center gap-6 lg:flex">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => navigate(item.route)}
              className={`text-sm font-semibold transition-colors ${
                activeRoute === item.route
                  ? 'text-indigo-600'
                  : 'text-slate-600 hover:text-indigo-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <button
            type="button"
            onClick={() => navigate('search')}
            aria-label="Search products"
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
          >
            <Search size={20} />
          </button>

          <button
            type="button"
            onClick={() => navigate('categories')}
            className="flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600"
          >
            <ShoppingBag size={17} />
            Explore
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle menu"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden"
        >
          {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {mobileMenuOpen && (
        <nav className="border-t border-slate-100 bg-white px-4 py-3 lg:hidden">
          <div className="mx-auto flex max-w-7xl flex-col">
            {navItems.map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className={`rounded-lg px-4 py-3 text-left text-sm font-semibold ${
                  activeRoute === item.route
                    ? 'bg-indigo-50 text-indigo-600'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => navigate('search')}
              className="flex items-center gap-2 rounded-lg px-4 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Search size={18} />
              Search Products
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
