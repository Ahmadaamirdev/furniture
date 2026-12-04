import type {
  AssetFormat,
  AssetInspectionReport,
  AssetPipelineStage,
  AssetStatus,
  Category,
  CatalogueCard,
  StudioProductRow,
  CurrencyCode,
  ImageRole,
  Product,
  ProductAsset,
  ProductDimensions,
  ProductImage,
  ProductMetadata,
  ProductStatus,
  ProductVariant,
  StorefrontProduct,
} from './product';

export type ProductSortOption =
  | 'featured'
  | 'price_asc'
  | 'price_desc'
  | 'name_asc';

export interface ProductQueryFilter {
  readonly categorySlug?: string;
  readonly search?: string;
  readonly arOnly?: boolean;
  readonly sortBy?: ProductSortOption;
}

export interface AdminProductQueryFilter extends ProductQueryFilter {
  readonly status?: ProductStatus;
}

export interface PaginationParams {
  readonly page: number;
  readonly pageSize: number;
}

export interface PaginatedResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

/**
 * Database-agnostic repository contract for storefront products.
 * Currently backed by structured seed data; designed to be implemented by
 * a Prisma + PostgreSQL adapter in `packages/database` without changing UI callers.
 */
export interface ProductRepository {
  findMany(
    filter?: ProductQueryFilter,
    pagination?: PaginationParams,
  ): Promise<PaginatedResult<CatalogueCard>>;
  findBySlug(slug: string): Promise<StorefrontProduct | null>;
  findById(id: string): Promise<StorefrontProduct | null>;
}

export interface CategoryRepository {
  findAll(): Promise<readonly Category[]>;
  findBySlug(slug: string): Promise<Category | null>;
}

export interface CreateProductVariantInput {
  readonly sku: string;
  readonly name: string;
  readonly material: string;
  readonly finish: string;
  readonly colorHex: string;
  readonly priceCents: number;
  readonly currency: CurrencyCode;
  readonly isDefault?: boolean;
  readonly dimensionsOverride?: ProductDimensions;
}

export interface UpdateProductVariantInput {
  readonly sku?: string;
  readonly name?: string;
  readonly material?: string;
  readonly finish?: string;
  readonly colorHex?: string;
  readonly priceCents?: number;
  readonly currency?: CurrencyCode;
  readonly isDefault?: boolean;
  readonly dimensionsOverride?: ProductDimensions | null;
}

export interface UpdateProductInput {
  readonly sku?: string;
  readonly slug?: string;
  readonly name?: string;
  readonly subtitle?: string;
  readonly description?: string;
  readonly categoryId?: string;
  readonly priceCents?: number;
  readonly currency?: CurrencyCode;
  readonly dimensions?: ProductDimensions;
  readonly metadata?: ProductMetadata;
}

export interface UpdateProductImageInput {
  readonly variantId?: string | null;
  readonly role?: ImageRole;
  readonly alt?: string;
  readonly sortOrder?: number;
}

export interface ApproveProductAssetInput {
  readonly approved: boolean;
  readonly releaseId?: string;
  readonly reviewedBy: string;
  readonly reviewNotes?: string;
}

export interface CreateProductInput {
  readonly sku: string;
  readonly slug: string;
  readonly name: string;
  readonly subtitle: string;
  readonly description: string;
  readonly categoryId: string;
  readonly priceCents: number;
  readonly currency: CurrencyCode;
  readonly status?: ProductStatus;
  readonly dimensions: ProductDimensions;
  readonly metadata: ProductMetadata;
  readonly initialVariant: CreateProductVariantInput;
}

export interface RegisterProductAssetInput {
  readonly productId: string;
  readonly variantId?: string;
  readonly format: AssetFormat;
  readonly storageKey: string;
  readonly url: string;
  readonly version: number;
  readonly fileSizeBytes: number;
  readonly status: AssetStatus;
  readonly stage: AssetPipelineStage;
  readonly isPublic: boolean;
  readonly checksum?: string;
  readonly inspection?: AssetInspectionReport;
  readonly reviewedBy?: string;
  readonly reviewedAt?: string;
  readonly reviewNotes?: string;
}

