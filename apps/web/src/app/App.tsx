import { Button, ErrorState, LoadingSpinner, SectionHeader } from '@furniture/ui';
import { CategoryFilterBar } from '../features/categories/CategoryFilterBar';
import { ProductDetailView } from '../features/products/ProductDetailView';
import { ProductGrid } from '../features/products/ProductGrid';
import { useCatalogue } from '../hooks/useCatalogue';
import { useProductDetail } from '../hooks/useProductDetail';
import { useRoute } from '../hooks/useRoute';
import { Layout } from './Layout';

function CataloguePage({
  onSelectProduct,
}: {
  readonly onSelectProduct: (slug: string) => void;
}) {
  const {
    products,
    categories,
    total,
    isLoading,
    error,
    filter,
    setFilter,
    reload,
  } = useCatalogue();

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Architectural Collection"
        title="Furniture Calibrated for Real Spaces"
        description="Explore solid timber and natural stone pieces photographed in studio light and prepared at true 1:1 scale for interactive 3D inspection and mobile AR placement."
      />

      <CategoryFilterBar
        categories={categories}
        filter={filter}
        onFilterChange={setFilter}
        totalCount={total}
      />

      <ProductGrid
        products={products}
        categories={categories}
        isLoading={isLoading}
        error={error}
        onSelectProduct={onSelectProduct}
        onResetFilters={() => setFilter({})}
        onRetry={reload}
      />
    </div>
  );
}

function ProductDetailPage({
  slug,
  onBackToCatalogue,
}: {
  readonly slug: string;
  readonly onBackToCatalogue: () => void;
}) {
  const { product, category, isLoading, error, reload } =
    useProductDetail(slug);

  if (isLoading) {
    return (
      <div className="py-24">
        <LoadingSpinner label="Loading piece specifications..." />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" size="sm" onClick={onBackToCatalogue}>
          ← Back to Catalogue
        </Button>
        <ErrorState
          title="Piece Unavailable"
          message={error ?? 'This furniture piece could not be loaded.'}
          action={
            <Button variant="outline" size="sm" onClick={reload}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <ProductDetailView
      product={product}
      category={category}
      onBackToCatalogue={onBackToCatalogue}
    />
  );
}

export function App() {
  const { route, navigateToCatalogue, navigateToProduct } = useRoute();

  return (
    <Layout onNavigateHome={navigateToCatalogue}>
      {route.kind === 'catalogue' ? (
        <CataloguePage onSelectProduct={navigateToProduct} />
      ) : (
        <ProductDetailPage
          slug={route.slug}
          onBackToCatalogue={navigateToCatalogue}
        />
      )}
    </Layout>
  );
}
