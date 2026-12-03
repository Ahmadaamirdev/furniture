import { useEffect, useState } from 'react';
import type { Category, StorefrontProduct } from '@furniture/types';
import {
  Badge,
  Button,
  DimensionSpecList,
  PriceDisplay,
} from '@furniture/ui';
import { buildProductViewerSources } from '../../lib/assets/assetSelector';
import { ArLaunchPanel } from '../ar/ArLaunchPanel';
import { ProductGallery } from './ProductGallery';
import { VariantSelector } from './VariantSelector';

export interface ProductDetailViewProps {
  readonly product: StorefrontProduct;
  readonly category: Category | null;
  readonly onBackToCatalogue: () => void;
}

export function ProductDetailView({
  product,
  category,
  onBackToCatalogue,
}: ProductDetailViewProps) {
  const defaultVariant =
    product.variants.find((v) => v.isDefault) ?? product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    defaultVariant?.id ?? '',
  );

  useEffect(() => {
    const nextDefault =
      product.variants.find((v) => v.isDefault) ?? product.variants[0];
    setSelectedVariantId(nextDefault?.id ?? '');
  }, [product]);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? defaultVariant;

  const activePriceCents = activeVariant?.priceCents ?? product.priceCents;
  const activeCurrency = activeVariant?.currency ?? product.currency;
  const activeDimensions =
    activeVariant?.dimensionsOverride ?? product.dimensions;
  const activeSku = activeVariant?.sku ?? product.sku;
  const viewerSources = buildProductViewerSources(product, activeVariant);

  return (
    <div className="space-y-10">
      <div>
        <Button variant="ghost" size="sm" onClick={onBackToCatalogue}>
          ← Back to Catalogue
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ProductGallery product={product} selectedVariant={activeVariant} />
        </div>

        <div className="space-y-8 lg:col-span-5">
          <div className="space-y-3 border-b border-stone-200 pb-6">
            <div className="flex flex-wrap items-center gap-2">
              {category ? <Badge tone="subtle">{category.name}</Badge> : null}
              <span className="text-xs tracking-wide text-stone-400">
                SKU {activeSku}
              </span>
            </div>

            <h1 className="font-serif text-3xl font-normal tracking-tight text-stone-900 sm:text-4xl">
              {product.name}
            </h1>
            <p className="text-base text-stone-600">{product.subtitle}</p>

            <div className="pt-2">
              <PriceDisplay
                priceCents={activePriceCents}
                currency={activeCurrency}
                className="text-2xl font-normal"
              />
            </div>
          </div>

          <p className="text-sm leading-relaxed text-stone-700">
            {product.description}
          </p>

          <VariantSelector
            variants={product.variants}
            selectedVariantId={selectedVariantId}
            onSelectVariant={(variant) => setSelectedVariantId(variant.id)}
          />

          <div className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-[0.16em] text-stone-500">
              Dimensions &amp; Specifications
            </h2>
            <DimensionSpecList dimensions={activeDimensions} />
          </div>

          <ArLaunchPanel
            productName={product.name}
            productSlug={product.slug}
            sources={viewerSources}
            arScaleLocked={product.metadata.arScaleLocked}
          />

          <dl className="grid grid-cols-2 gap-4 border-t border-stone-200 pt-6 text-xs">
            {product.metadata.designer ? (
              <div>
                <dt className="uppercase tracking-[0.12em] text-stone-400">
                  Designer
                </dt>
                <dd className="mt-1 text-stone-800">
                  {product.metadata.designer}
                </dd>
              </div>
            ) : null}
            {product.metadata.originCountry ? (
              <div>
                <dt className="uppercase tracking-[0.12em] text-stone-400">
                  Origin
                </dt>
                <dd className="mt-1 text-stone-800">
                  {product.metadata.originCountry}
                </dd>
              </div>
            ) : null}
            {product.metadata.leadTimeWeeks ? (
              <div>
                <dt className="uppercase tracking-[0.12em] text-stone-400">
                  Lead Time
                </dt>
                <dd className="mt-1 text-stone-800">
                  {product.metadata.leadTimeWeeks} weeks
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="uppercase tracking-[0.12em] text-stone-400">
                Materials
              </dt>
              <dd className="mt-1 text-stone-800">
                {product.metadata.materials.join(', ')}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