export interface ReserveProductAssetInput {
  readonly productId: string;
  readonly variantId?: string;
  readonly format: AssetFormat;
  readonly storageKeyPrefix: string;
  readonly fileExtension: string;
  readonly fileSizeBytes: number;
  readonly isPublic: boolean;
  readonly checksum: string;
  readonly inspection?: AssetInspectionReport;
}

export interface FinalizeProductAssetInput {
  readonly assetId: string;
  readonly productId: string;
  readonly status: AssetStatus;
  readonly stage: AssetPipelineStage;
  readonly isPublic: boolean;
  readonly storageKey?: string;
  readonly url?: string;
  readonly inspection?: AssetInspectionReport;
  readonly reviewedBy?: string;
  readonly reviewedAt?: string;
  readonly reviewNotes?: string;
}

export interface RegisterProductImageInput {
  readonly productId: string;
  readonly variantId?: string;
  readonly role: ImageRole;
  readonly storageKey: string;
  readonly url: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly sortOrder: number;
}

/**
 * Internal Studio/Admin repository contract.
 * Kept strictly separate from `ProductRepository` so draft products and private
 * `blender_source` metadata are only accessible in administrative flows.
 */
export interface AdminProductRepository {
  listForAdmin(page: number, pageSize: number): Promise<{items: readonly StudioProductRow[]; total: number}>;
  findAllForAdmin(): Promise<readonly Product[]>;
  findByIdForAdmin(id: string): Promise<Product | null>;
  createProduct(input: CreateProductInput): Promise<Product>;
  findBySkuForAdmin(sku: string): Promise<Product | null>;
  updateProduct(id: string, input: UpdateProductInput, finish?: Omit<UpdateProductVariantInput, 'isDefault' | 'dimensionsOverride'> & {id: string; dimensionsOverride?: ProductDimensions}): Promise<Product | null>;
  updateProductStatus(id: string, status: ProductStatus): Promise<Product | null>;
  createVariant(productId: string, input: CreateProductVariantInput): Promise<ProductVariant>;
  updateVariant(
    productId: string,
    variantId: string,
    input: UpdateProductVariantInput,
  ): Promise<ProductVariant | null>;
  deleteVariant(productId: string, variantId: string): Promise<boolean>;
  findActiveAssetByChecksum(
    productId: string,
    format: AssetFormat,
    checksum: string,
    variantId?: string,
  ): Promise<ProductAsset | null>;
  reserveAssetUpload(input: ReserveProductAssetInput): Promise<ProductAsset>;
  finalizeAssetUpload(input: FinalizeProductAssetInput): Promise<ProductAsset | null>;
  registerAsset(input: RegisterProductAssetInput): Promise<ProductAsset>;
  approveAsset(
    productId: string,
    assetId: string,
    input: ApproveProductAssetInput,
    promotion?: { readonly expectedKey: string; readonly storageKey: string },
  ): Promise<ProductAsset | null>;
  deleteAsset(productId: string, assetId: string): Promise<{
    readonly deleted: boolean;
    readonly retiredStorageKey?: string;
    readonly stillReferenced?: boolean;
  }>;
  registerImage(input: RegisterProductImageInput): Promise<ProductImage>;
  updateImage(
    productId: string,
    imageId: string,
    input: UpdateProductImageInput,
  ): Promise<ProductImage | null>;
  reorderImages(
    productId: string,
    orderedImageIds: readonly string[],
  ): Promise<readonly ProductImage[]>;
  deleteImage(productId: string, imageId: string): Promise<{
    readonly deleted: boolean;
    readonly deletedStorageKey?: string;
    readonly stillReferenced?: boolean;
  }>;
}
