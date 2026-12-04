import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ProductDetailView } from '../../../src/features/products/ProductDetailView';
import { getStorefrontRepositories } from '../../../src/lib/repositories';
import { buildProductUrl, catalogueReturnUrl, toSearchParams, type RouteSearchParams } from '../../../src/lib/routes';

interface ProductPageProps {
  readonly params: Promise<{ slug: string }>;
  readonly searchParams: Promise<RouteSearchParams>;
}

const getProduct = cache((slug: string) => getStorefrontRepositories().productRepository.findBySlug(slug));

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: 'Piece unavailable' };

  return {
    title: product.name,
    description: product.subtitle,
    alternates: { canonical: buildProductUrl(product.slug) },
  };
}

export default async function ProductPage({ params, searchParams }: ProductPageProps) {
  const [{ slug }, rawSearch] = await Promise.all([params, searchParams]);
  const query = toSearchParams(rawSearch);
  const [product, categories] = await Promise.all([
    getProduct(slug),
    getStorefrontRepositories().categoryRepository.findAll().catch(() => []),
  ]);
  if (!product) notFound();

  const category = categories.find(item => item.id === product.categoryId) ?? null;
  return (
    <ProductDetailView
      key={product.id}
      product={product}
      category={category}
      initialVariantId={query.get('variant')?.trim() || undefined}
      catalogueUrl={catalogueReturnUrl(query.get('from'))}
    />
  );
}
