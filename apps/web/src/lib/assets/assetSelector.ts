import type {
  AssetStorageAdapter,
  AssetUrlOptions,
  ProductImage,
  ProductVariant,
  ProductViewerSources,
  PublicAssetFormat,
  PublicProductAsset,
  StorefrontProduct,
} from '@furniture/types';
import { assetStorage } from './storageAdapter';

function isApprovedReadyAsset(asset: PublicProductAsset): boolean {
  return (
    asset.isPublic &&
    asset.status === 'ready' &&
    asset.stage === 'ar_ready'
  );
}

function compareByHighestRevision(
  a: PublicProductAsset,
  b: PublicProductAsset,
): number {
  if (b.version !== a.version) {
    return b.version - a.version;
  }
  return b.updatedAt.localeCompare(a.updatedAt);
}

/**
 * Selects the highest approved revision matching the requested variant (or an
 * explicit compatible base asset when `variantId === undefined`). Never silently
 * substitutes a different variant's geometry.
 */
export function selectBestPublicAsset(
  assets: readonly PublicProductAsset[],
  format: PublicAssetFormat,
  variantId?: string,
): PublicProductAsset | undefined {
  const ready = assets
    .filter((asset) => asset.format === format && isApprovedReadyAsset(asset))
    .sort(compareByHighestRevision);

  if (variantId) {
    const variantSpecific = ready.find((asset) => asset.variantId === variantId);
    if (variantSpecific) {
      return variantSpecific;
    }
  }

  return ready.find((asset) => asset.variantId === undefined);
}

export function resolveImageUrl(
  image: ProductImage,
  storage: AssetStorageAdapter = assetStorage,
  options?: AssetUrlOptions,
): string {
  if (image.url) {
    if (
      options?.width !== undefined &&
      storage.provider === 'cloudinary' &&
      image.storageKey.startsWith('images/')
    ) {
      return storage.resolvePublicUrl(image.storageKey, options);
    }
    return image.url;
  }
  return storage.resolvePublicUrl(image.storageKey, options);
}

export function selectProductImages(
  product: StorefrontProduct,
  variant?: ProductVariant,
): readonly ProductImage[] {
  const sorted = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder);

  if (!variant) {
    return sorted;
  }

  const owners = new Map<string, string[]>();
  for (const finish of product.variants) {
    for (const id of finish.imageIds) {
      const current = owners.get(id) ?? [];
      current.push(finish.id);
      owners.set(id, current);
    }
  }
  const matching = sorted.filter(image => {
    if (image.variantId) return image.variantId === variant.id;
    const assigned = owners.get(image.id);
    return assigned?.length === 1 && assigned[0] === variant.id;
  });
  if (matching.length) return matching;
  return sorted.filter(image => {
    if (image.variantId) return false;
    const assigned = owners.get(image.id);
    return !assigned?.length || (assigned.length > 1 && assigned.includes(variant.id));
  });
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
  const ready = product.assets.filter(isApprovedReadyAsset);
  const scoped = variant && ready.some(asset => asset.variantId === variant.id)
    ? ready.filter(asset => asset.variantId === variant.id)
    : ready.filter(asset => !asset.variantId);
  const latest = [...scoped].sort((a, b) =>
    (b.reviewedAt ?? b.updatedAt).localeCompare(a.reviewedAt ?? a.updatedAt) ||
    compareByHighestRevision(a,b) || a.id.localeCompare(b.id)
  )[0];
  const release = latest?.releaseId
    ? scoped.filter(asset => asset.releaseId === latest.releaseId)
    : scoped.filter(asset => !asset.releaseId && asset.format === 'glb');
  const glbAsset = release.filter(asset => asset.format === 'glb').sort(compareByHighestRevision)[0];
  const usdzAsset = release.filter(asset => asset.format === 'usdz').sort(compareByHighestRevision)[0];

  const posterImage = selectPrimaryImage(product, variant);

  return {
    glbUrl: glbAsset
      ? glbAsset.url ||
        storage.resolvePublicUrl(glbAsset.storageKey, {
          version: glbAsset.version,
        })
      : undefined,
    androidArEligible: Boolean(glbAsset?.releaseId),
    usdzUrl: usdzAsset
      ? usdzAsset.url ||
        storage.resolvePublicUrl(usdzAsset.storageKey, {
          version: usdzAsset.version,
        })
      : undefined,
    posterUrl: posterImage ? resolveImageUrl(posterImage, storage) : undefined,
    alt: `${product.name}${variant ? ` — ${variant.name}` : ''} 3D architectural model`,
    arScale: product.metadata.arScaleLocked === false ? 'auto' : 'fixed',
  };
}

export function hasInteractive3dModel(
  product: StorefrontProduct,
  variantId?: string,
): boolean {
  return Boolean(selectBestPublicAsset(product.assets, 'glb', variantId));
}

export function hasArQuickLookAsset(
  product: StorefrontProduct,
  variantId?: string,
): boolean {
  return Boolean(selectBestPublicAsset(product.assets, 'usdz', variantId));
}
