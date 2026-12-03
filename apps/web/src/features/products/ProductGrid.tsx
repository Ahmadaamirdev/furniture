import type { Category, StorefrontProduct } from '@furniture/types';
import { Button, EmptyState, ErrorState, LoadingSpinner } from '@furniture/ui';
import { ProductCard } from './ProductCard';

export interface ProductGridProps {
  readonly products: readonly StorefrontProduct[];
  readonly categories: readonly Category[];
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly onSelectProduct: (slug: string) => void;
  readonly onResetFilters: () => void;
  readonly onRetry: () => void;
}

export function ProductGrid({
  products,
  categories,
  isLoading,
  error,
  onSelectProduct,
  onResetFilters,
  onRetry,
}: ProductGridProps) {
  if (isLoading) {
    return (
      <div className="py-24">
        <LoadingSpinner label="Loading furniture collection..." />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        message={error}
        action={
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try Again
          </Button>
        }
      />
    );
  }

  if (products.length === 0) {
    return (
      <EmptyState
        title="No matching pieces found"
        message="Try clearing your search or category filter to explore the full collection."
        action={
          <Button variant="outline" size="sm" onClick={onResetFilters}>
            Reset Filters
          </Button>
        }
      />
    );
  }

  const categoryNames = new Map(categories.map((cat) => [cat.id, cat.name]));

  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          categoryName={categoryNames.get(product.categoryId)}
          onSelect={onSelectProduct}
        />
      ))}
    </div>
  );
}
