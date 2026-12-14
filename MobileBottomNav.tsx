import { Compass, Flame, Home, LayoutGrid, Search, Tag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Category } from '../types/store';

export type MobileTab = 'home' | 'search' | 'explore' | 'categories' | 'deals';

interface MobileBottomNavProps {
  activeTab: MobileTab;
  onSelectTab: (tab: MobileTab) => void;
  showCategorySheet: boolean;
  onCloseCategorySheet: () => void;
  categories: Category[];
  activeCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
}

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  showCategorySheet,
  onCloseCategorySheet,
  categories,
  activeCategoryId,
  onSelectCategory,
}: MobileBottomNavProps) {
  const { t } = useStore();
  const visibleCategories = [...categories]
    .filter((c) => c.visible)
    .sort((a, b) => a.order - b.order);

  const tabs: { id: MobileTab; label: string; Icon: typeof Home }[] = [
    { id: 'home', label: t.navHome, Icon: Home },
    { id: 'search', label: t.navSearch, Icon: Search },
    { id: 'explore', label: t.navViral, Icon: Compass },
    { id: 'categories', label: t.navCategories, Icon: LayoutGrid },
    { id: 'deals', label: 'Top', Icon: Tag },
  ];

  return (
    <>
      {showCategorySheet && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end"
          onClick={onCloseCategorySheet}
        >
          <div
            className="w-full bg-white rounded-t-3xl p-5 pb-8 max-h-[75vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4" aria-hidden="true" />
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-base text-slate-900">
                {t.sectionExploreCategories}
              </h2>
              <button
                type="button"
                onClick={onCloseCategorySheet}
                aria-label="Close categories"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {visibleCategories.map((cat) => {
                const isActive = cat.id === activeCategoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      onSelectCategory(cat.id);
                      onCloseCategorySheet();
                    }}
                    className={`w-full min-h-[46px] px-4 rounded-xl text-left text-sm font-semibold flex items-center justify-between transition-colors ${
                      isActive
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{cat.name}</span>
                    {cat.isAllCategory && <Flame className="w-4 h-4 opacity-70" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 px-1"
      >
        <div className="grid grid-cols-5 h-full items-center">
          {tabs.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-1 transition-colors ${
                  isActive ? 'text-[#0F172A]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
                <span
                  className={`text-[10px] leading-none whitespace-nowrap ${
                    isActive ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
