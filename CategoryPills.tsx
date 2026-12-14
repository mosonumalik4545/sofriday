import type { Category } from '../types/store';

interface CategoryPillsProps {
  categories: Category[];
  activeCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
}

export function CategoryPills({
  categories,
  activeCategoryId,
  onSelectCategory,
}: CategoryPillsProps) {
  const visibleCategories = [...categories]
    .filter((c) => c.visible)
    .sort((a, b) => a.order - b.order);

  return (
    <nav aria-label="Product categories" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-2">
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
        {visibleCategories.map((cat) => {
          const isActive = cat.id === activeCategoryId;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              aria-pressed={isActive}
              className={`min-h-[42px] px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isActive
                  ? 'bg-[#0F172A] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:border-indigo-300 hover:text-slate-900'
              }`}
            >
              {cat.name}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
