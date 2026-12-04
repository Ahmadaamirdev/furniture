export type CurrencyCode = 'USD' | 'EUR' | 'GBP';

export type ProductStatus = 'draft' | 'active' | 'archived';

export type DimensionUnit = 'cm' | 'mm' | 'in';

export type WeightUnit = 'kg' | 'lb';

/**
 * Physical dimensions verified during the Blender dimension-correction stage.
 * Accurate real-world scale is mandatory for 1:1 AR room placement.
 */
export interface ProductDimensions {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly seatHeight?: number;
  readonly unit: DimensionUnit;
  readonly weight?: number;
  readonly weightUnit?: WeightUnit;
}

export type ImageRole = 'primary' | 'gallery' | 'thumbnail' | 'lifestyle';

export interface ProductImage {
  readonly id: string;
  readonly productId: string;
  readonly variantId?: string;
  readonly role: ImageRole;
  /** Provider-agnostic key in object/image storage (never coupled to a specific vendor). */
  readonly storageKey: string;
  /** Resolved public URL or relative path; empty if resolved dynamically via AssetStorageAdapter. */
  readonly url: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly sortOrder: number;
}

/**
 * Supported 3D asset formats across the Tripo AI -> Blender -> Web/AR pipeline.
 * `blender_source` files are strictly internal and must never be exposed to storefront clients.
 */
export type AssetFormat = 'glb' | 'usdz' | 'blender_source';

export type PublicAssetFormat = Exclude<AssetFormat, 'blender_source'>;

export type AssetStatus = 'processing' | 'ready' | 'failed' | 'deprecated';

export type AssetPipelineStage =
  | 'tripo_raw'
  | 'blender_optimized'
  | 'ar_ready';

export interface GlbBoundingBoxMeters {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

export interface GlbInspectionMetrics {
  readonly gltfVersion: number;
  readonly generator?: string;
  readonly meshCount: number;
  readonly materialCount: number;
  readonly nodeCount: number;
  readonly triangleCount: number;
  readonly textureCount: number;
  readonly usesDracoCompression: boolean;
  readonly minYOffsetMeters?: number;
  readonly boundingBox?: GlbBoundingBoxMeters;
  readonly boundsSpace?: 'scene_world' | 'accessor_local';
}

export interface UsdzInspectionMetrics {
  readonly isZipContainer: boolean;
  readonly fileSizeBytes: number;
  readonly entryCount?: number;
  readonly hasRootUsd?: boolean;
  readonly rootUsdFilename?: string;
  readonly isUncompressed?: boolean;
  readonly isAligned64Byte?: boolean;
}

export interface AssetInspectionReport {
  readonly valid: boolean;
  readonly format: AssetFormat;
  readonly fileSizeBytes: number;
  readonly isPublic: boolean;
  readonly issues: readonly string[];
  readonly warnings: readonly string[];
  readonly glbMetrics?: GlbInspectionMetrics;
  readonly usdzMetrics?: UsdzInspectionMetrics;
}

export interface ProductAsset {
  readonly id: string;
  readonly productId: string;
  readonly variantId?: string;
  readonly format: AssetFormat;
  /** Provider-agnostic object storage key. */
  readonly storageKey: string;
  readonly url: string;
  readonly version: number;
  readonly fileSizeBytes: number;
  readonly status: AssetStatus;
  readonly stage: AssetPipelineStage;
  readonly isPublic: boolean;
  readonly checksum?: string;
  readonly releaseId?: string;
  readonly inspection?: AssetInspectionReport;
  readonly reviewedBy?: string;
  readonly reviewedAt?: string;
  readonly reviewNotes?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Customer-facing 3D/AR asset projection.
 * Enforces at the type level that private Blender source files, internal review
 * notes, and unapproved/processing assets are excluded.
 */
export interface PublicProductAsset
  extends Omit<
    ProductAsset,
    'format' | 'isPublic' | 'status' | 'stage' | 'reviewedBy' | 'reviewNotes'
  > {
  readonly format: PublicAssetFormat;
  readonly status: 'ready';
  readonly stage: 'ar_ready';
  readonly isPublic: true;
}

export interface ProductVariant {
  readonly id: string;
  readonly productId: string;
  readonly sku: string;
  readonly name: string;
  readonly material: string;
  readonly finish: string;
  readonly colorHex: string;
  /** Integer minor currency units (e.g., cents) to avoid floating-point drift. */
  readonly priceCents: number;
  readonly currency: CurrencyCode;
  readonly isDefault: boolean;
  readonly dimensionsOverride?: ProductDimensions;
  readonly imageIds: readonly string[];
}

export interface Category {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly sortOrder: number;
  readonly parentId?: string;
}

export interface ProductMetadata {
  readonly designer?: string;
  readonly collection?: string;
  readonly materials: readonly string[];
  readonly careInstructions?: string;
  readonly leadTimeWeeks?: number;
  readonly originCountry?: string;
  readonly arScaleLocked?: boolean;
}

export interface Product {
  readonly id: string;
  readonly sku: string;
  readonly slug: string;
  readonly name: string;
  readonly subtitle: string;
  readonly description: string;
  readonly categoryId: string;
  readonly priceCents: number;
  readonly currency: CurrencyCode;
  readonly status: ProductStatus;
  readonly dimensions: ProductDimensions;
  readonly images: readonly ProductImage[];
  readonly assets: readonly ProductAsset[];
  readonly variants: readonly ProductVariant[];
  readonly metadata: ProductMetadata;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Storefront-safe product representation passed to public UI and catalogue views.
 */
export interface StorefrontProduct extends Omit<Product, 'assets'> {
  readonly assets: readonly PublicProductAsset[];
}

export interface CatalogueCard extends Pick<Product, 'id' | 'slug' | 'name' | 'subtitle' | 'categoryId' | 'priceCents' | 'currency'> {
  readonly dimensions: Pick<ProductDimensions, 'width' | 'height' | 'depth' | 'unit'>;
  readonly thumbnail?: ProductImage;
  readonly hasModel: boolean;
}

export interface StudioProductRow extends Pick<Product, 'id' | 'sku' | 'name' | 'status' | 'categoryId' | 'currency' | 'priceCents'> {
  readonly dimensions: CatalogueCard['dimensions'];
  readonly photoCount: number;
  readonly assets: readonly Pick<ProductAsset, 'format' | 'isPublic' | 'status' | 'stage'>[];
}
