import type { Category, ProductQueryFilter } from '@furniture/types';

export interface CategoryFilterBarProps {
  readonly categories: readonly Category[];
  readonly filter: ProductQueryFilter;
  readonly onFilterChange: (next: ProductQueryFilter) => void;
  readonly totalCount: number;
}

export function CategoryFilterBar({
  categories,
  filter,
  onFilterChange,
  totalCount,
}: CategoryFilterBarProps) {
  const activeSlug = filter.categorySlug ?? 'all';

  return (
    <div className="space-y-4 border-b border-stone-200 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <nav
          aria-label="Furniture categories"
          className="flex flex-wrap items-center gap-x-6 gap-y-2"
        >
          <button
            type="button"
            onClick={() =>
              onFilterChange({ ...filter, categorySlug: undefined })
            }
            className={`border-b-2 pb-1 text-sm transition-colors cursor-pointer ${
              activeSlug === 'all'
                ? 'border-stone-900 font-medium text-stone-900'
                : 'border-transparent text-stone-500 hover:text-stone-900'
            }`}
          >
            All Pieces
          </button>
          {categories.map((category) => {
            const isSelected = activeSlug === category.slug;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() =>
                  onFilterChange({ ...filter, categorySlug: category.slug })
                }
                className={`border-b-2 pb-1 text-sm transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-stone-900 font-medium text-stone-900'
                    : 'border-transparent text-stone-500 hover:text-stone-900'
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(filter.arOnly)}
              onChange={(e) =>
                onFilterChange({
                  ...filter,
                  arOnly: e.target.checked || undefined,
                })
              }
              className="h-3.5 w-3.5 accent-stone-900"
            />
            AR Ready Only
          </label>

          <select
            aria-label="Sort furniture pieces"
            value={filter.sortBy ?? 'featured'}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                sortBy: e.target.value as ProductQueryFilter['sortBy'],
              })
            }
            className="h-9 border border-stone-300 bg-white px-3 text-xs text-stone-800 focus:border-stone-900 focus:outline-none"
          >
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="name_asc">Alphabetical</option>
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-xs flex-1">
          <input
            type="search"
            value={filter.search ?? ''}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                search: e.target.value || undefined,
              })
            }
            placeholder="Search by piece, SKU, or material..."
            aria-label="Search furniture catalogue"
            className="h-9 w-full border border-stone-300 bg-white px-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none"
          />
        </div>
        <p className="text-xs tracking-wide text-stone-500">
          {totalCount} {totalCount === 1 ? 'piece' : 'pieces'}
        </p>
      </div>
    </div>
  );
}
