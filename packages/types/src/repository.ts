import type {
  AssetFormat,
  AssetPipelineStage,
  AssetStatus,
  Category,
  CurrencyCode,
  ImageRole,
  Product,
  ProductAsset,
  ProductDimensions,
  ProductImage,
  ProductMetadata,
  ProductStatus,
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
  readonly status?: ProductStatus;
  readonly arOnly?: boolean;
  readonly sortBy?: ProductSortOption;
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
  ): Promise<PaginatedResult<StorefrontProduct>>;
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
  findAllForAdmin(): Promise<readonly Product[]>;
  findByIdForAdmin(id: string): Promise<Product | null>;
  createProduct(input: CreateProductInput): Promise<Product>;
  updateProductStatus(id: string, status: ProductStatus): Promise<Product | null>;
  registerAsset(input: RegisterProductAssetInput): Promise<ProductAsset>;
  deleteAsset(productId: string, assetId: string): Promise<boolean>;
  registerImage(input: RegisterProductImageInput): Promise<ProductImage>;
  deleteImage(productId: string, imageId: string): Promise<boolean>;
}
