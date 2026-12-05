import { redirect } from 'next/navigation';
import { CATALOGUE_DEFAULTS } from '@furniture/config';
import { SectionHeader } from '@furniture/ui';
import { CatalogueControls } from '../src/features/products/CatalogueControls';
import { getStorefrontRepositories } from '../src/lib/repositories';
import { buildProductUrl, parseRouteFromLocation, toSearchParams, type RouteSearchParams } from '../src/lib/routes';

export default async function CataloguePage({ searchParams }: {
  readonly searchParams: Promise<RouteSearchParams>;
}) {
  const route = parseRouteFromLocation('/', toSearchParams(await searchParams).toString());
  if (route.kind === 'product') {
    redirect(buildProductUrl(route.slug, route.variantId));
  }

  const { categoryRepository, productRepository } = getStorefrontRepositories();
  let result;
  let categories;
  try {
    [result, categories] = await Promise.all([
      productRepository.findMany(route.filter, {
        page: route.page,
        pageSize: CATALOGUE_DEFAULTS.defaultPageSize,
      }),
      categoryRepository.findAll().catch(() => []),
    ]);
  } catch (error) {
    console.error(
      '[storefront] CataloguePage load failed:',
      error instanceof Error ? error.message : String(error),
    );
    throw error;
  }

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Architectural Collection"
        title="Furniture Calibrated for Real Spaces"
        description="Explore solid timber and natural stone pieces photographed in studio light and prepared at true 1:1 scale for interactive 3D inspection and mobile AR placement."
      />
      <CatalogueControls categories={categories} result={result} filter={route.filter} />
    </div>
  );
}
