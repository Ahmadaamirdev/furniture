export type StorageProviderKind =
  | 'local'
  | 'r2'
  | 's3'
  | 'cloudinary'
  | 'hybrid';

export interface AssetUrlOptions {
  readonly width?: number;
  readonly quality?: number;
  readonly version?: number;
}

/**
 * Storage-provider abstraction for resolving public asset keys (images, GLB, USDZ)
 * into deliverable URLs. Keeps Cloudflare R2, AWS S3, Cloudinary, or local static
 * serving decoupled from UI components and domain records.
 */
export interface AssetStorageAdapter {
  readonly provider: StorageProviderKind;
  resolvePublicUrl(storageKey: string, options?: AssetUrlOptions): string;
  isPublicAssetKey(storageKey: string): boolean;
}

export interface StorageUploadRequest {
  readonly storageKey: string;
  readonly contentType: string;
  readonly contentLengthBytes: number;
  readonly isPublic: boolean;
}

export interface StorageUploadTarget {
  readonly provider: StorageProviderKind;
  readonly storageKey: string;
  readonly uploadUrl: string;
  readonly method: 'PUT';
  readonly headers: Readonly<Record<string, string>>;
  readonly expiresAt: string;
}

/**
 * Server-side upload abstraction. Local development writes directly to disk;
 * production R2/S3 implementations issue presigned PUT URLs or stream objects.
 */
export interface StorageUploadAdapter {
  readonly provider: StorageProviderKind;
  putObject(
    storageKey: string,
    bytes: Uint8Array,
    options: { readonly isPublic: boolean; readonly contentType: string },
  ): Promise<void>;
  assertPrivateStaging?(): Promise<void>;
  readObject?(
    storageKey: string,
    options: { readonly isPublic: boolean },
  ): Promise<Uint8Array>;
  deleteObject?(
    storageKey: string,
    options: { readonly isPublic: boolean },
  ): Promise<void>;
  createPresignedUploadTarget?(
    request: StorageUploadRequest,
  ): Promise<StorageUploadTarget>;
}
