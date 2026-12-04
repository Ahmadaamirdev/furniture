'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Category, StorefrontProduct } from '@furniture/types';
import {
  Badge,
  DimensionSpecList,
  PriceDisplay,
} from '@furniture/ui';
import { buildProductUrl } from '../../lib/routes';
import { buildProductViewerSources } from '../../lib/assets/assetSelector';
import { ArLaunchPanel } from '../ar/ArLaunchPanel';
import { ProductGallery, type GalleryMediaMode } from './ProductGallery';
import { VariantSelector } from './VariantSelector';

export interface ProductDetailViewProps {
  readonly product: StorefrontProduct;
  readonly category: Category | null;
  readonly initialVariantId?: string;
  readonly catalogueUrl: string;
}

function resolveInitialVariantId(
  product: StorefrontProduct,
  requestedVariantId?: string,
): string {
  if (
    requestedVariantId &&
    product.variants.some((v) => v.id === requestedVariantId)
  ) {
    return requestedVariantId;
  }
  const defaultVariant =
    product.variants.find((v) => v.isDefault) ?? product.variants[0];
  return defaultVariant?.id ?? '';
}

export function ProductDetailView({
  product,
  category,
  initialVariantId,
  catalogueUrl,
}: ProductDetailViewProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>(() =>
    resolveInitialVariantId(product, initialVariantId),
  );
  const galleryRef = useRef<HTMLDivElement>(null);
  const [prepareAndroid, setPrepareAndroid] = useState(false);
  const [mediaMode, setMediaMode] = useState<GalleryMediaMode>('photography');
  useEffect(() => {
    setSelectedVariantId(resolveInitialVariantId(product, initialVariantId));
  }, [product, initialVariantId]);

  useEffect(() => {
    setPrepareAndroid(false);
    setMediaMode('photography');
  }, [product.id]);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ??
    product.variants.find((v) => v.isDefault) ??
    product.variants[0];

  const activePriceCents = activeVariant?.priceCents ?? product.priceCents;
  const activeCurrency = activeVariant?.currency ?? product.currency;
  const activeDimensions =
    activeVariant?.dimensionsOverride ?? product.dimensions;
  const activeSku = activeVariant?.sku ?? product.sku;
  const viewerSources = buildProductViewerSources(product, activeVariant);

  const handleSelectVariant = (variantId: string) => {
    setPrepareAndroid(false);
    setMediaMode('photography');
    setSelectedVariantId(variantId);
    window.history.replaceState(null, '', buildProductUrl(product.slug, variantId, catalogueUrl));
  };

  const openViewer = (android: boolean) => {
    setPrepareAndroid(android);
    setMediaMode('3d');
    if (window.matchMedia('(max-width: 1023px)').matches) {
      galleryRef.current?.scrollIntoView({ block: 'start' });
    }
  };

  return (
    <div className="space-y-10">
      <div>
        <Link href={catalogueUrl} className="inline-flex px-3 py-2 text-sm hover:underline">
          ← Back to Catalogue
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div ref={galleryRef} className="scroll-mt-4 lg:col-span-7">
          <ProductGallery
            product={product}
            selectedVariant={activeVariant}
            mode={mediaMode}
            onModeChange={(mode) => {
              setPrepareAndroid(false);
              setMediaMode(mode);
            }}
            prepareAndroid={prepareAndroid}
            hasModel={Boolean(viewerSources.glbUrl)}
          />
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
            selectedVariantId={activeVariant?.id ?? ''}
            onSelectVariant={(variant) => handleSelectVariant(variant.id)}
          />

          <div className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-[0.16em] text-stone-500">
              Dimensions &amp; Specifications
            </h2>
            <DimensionSpecList dimensions={activeDimensions} />
          </div>

          <ArLaunchPanel
            sources={viewerSources}
            onOpenPreview={() => openViewer(false)}
            onPrepareAndroid={() => openViewer(true)}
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
            {product.metadata.careInstructions ? (
              <div className="col-span-2">
                <dt className="uppercase tracking-[0.12em] text-stone-400">
                  Care &amp; Maintenance
                </dt>
                <dd className="mt-1 text-stone-800">
                  {product.metadata.careInstructions}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>
    </div>
  );
}
