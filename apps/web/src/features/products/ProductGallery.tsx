import dynamic from 'next/dynamic';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import type { ProductVariant, StorefrontProduct } from '@furniture/types';
import { LoadingSpinner, ResponsiveImage } from '@furniture/ui';
import {
  resolveImageUrl,
  selectProductImages,
} from '../../lib/assets/assetSelector';
import { assetStorage } from '../../lib/assets/storageAdapter';

const LazyProductViewerSection = dynamic(
  () => import('../viewer/ProductViewerSection').then((module) => module.ProductViewerSection),
  {
    ssr: false,
    loading: () => <LoadingSpinner label="Loading 3D viewer..." />,
  },
);

export type GalleryMediaMode = 'photography' | '3d';

export interface ProductGalleryProps {
  readonly product: StorefrontProduct;
  readonly selectedVariant?: ProductVariant;
  readonly mode?: GalleryMediaMode;
  readonly onModeChange?: (mode: GalleryMediaMode) => void;
  readonly hasModel: boolean;
  readonly prepareAndroid: boolean;
}

export function ProductGallery({
  product,
  selectedVariant,
  mode: controlledMode,
  onModeChange,
  hasModel,
  prepareAndroid,
}: ProductGalleryProps) {
  const images = selectProductImages(product, selectedVariant);
  const [internalMode, setInternalMode] =
    useState<GalleryMediaMode>('photography');
  const mode = hasModel ? controlledMode ?? internalMode : 'photography';
  const setMode = (next: GalleryMediaMode) => {
    if (onModeChange) {
      onModeChange(next);
    } else {
      setInternalMode(next);
    }
  };

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const photoTabRef = useRef<HTMLButtonElement | null>(null);
  const modelTabRef = useRef<HTMLButtonElement | null>(null);
  const baseId = useId();
  const photoTabId = `${baseId}-tab-photo`;
  const modelTabId = `${baseId}-tab-3d`;
  const photoPanelId = `${baseId}-panel-photo`;
  const modelPanelId = `${baseId}-panel-3d`;

  useEffect(() => {
    setActiveImageIndex(0);
  }, [product.id, selectedVariant?.id]);

  const safeIndex =
    activeImageIndex < images.length ? activeImageIndex : 0;
  const activeImage = images[safeIndex] ?? images[0];

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!hasModel) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const nextMode: GalleryMediaMode =
        mode === 'photography' ? '3d' : 'photography';
      setMode(nextMode);
      if (nextMode === '3d') {
        modelTabRef.current?.focus();
      } else {
        photoTabRef.current?.focus();
      }
    } else if (event.key === 'Home') {
      event.preventDefault();
      setMode('photography');
      photoTabRef.current?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      setMode('3d');
      modelTabRef.current?.focus();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
        <div
          className="flex gap-5"
          role="tablist"
          aria-label="Product media views"
        >
          <button
            ref={photoTabRef}
            id={photoTabId}
            type="button"
            role="tab"
            aria-selected={mode === 'photography'}
            aria-controls={photoPanelId}
            tabIndex={mode === 'photography' ? 0 : -1}
            onClick={() => setMode('photography')}
            onKeyDown={handleTabKeyDown}
            className={`border-b-2 pb-1 text-xs font-medium uppercase tracking-[0.14em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900 ${
              mode === 'photography'
                ? 'border-stone-900 text-stone-900'
                : 'border-transparent text-stone-400 hover:text-stone-700'
            }`}
          >
            Photography
          </button>
          {hasModel && <button
            ref={modelTabRef}
            id={modelTabId}
            type="button"
            role="tab"
            aria-selected={mode === '3d'}
            aria-controls={modelPanelId}
            tabIndex={mode === '3d' ? 0 : -1}
            onClick={() => setMode('3d')}
            onKeyDown={handleTabKeyDown}
            className={`border-b-2 pb-1 text-xs font-medium uppercase tracking-[0.14em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900 ${
              mode === '3d'
                ? 'border-stone-900 text-stone-900'
                : 'border-transparent text-stone-400 hover:text-stone-700'
            }`}
          >
            Interactive 3D &amp; AR
          </button>}
        </div>

        <span className="text-xs text-stone-400">
          {mode === '3d'
            ? 'Drag to orbit · Scroll to zoom'
            : `${images.length} ${images.length === 1 ? 'view' : 'views'}`}
        </span>
      </div>

      {mode === '3d' ? (
        <div
          id={modelPanelId}
          role="tabpanel"
          aria-labelledby={modelTabId}
        >
            <LazyProductViewerSection
              product={product}
              selectedVariant={selectedVariant}
              key={selectedVariant?.id ?? product.id}
              prepareAndroid={prepareAndroid}
            />
        </div>
      ) : (
        <div
          id={photoPanelId}
          role="tabpanel"
          aria-labelledby={photoTabId}
          className="space-y-3"
        >
          <div className="border border-stone-200 bg-[#F3F0EB]">
            <ResponsiveImage
              image={activeImage}
              resolvedUrl={
                activeImage
                  ? resolveImageUrl(activeImage, assetStorage, {
                      width: 1200,
                      quality: 85,
                    })
                  : undefined
              }
              sizes="(min-width: 1024px) 58vw, 100vw"
              altFallback={product.name}
              aspectClassName="aspect-[4/3]"
              priority
            />
          </div>

          {selectedVariant && activeImage && !activeImage.variantId && product.variants.filter(variant => variant.imageIds.includes(activeImage.id)).length !== 1 && <p>Shared product photograph</p>}
          {!activeImage && <p>No photograph available for this finish.</p>}
          {images.length > 1 ? (
            <div className="grid grid-cols-4 gap-3">
              {images.map((img, index) => {
                const isSelected = index === safeIndex;
                return (
                  <button
                    key={img.id}
                    type="button"
                    aria-label={`View image ${index + 1}: ${img.alt}`}
                    aria-pressed={isSelected}
                    onClick={() => setActiveImageIndex(index)}
                    className={`border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 ${
                      isSelected
                        ? 'border-stone-900'
                        : 'border-stone-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <ResponsiveImage
                      image={img}
                      resolvedUrl={resolveImageUrl(img, assetStorage, {
                        width: 320,
                        quality: 78,
                      })}
                      sizes="(min-width: 1024px) 14vw, 25vw"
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
