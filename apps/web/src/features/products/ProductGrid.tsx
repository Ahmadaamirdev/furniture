import type { Category, CatalogueCard } from '@furniture/types';
import { Button, EmptyState } from '@furniture/ui';
import { ProductCard } from './ProductCard';

export interface ProductGridProps {
  readonly products: readonly CatalogueCard[];
  readonly categories: readonly Category[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly catalogueUrl: string;
  readonly onPageChange: (page: number) => void;
  readonly onResetFilters: () => void;
}

export function ProductGrid({
  products,
  categories,
  total,
  page,
  pageSize,
  totalPages,
  catalogueUrl,
  onPageChange,
  onResetFilters,
}: ProductGridProps) {
  if (products.length === 0) {
    return (
      <EmptyState
        title="No matching pieces found"
        message={
          page > 1
            ? 'This page has no results. Return to page 1 or clear your filters.'
            : 'Try clearing your search or category filter to explore the full collection.'
        }
        action={
          <div className="flex flex-wrap justify-center gap-3">
            {page > 1 ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onPageChange(1)}
              >
                Go to Page 1
              </Button>
            ) : null}
            <Button variant="outline" size="sm" onClick={onResetFilters}>
              Reset Filters
            </Button>
          </div>
        }
      />
    );
  }

  const categoryNames = new Map(categories.map((cat) => [cat.id, cat.name]));
  const rangeStart = (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(total, rangeStart + products.length - 1);

  return (
    <div className="space-y-12">
      <div className="grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            categoryName={categoryNames.get(product.categoryId)}
            catalogueUrl={catalogueUrl}
          />
        ))}
      </div>

      {totalPages > 1 ? (
        <nav
          aria-label="Catalogue pagination"
          className="flex flex-col items-center justify-between gap-4 border-t border-stone-200 pt-8 sm:flex-row"
        >
          <p className="text-xs tracking-wide text-stone-500">
            Showing {rangeStart}–{rangeEnd} of {total} pieces (Page {page} of{' '}
            {totalPages})
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              Previous
            </Button>

            {Array.from({ length: totalPages }, (_, idx) => idx + 1)
              .filter(
                (p) =>
                  p === 1 ||
                  p === totalPages ||
                  Math.abs(p - page) <= 1,
              )
              .map((pageNum, idx, list) => {
                const prev = list[idx - 1];
                const needsEllipsis = prev !== undefined && pageNum - prev > 1;
                return (
                  <span key={pageNum} className="inline-flex items-center gap-2">
                    {needsEllipsis ? (
                      <span className="px-1 text-xs text-stone-400">…</span>
                    ) : null}
                    <button
                      type="button"
                      aria-current={pageNum === page ? 'page' : undefined}
                      onClick={() => onPageChange(pageNum)}
                      className={`h-9 min-w-9 border px-3 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 ${
                        pageNum === page
                          ? 'border-stone-900 bg-stone-900 text-stone-50'
                          : 'border-stone-300 bg-white text-stone-700 hover:border-stone-900'
                      }`}
                    >
                      {pageNum}
                    </button>
                  </span>
                );
              })}

            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Next
            </Button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
