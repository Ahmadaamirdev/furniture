import type {
  AssetStorageAdapter,
  AssetUrlOptions,
  StorageProviderKind,
  StorefrontProduct,
} from '@furniture/types';
import { isPublicStorageKey, normalizeStorageKey } from './policy';

export interface StorageAdapterConfig {
  readonly provider: StorageProviderKind;
  readonly assetBaseUrl: string;
  readonly r2PublicBaseUrl?: string;
}

function assertPublicKey(
  adapter: AssetStorageAdapter,
  storageKey: string,
): string {
  if (!adapter.isPublicAssetKey(storageKey)) {
    throw new Error(
      `Refused to resolve non-public asset key "${storageKey}" for storefront delivery.`,
    );
  }
  return normalizeStorageKey(storageKey);
}

function appendVersionQuery(url: string, version?: number): string {
  if (version === undefined) {
    return url;
  }
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${version}`;
}

/**
 * Serves assets from local `/assets/...` or a configured static origin.
 */
export class LocalAssetStorageAdapter implements AssetStorageAdapter {
  readonly provider: StorageProviderKind = 'local';
  private readonly baseUrl: string;

  constructor(assetBaseUrl = '') {
    this.baseUrl = assetBaseUrl.replace(/\/+$/, '');
  }

  isPublicAssetKey(storageKey: string): boolean {
    return isPublicStorageKey(storageKey);
  }

  resolvePublicUrl(storageKey: string, options?: AssetUrlOptions): string {
    const cleanKey = assertPublicKey(this, storageKey);
    const prefix = this.baseUrl ? `${this.baseUrl}/assets` : '/assets';
    return appendVersionQuery(`${prefix}/${cleanKey}`, options?.version);
  }
}

/**
 * Resolves public delivery URLs for external object/image storage providers
 * (Cloudflare R2, AWS S3/CloudFront, or Cloudinary) without coupling callers
 * to provider SDKs.
 */
export class ObjectCdnStorageAdapter implements AssetStorageAdapter {
  readonly provider: Exclude<StorageProviderKind, 'local' | 'hybrid'>;
  private readonly baseUrl: string;

  constructor(
    provider: Exclude<StorageProviderKind, 'local' | 'hybrid'>,
    assetBaseUrl: string,
  ) {
    const trimmed = assetBaseUrl.replace(/\/+$/, '');
    if (!trimmed) {
      throw new Error(
        `ASSET_BASE_URL must be configured when STORAGE_PROVIDER="${provider}".`,
      );
    }
    this.provider = provider;
    this.baseUrl = trimmed;
  }

  isPublicAssetKey(storageKey: string): boolean {
    return isPublicStorageKey(storageKey);
  }

  resolvePublicUrl(storageKey: string, options?: AssetUrlOptions): string {
    const cleanKey = assertPublicKey(this, storageKey);

    if (this.provider === 'cloudinary') {
      if (cleanKey.startsWith('images/')) {
        const transforms =
          options?.width !== undefined || options?.quality !== undefined
            ? [
                'f_auto',
                options.quality !== undefined ? `q_${options.quality}` : 'q_auto',
                options.width !== undefined ? `w_${options.width}` : undefined,
              ]
                .filter(Boolean)
                .join(',')
            : undefined;

        const pathSegment = transforms ? `${transforms}/${cleanKey}` : cleanKey;
        return appendVersionQuery(
          `${this.baseUrl}/image/upload/${pathSegment}`,
          options?.version,
        );
      }

      // 3D binary models (.glb, .usdz) are stored as `raw` resources in Cloudinary.
      return appendVersionQuery(
        `${this.baseUrl}/raw/upload/${cleanKey}`,
        options?.version,
      );
    }

    return appendVersionQuery(`${this.baseUrl}/${cleanKey}`, options?.version);
  }
}

/**
 * Hybrid delivery adapter: routes product photography (`images/*`) through
 * Cloudinary's image optimization CDN and large 3D models (`models/*`) through
 * Cloudflare R2.
 */
export class HybridAssetStorageAdapter implements AssetStorageAdapter {
  readonly provider: StorageProviderKind = 'hybrid';
  private readonly imageAdapter: ObjectCdnStorageAdapter;
  private readonly modelAdapter: ObjectCdnStorageAdapter;

  constructor(options: {
    readonly cloudinaryBaseUrl: string;
    readonly r2PublicBaseUrl: string;
  }) {
    this.imageAdapter = new ObjectCdnStorageAdapter(
      'cloudinary',
      options.cloudinaryBaseUrl,
    );
    this.modelAdapter = new ObjectCdnStorageAdapter(
      'r2',
      options.r2PublicBaseUrl,
    );
  }

  isPublicAssetKey(storageKey: string): boolean {
    return isPublicStorageKey(storageKey);
  }

  resolvePublicUrl(storageKey: string, options?: AssetUrlOptions): string {
    const cleanKey = assertPublicKey(this, storageKey);
    if (cleanKey.startsWith('images/')) {
      return this.imageAdapter.resolvePublicUrl(cleanKey, options);
    }
    return this.modelAdapter.resolvePublicUrl(cleanKey, options);
  }
}

export function createAssetStorageAdapter(
  config: StorageAdapterConfig,
): AssetStorageAdapter {
  if (config.provider === 'local') {
    return new LocalAssetStorageAdapter(config.assetBaseUrl);
  }

  if (config.provider === 'hybrid') {
    if (!config.r2PublicBaseUrl) {
      throw new Error(
        'R2_PUBLIC_BASE_URL must be configured when STORAGE_PROVIDER="hybrid".',
      );
    }
    return new HybridAssetStorageAdapter({
      cloudinaryBaseUrl: config.assetBaseUrl,
      r2PublicBaseUrl: config.r2PublicBaseUrl,
    });
  }

  return new ObjectCdnStorageAdapter(
    config.provider,
    config.provider === 'r2' && config.r2PublicBaseUrl
      ? config.r2PublicBaseUrl
      : config.assetBaseUrl,
  );
}

/**
 * Resolves relative storage keys on a `StorefrontProduct` into deliverable URLs
 * using the active `AssetStorageAdapter`.
 */
export function resolveStorefrontProductUrls(
  product: StorefrontProduct,
  adapter: AssetStorageAdapter,
): StorefrontProduct {
  return {
    ...product,
    images: product.images.map((img) => ({
      ...img,
      url: img.url || adapter.resolvePublicUrl(img.storageKey),
    })),
    assets: product.assets.map((asset) => ({
      ...asset,
      url:
        asset.url ||
        adapter.resolvePublicUrl(asset.storageKey, { version: asset.version }),
    })),
  };
}
