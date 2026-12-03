import { useState } from 'react';
import type { ProductVariant, StorefrontProduct } from '@furniture/types';
import { ResponsiveImage } from '@furniture/ui';
import {
  resolveImageUrl,
  selectProductImages,
} from '../../lib/assets/assetSelector';
import { ProductViewerSection } from '../viewer/ProductViewerSection';

export interface ProductGalleryProps {
  readonly product: StorefrontProduct;
  readonly selectedVariant?: ProductVariant;
}

type MediaMode = 'photography' | '3d';

export function ProductGallery({
  product,
  selectedVariant,
}: ProductGalleryProps) {
  const images = selectProductImages(product, selectedVariant);
  const [mode, setMode] = useState<MediaMode>('photography');
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const activeImage = images[activeImageIndex] ?? images[0];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-stone-200 pb-3">
        <div className="flex gap-5" role="tablist" aria-label="Product media">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'photography'}
            onClick={() => setMode('photography')}
            className={`border-b-2 pb-1 text-xs font-medium uppercase tracking-[0.14em] transition-colors cursor-pointer ${
              mode === 'photography'
                ? 'border-stone-900 text-stone-900'
                : 'border-transparent text-stone-400 hover:text-stone-700'
            }`}
          >
            Photography
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === '3d'}
            onClick={() => setMode('3d')}
            className={`border-b-2 pb-1 text-xs font-medium uppercase tracking-[0.14em] transition-colors cursor-pointer ${
              mode === '3d'
                ? 'border-stone-900 text-stone-900'
                : 'border-transparent text-stone-400 hover:text-stone-700'
            }`}
          >
            Interactive 3D &amp; AR
          </button>
        </div>

        <span className="text-xs text-stone-400">
          {mode === '3d' ? 'Drag to orbit · Scroll to zoom' : `${images.length} views`}
        </span>
      </div>

      {mode === '3d' ? (
        <ProductViewerSection
          product={product}
          selectedVariant={selectedVariant}
        />
      ) : (
        <div className="space-y-3">
          <div className="border border-stone-200 bg-[#F3F0EB]">
            <ResponsiveImage
              image={activeImage}
              resolvedUrl={
                activeImage ? resolveImageUrl(activeImage) : undefined
              }
              altFallback={product.name}
              aspectClassName="aspect-[4/3]"
              priority
            />
          </div>

          {images.length > 1 ? (
            <div className="grid grid-cols-4 gap-3">
              {images.map((img, index) => {
                const isSelected = index === activeImageIndex;
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageIndex(index)}
                    className={`border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-stone-900'
                        : 'border-stone-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <ResponsiveImage
                      image={img}
                      resolvedUrl={resolveImageUrl(img)}
                      altFallback={img.alt}
                      aspectClassName="aspect-[4/3]"
                    />
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
