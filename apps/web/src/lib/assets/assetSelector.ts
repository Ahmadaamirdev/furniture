import type {
  AssetStorageAdapter,
  ProductImage,
  ProductVariant,
  ProductViewerSources,
  PublicAssetFormat,
  PublicProductAsset,
  StorefrontProduct,
} from '@furniture/types';
import { assetStorage } from './storageAdapter';

function selectBestPublicAsset(
  assets: readonly PublicProductAsset[],
  format: PublicAssetFormat,
  variantId?: string,
): PublicProductAsset | undefined {
  const ready = assets.filter(
    (asset) => asset.format === format && asset.status === 'ready',
  );

  if (variantId) {
    const variantSpecific = ready.find((asset) => asset.variantId === variantId);
    if (variantSpecific) {
      return variantSpecific;
    }
  }

  const baseAsset = ready.find((asset) => asset.variantId === undefined);
  return baseAsset ?? ready[0];
}

export function resolveImageUrl(
  image: ProductImage,
  storage: AssetStorageAdapter = assetStorage,
): string {
  if (image.url) {
    return image.url;
  }
  return storage.resolvePublicUrl(image.storageKey);
}

export function selectProductImages(
  product: StorefrontProduct,
  variant?: ProductVariant,
): readonly ProductImage[] {
  const sorted = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder);

  if (!variant || variant.imageIds.length === 0) {
    return sorted;
  }

  const variantIdSet = new Set(variant.imageIds);
  const matching = sorted.filter((img) => variantIdSet.has(img.id));
  return matching.length > 0 ? matching : sorted;
}

export function selectPrimaryImage(
  product: StorefrontProduct,
  variant?: ProductVariant,
): ProductImage | undefined {
  const images = selectProductImages(product, variant);
  return (
    images.find((img) => img.role === 'primary') ??
    images.find((img) => img.role === 'thumbnail') ??
    images[0]
  );
}

export function buildProductViewerSources(
  product: StorefrontProduct,
  variant?: ProductVariant,
  storage: AssetStorageAdapter = assetStorage,
): ProductViewerSources {
  const glbAsset = selectBestPublicAsset(product.assets, 'glb', variant?.id);
  const usdzAsset = selectBestPublicAsset(product.assets, 'usdz', variant?.id);
  const posterImage = selectPrimaryImage(product, variant);

  return {
    glbUrl: glbAsset
      ? glbAsset.url ||
        storage.resolvePublicUrl(glbAsset.storageKey, {
          version: glbAsset.version,
        })
      : undefined,
    usdzUrl: usdzAsset
      ? usdzAsset.url ||
        storage.resolvePublicUrl(usdzAsset.storageKey, {
          version: usdzAsset.version,
        })
      : undefined,
    posterUrl: posterImage ? resolveImageUrl(posterImage, storage) : undefined,
    alt: `${product.name} 3D architectural model`,
    arScale: product.metadata.arScaleLocked === false ? 'auto' : 'fixed',
  };
}

export function hasInteractive3dModel(product: StorefrontProduct): boolean {
  return product.assets.some(
    (asset) => asset.format === 'glb' && asset.status === 'ready',
  );
}

export function hasArQuickLookAsset(product: StorefrontProduct): boolean {
  return product.assets.some(
    (asset) => asset.format === 'usdz' && asset.status === 'ready',
  );
}
