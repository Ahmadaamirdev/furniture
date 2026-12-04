import type { ProductVariant, StorefrontProduct } from '@furniture/types';
import { ProductViewer } from '../../components/viewer/ProductViewer';
import { buildProductViewerSources } from '../../lib/assets/assetSelector';
import { publicConfig } from '../../lib/config';

export interface ProductViewerSectionProps {
  readonly product: StorefrontProduct;
  readonly selectedVariant?: ProductVariant;
  readonly className?: string;
  readonly prepareAndroid: boolean;
}

export function ProductViewerSection({
  product,
  selectedVariant,
  prepareAndroid,
  className = '',
}: ProductViewerSectionProps) {
  const sources = buildProductViewerSources(product, selectedVariant);
  const dimensions = selectedVariant?.dimensionsOverride ?? product.dimensions;

  return (
    <div className={`aspect-[4/3] w-full ${className}`.trim()}>
      <ProductViewer
        sources={sources}
        dimensions={dimensions}
        enableAr={publicConfig.enableAr && prepareAndroid && sources.androidArEligible}
      />
    </div>
  );
}
