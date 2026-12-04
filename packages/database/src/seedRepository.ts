import type {
  AdminProductRepository,
  ApproveProductAssetInput,
  AssetFormat,
  Category,
  CatalogueCard,
  CategoryRepository,
  CreateProductInput,
  CreateProductVariantInput,
  FinalizeProductAssetInput,
  PaginatedResult,
  PaginationParams,
  Product,
  ProductAsset,
  ProductImage,
  ProductQueryFilter,
  ProductRepository,
  ProductStatus,
  ProductVariant,
  RegisterProductAssetInput,
  RegisterProductImageInput,
  ReserveProductAssetInput,
  StorefrontProduct,
  UpdateProductImageInput,
  UpdateProductInput,
  UpdateProductVariantInput,
} from '@furniture/types';
import {
  approveProductAssetInputSchema,
  createProductInputSchema,
  createProductVariantInputSchema,
  DomainError,
  evaluatePublicationReadiness,
  parseWithSchema,
  productQueryFilterSchema,
  registerProductAssetSchema,
  registerProductImageSchema,
  reorderImagesInputSchema,
  storefrontProductSchema,
  updateProductImageInputSchema,
  updateProductInputSchema,
  updateProductVariantInputSchema,
} from '@furniture/validation';
import { CATALOGUE_DEFAULTS } from '@furniture/config';
import { SEED_CATEGORIES, SEED_PRODUCTS } from './seedData';

function shortId(length = 8): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().slice(0, length);
  }
  return Math.random().toString(36).slice(2, 2 + length);
}

function isPublicReadyAsset(asset: Product['assets'][number]): boolean {
  return (
    asset.isPublic &&
    asset.format !== 'blender_source' &&
    asset.status === 'ready' &&
    asset.stage === 'ar_ready'
  );
}

export function projectToStorefrontProduct(product: Product): StorefrontProduct {
  const projected = {
    ...product,
    images: [...product.images].sort((a, b) => a.sortOrder - b.sortOrder),
    assets: product.assets
      .filter(isPublicReadyAsset)
      .sort((a, b) => b.version - a.version)
      .map(({ reviewedBy: _rb, reviewNotes: _rn, ...rest }) => rest),
  };

  const validation = parseWithSchema(storefrontProductSchema, projected);
  if (!validation.ok) {
    throw new Error(
      `Invalid storefront product "${product.slug}": ${validation.issues.join('; ')}`,
    );
  }

  return validation.data;
}

/**
 * Shared mutable in-memory catalog store for seed-mode development so
 * Admin Studio mutations are immediately visible to Storefront queries
 * in the same API process without mutating module constants.
 */
export class SeedCatalogStore {
  readonly products: Product[];
  readonly categories: readonly Category[];

  constructor(
    products: readonly Product[] = SEED_PRODUCTS,
    categories: readonly Category[] = SEED_CATEGORIES,
  ) {
    this.products = structuredClone(products) as Product[];
    this.categories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
  }
}

export class SeedProductRepository implements ProductRepository {
  private readonly store: SeedCatalogStore;
  private readonly categoriesBySlug: ReadonlyMap<string, Category>;

  constructor(store: SeedCatalogStore = new SeedCatalogStore()) {
    this.store = store;
    this.categoriesBySlug = new Map(
      store.categories.map((cat) => [cat.slug, cat]),
    );
  }

  async findMany(
    filter: ProductQueryFilter = {},
    pagination: PaginationParams = {
      page: 1,
      pageSize: CATALOGUE_DEFAULTS.defaultPageSize,
    },
  ): Promise<PaginatedResult<CatalogueCard>> {
    const parsedFilter = parseWithSchema(productQueryFilterSchema, filter);
    if (!parsedFilter.ok) {
      throw new Error(
        `Invalid product filter: ${parsedFilter.issues.join('; ')}`,
      );
    }

    const activeFilter = parsedFilter.data;

    let results = this.store.products
      .filter((product) => product.status === 'active');

    if (activeFilter.categorySlug && activeFilter.categorySlug !== 'all') {
      const category = this.categoriesBySlug.get(activeFilter.categorySlug);
      results = category
        ? results.filter((product) => product.categoryId === category.id)
        : [];
    }

    if (activeFilter.search) {
      const q = activeFilter.search.toLowerCase();
      results = results.filter(
        (product) =>
          product.name.toLowerCase().includes(q) ||
          product.subtitle.toLowerCase().includes(q) ||
          product.sku.toLowerCase().includes(q) ||
          product.variants.some(
            (v) =>
              v.material.toLowerCase().includes(q) ||
              v.finish.toLowerCase().includes(q) ||
              v.sku.toLowerCase().includes(q),
          ),
      );
    }

    if (activeFilter.arOnly) {
      results = results.filter((product) =>
        product.assets.some(
          (asset) =>
            Boolean(asset.releaseId) && isPublicReadyAsset(asset),
        ),
      );
    }

    results = sortProducts(results, activeFilter.sortBy ?? 'featured');

    const safePage = Math.max(1, pagination.page);
    const safePageSize = Math.max(1, Math.min(100, pagination.pageSize));
    const total = results.length;
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const start = (safePage - 1) * safePageSize;

    return Promise.resolve({
      items: results.slice(start, start + safePageSize).map(({id, slug, name, subtitle, categoryId, priceCents, currency, dimensions, images, assets}) => {
        const sorted = [...images].sort((a,b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
        const thumbnail = sorted.find(i => i.role === 'primary') ?? sorted.find(i => i.role === 'thumbnail') ?? sorted[0];
        const {width, height, depth, unit} = dimensions;
        return {id, slug, name, subtitle, categoryId, priceCents, currency, dimensions: {width, height, depth, unit}, thumbnail, hasModel: assets.some(a => a.format === 'glb' && isPublicReadyAsset(a))};
      }),
      total,
      page: safePage,
      pageSize: safePageSize,
      totalPages,
    });
  }

  async findBySlug(slug: string): Promise<StorefrontProduct | null> {
    const match = this.store.products.find(
      (product) => product.slug === slug && product.status === 'active',
    );
    return Promise.resolve(match ? projectToStorefrontProduct(match) : null);
  }

  async findById(id: string): Promise<StorefrontProduct | null> {
    const match = this.store.products.find(
      (product) => product.id === id && product.status === 'active',
    );
    return Promise.resolve(match ? projectToStorefrontProduct(match) : null);
  }
}

export class SeedAdminProductRepository implements AdminProductRepository {
  private readonly store: SeedCatalogStore;

  constructor(store: SeedCatalogStore = new SeedCatalogStore()) {
    this.store = store;
  }

  private assertUniqueVariantSku(sku: string, ignoreVariantId?: string): void {
    const clash = this.store.products.some((p) =>
      p.variants.some(
        (v) =>
          v.id !== ignoreVariantId &&
          v.sku.toLowerCase() === sku.trim().toLowerCase(),
      ),
    );
    if (clash) {
      throw new DomainError(
        'CONFLICT',
        `A variant with SKU "${sku}" already exists.`,
      );
    }
  }

  async listForAdmin(page: number, pageSize: number) {
    const rows = await this.findAllForAdmin();
    return {total: rows.length, items: rows.slice((page-1)*pageSize, page*pageSize).map(({id, sku, name, status, categoryId, currency, priceCents, dimensions, images, assets}) =>
      ({id, sku, name, status, categoryId, currency, priceCents, dimensions, photoCount: images.length,
        assets: assets.map(({format, isPublic, status, stage}) => ({format, isPublic, status, stage}))}))};
  }

  async findAllForAdmin(): Promise<readonly Product[]> {
    return Promise.resolve(
      [...this.store.products].sort((a, b) => {
        const cmp = b.createdAt.localeCompare(a.createdAt);
        return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
      }),
    );
  }

  async findByIdForAdmin(id: string): Promise<Product | null> {
    return Promise.resolve(
      this.store.products.find((product) => product.id === id) ?? null,
    );
  }

  async createProduct(input: CreateProductInput): Promise<Product> {
    const parsed = parseWithSchema(createProductInputSchema, input);
    if (!parsed.ok) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid create product payload.',
        parsed.issues,
      );
    }

    const data = parsed.data;

    if (!this.store.categories.some((c) => c.id === data.categoryId)) {
      throw new DomainError(
        'UNPROCESSABLE_ENTITY',
        `Category "${data.categoryId}" does not exist.`,
      );
    }

    if (
      this.store.products.some(
        (item) =>
          item.slug.toLowerCase() === data.slug.toLowerCase() ||
          item.sku.toLowerCase() === data.sku.toLowerCase(),
      )
    ) {
      throw new DomainError(
        'CONFLICT',
        `A product with SKU "${data.sku}" or slug "${data.slug}" already exists.`,
      );
    }

    this.assertUniqueVariantSku(data.initialVariant.sku);

    const now = new Date().toISOString();
    const productId = `prod-${data.slug}-${shortId(6)}`;
    const targetStatus = data.status ?? 'draft';

    const created: Product = {
      id: productId,
      sku: data.sku,
      slug: data.slug,
      name: data.name,
      subtitle: data.subtitle,
      description: data.description,
      categoryId: data.categoryId,
      priceCents: data.priceCents,
      currency: data.currency,
      status: targetStatus,
      dimensions: data.dimensions,
      images: [],
      assets: [],
      variants: [
        {
          id: `var-${shortId(8)}`,
          productId,
          sku: data.initialVariant.sku,
          name: data.initialVariant.name,
          material: data.initialVariant.material,
          finish: data.initialVariant.finish,
          colorHex: data.initialVariant.colorHex,
          priceCents: data.initialVariant.priceCents,
          currency: data.initialVariant.currency,
          isDefault: true,
          dimensionsOverride: data.initialVariant.dimensionsOverride,
          imageIds: [],
        },
      ],
      metadata: data.metadata,
      createdAt: now,
      updatedAt: now,
    };

    if (targetStatus === 'active') {
      const readiness = evaluatePublicationReadiness(created, {
        categoryExists: true,
      });
      if (!readiness.publishable) {
        throw new DomainError(
          'UNPROCESSABLE_ENTITY',
          'Product cannot be created directly as active without required media and details.',
          readiness.issues,
        );
      }
    }

    this.store.products.push(created);
    return Promise.resolve(created);
  }

  findBySkuForAdmin(sku: string) {
    const product = this.store.products.find(p => p.sku.toLowerCase() === sku.toLowerCase());
    return Promise.resolve(product ?? null);
  }

  async updateProduct(
    id: string,
    input: UpdateProductInput,
    finish?: Parameters<AdminProductRepository['updateProduct']>[2],
  ): Promise<Product | null> {
    const parsed = parseWithSchema(updateProductInputSchema, input);
    if (!parsed.ok) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid product update payload.',
        parsed.issues,
      );
    }

    const index = this.store.products.findIndex((p) => p.id === id);
    if (index === -1) return Promise.resolve(null);
    const current = this.store.products[index]!;
    const data = parsed.data;
    if (finish && !current.variants.some(v => v.id === finish.id)) throw new DomainError('CONFLICT', 'Finish no longer exists.');

    if (
      data.categoryId &&
      !this.store.categories.some((c) => c.id === data.categoryId)
    ) {
      throw new DomainError(
        'UNPROCESSABLE_ENTITY',
        `Category "${data.categoryId}" does not exist.`,
      );
    }

    if (
      (data.sku &&
        this.store.products.some(
          (p) =>
            p.id !== id && p.sku.toLowerCase() === data.sku!.toLowerCase(),
        )) ||
      (data.slug &&
        this.store.products.some(
          (p) =>
            p.id !== id && p.slug.toLowerCase() === data.slug!.toLowerCase(),
        ))
    ) {
      throw new DomainError(
        'CONFLICT',
        'A product with this SKU or slug already exists.',
      );
    }

    const next: Product = {
      ...current,
      variants: finish ? current.variants.map(v => v.id === finish.id ? {
        ...v, ...Object.fromEntries(Object.entries(finish).filter(([,value]) => value !== undefined)),
      } : v) : current.variants,
      sku: data.sku ?? current.sku,
      slug: data.slug ?? current.slug,
      name: data.name ?? current.name,
      subtitle: data.subtitle ?? current.subtitle,
      description: data.description ?? current.description,
      categoryId: data.categoryId ?? current.categoryId,
      priceCents: data.priceCents ?? current.priceCents,
      currency: data.currency ?? current.currency,
      dimensions: data.dimensions ?? current.dimensions,
      metadata: data.metadata ?? current.metadata,
      updatedAt: new Date().toISOString(),
    };

    if (next.status === 'active') {
      const readiness = evaluatePublicationReadiness(next, {
        categoryExists: true,
      });
      if (!readiness.publishable) {
        throw new DomainError(
          'UNPROCESSABLE_ENTITY',
          'Updated active product fails publication requirements.',
          readiness.issues,
        );
      }
    }

    this.store.products[index] = next;
    return Promise.resolve(next);
  }

  async updateProductStatus(
    id: string,
    status: ProductStatus,
  ): Promise<Product | null> {
    const index = this.store.products.findIndex((p) => p.id === id);
    if (index === -1) {
      return Promise.resolve(null);
    }

    const current = this.store.products[index]!;
    if (status === 'active') {
      const categoryExists = this.store.categories.some(
        (c) => c.id === current.categoryId,
      );
      const readiness = evaluatePublicationReadiness(current, {
        categoryExists,
      });
      if (!readiness.publishable) {
        throw new DomainError(
          'UNPROCESSABLE_ENTITY',
          'Product is not ready for publication.',
          readiness.issues,
        );
      }
    }

    const updated: Product = {
      ...current,
      status,
      updatedAt: new Date().toISOString(),
    };
    this.store.products[index] = updated;
    return Promise.resolve(updated);
  }

  async createVariant(
    productId: string,
    input: CreateProductVariantInput,
  ): Promise<ProductVariant> {
    const parsed = parseWithSchema(createProductVariantInputSchema, input);
    if (!parsed.ok) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid variant payload.',
        parsed.issues,
      );
    }

    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) {
      throw new DomainError('NOT_FOUND', `Product "${productId}" not found.`);
    }

    const data = parsed.data;
    this.assertUniqueVariantSku(data.sku);

    const current = this.store.products[index]!;
    const shouldBeDefault = data.isDefault ?? current.variants.length === 0;
    const baseVariants = shouldBeDefault
      ? current.variants.map((v) => ({ ...v, isDefault: false }))
      : [...current.variants];

    const created: ProductVariant = {
      id: `var-${shortId(8)}`,
      productId,
      sku: data.sku,
      name: data.name,
      material: data.material,
      finish: data.finish,
      colorHex: data.colorHex,
      priceCents: data.priceCents,
      currency: data.currency,
      isDefault: shouldBeDefault,
      dimensionsOverride: data.dimensionsOverride,
      imageIds: [],
    };

    this.store.products[index] = {
      ...current,
      variants: [...baseVariants, created],
      updatedAt: new Date().toISOString(),
    };

    return Promise.resolve(created);
  }

  async updateVariant(
    productId: string,
    variantId: string,
    input: UpdateProductVariantInput,
  ): Promise<ProductVariant | null> {
    const parsed = parseWithSchema(updateProductVariantInputSchema, input);
    if (!parsed.ok) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid variant update payload.',
        parsed.issues,
      );
    }

    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) return Promise.resolve(null);
    const current = this.store.products[index]!;
    const target = current.variants.find((v) => v.id === variantId);
    if (!target) return Promise.resolve(null);

    const data = parsed.data;
    if (data.sku) {
      this.assertUniqueVariantSku(data.sku, variantId);
    }

    if (data.isDefault === false && target.isDefault) {
      throw new DomainError(
        'CONFLICT',
        'Cannot unset the sole default variant directly; promote another variant to default instead.',
      );
    }

    const updatedVariant: ProductVariant = {
      ...target,
      sku: data.sku ?? target.sku,
      name: data.name ?? target.name,
      material: data.material ?? target.material,
      finish: data.finish ?? target.finish,
      colorHex: data.colorHex ?? target.colorHex,
      priceCents: data.priceCents ?? target.priceCents,
      currency: data.currency ?? target.currency,
      isDefault: data.isDefault ?? target.isDefault,
      dimensionsOverride:
        data.dimensionsOverride === null
          ? undefined
          : (data.dimensionsOverride ?? target.dimensionsOverride),
    };

    const nextVariants = current.variants.map((v) => {
      if (v.id === variantId) return updatedVariant;
      return data.isDefault === true ? { ...v, isDefault: false } : v;
    });

    this.store.products[index] = {
      ...current,
      variants: nextVariants,
      updatedAt: new Date().toISOString(),
    };

    return Promise.resolve(updatedVariant);
  }

  async deleteVariant(productId: string, variantId: string): Promise<boolean> {
    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) return Promise.resolve(false);
    const current = this.store.products[index]!;
    const target = current.variants.find((v) => v.id === variantId);
    if (!target) return Promise.resolve(false);

    if (current.variants.length <= 1) {
      throw new DomainError(
        'CONFLICT',
        'Cannot delete the last remaining variant of a product.',
      );
    }
    if (target.isDefault) {
      throw new DomainError(
        'CONFLICT',
        'Cannot delete the default variant; set another finish as default first.',
      );
    }

    this.store.products[index] = {
      ...current,
      variants: current.variants.filter((v) => v.id !== variantId),
      images: current.images.filter(img => img.variantId !== variantId),
      assets: current.assets.map((asset) =>
        asset.variantId === variantId
          ? { ...asset, variantId: undefined, isPublic: false, status: 'deprecated', stage: 'blender_optimized', releaseId: undefined }
          : asset,
      ),
      updatedAt: new Date().toISOString(),
    };
    return Promise.resolve(true);
  }

  async findActiveAssetByChecksum(
    productId: string,
    format: AssetFormat,
    checksum: string,
    variantId?: string,
  ): Promise<ProductAsset | null> {
    const product = this.store.products.find((p) => p.id === productId);
    if (!product) return Promise.resolve(null);
    const match = product.assets
      .filter(
        (a) =>
          a.format === format &&
          a.checksum === checksum &&
          (a.variantId ?? undefined) === (variantId ?? undefined) &&
          !a.isPublic && (a.status === 'processing' || a.status === 'ready'),
      )
      .sort((a, b) => b.version - a.version)[0];
    return Promise.resolve(match ?? null);
  }

  async reserveAssetUpload(
    input: ReserveProductAssetInput,
  ): Promise<ProductAsset> {
    const index = this.store.products.findIndex((p) => p.id === input.productId);
    if (index === -1) {
      throw new DomainError(
        'NOT_FOUND',
        `Product "${input.productId}" not found.`,
      );
    }
    const current = this.store.products[index]!;

    if (
      input.variantId &&
      !current.variants.some((v) => v.id === input.variantId)
    ) {
      throw new DomainError(
        'UNPROCESSABLE_ENTITY',
        `Variant "${input.variantId}" does not belong to product "${input.productId}".`,
      );
    }

    const nextVersion =
      current.assets
        .filter((a) => a.format === input.format)
        .reduce((max, a) => Math.max(max, a.version), 0) + 1;

    const uniqueSuffix = shortId(8);
    const safeSlug =
      current.slug.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') ||
      'piece';
    const storageKey = `${input.storageKeyPrefix}/v${nextVersion}-${uniqueSuffix}/${safeSlug}-v${nextVersion}${input.fileExtension}`;
    const now = new Date().toISOString();

    const reserved: ProductAsset = {
      id: `asset-${input.format}-${shortId(8)}`,
      productId: input.productId,
      variantId: input.variantId,
      format: input.format,
      storageKey,
      url: '',
      version: nextVersion,
      fileSizeBytes: input.fileSizeBytes,
      status: 'processing',
      stage: 'blender_optimized',
      isPublic: false,
      checksum: input.checksum,
      inspection: input.inspection,
      createdAt: now,
      updatedAt: now,
    };

    this.store.products[index] = {
      ...current,
      assets: [reserved, ...current.assets],
      updatedAt: now,
    };

    return Promise.resolve(reserved);
  }

  async finalizeAssetUpload(
    input: FinalizeProductAssetInput,
  ): Promise<ProductAsset | null> {
    const index = this.store.products.findIndex((p) => p.id === input.productId);
    if (index === -1) return Promise.resolve(null);
    const current = this.store.products[index]!;
    const assetIdx = current.assets.findIndex((a) => a.id === input.assetId);
    if (assetIdx === -1) return Promise.resolve(null);

    const target = current.assets[assetIdx]!;
    const now = new Date().toISOString();
    const updated: ProductAsset = {
      ...target,
      status: input.status,
      stage: input.stage,
      isPublic: input.isPublic,
      storageKey: input.storageKey ?? target.storageKey,
      url: input.url ?? target.url,
      inspection: input.inspection ?? target.inspection,
      reviewedBy: input.reviewedBy ?? target.reviewedBy,
      reviewedAt: input.reviewedAt ?? target.reviewedAt,
      reviewNotes: input.reviewNotes ?? target.reviewNotes,
      updatedAt: now,
    };

    const nextAssets = [...current.assets];
    nextAssets[assetIdx] = updated;
    this.store.products[index] = {
      ...current,
      assets: nextAssets,
      updatedAt: now,
    };
    return Promise.resolve(updated);
  }

  async registerAsset(input: RegisterProductAssetInput): Promise<ProductAsset> {
    const parsed = parseWithSchema(registerProductAssetSchema, input);
    if (!parsed.ok) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid asset registration payload.',
        parsed.issues,
      );
    }

    const data = parsed.data;
    const index = this.store.products.findIndex((p) => p.id === data.productId);
    if (index === -1) {
      throw new DomainError(
        'NOT_FOUND',
        `Product "${data.productId}" not found.`,
      );
    }

    const current = this.store.products[index]!;
    if (
      data.variantId &&
      !current.variants.some((v) => v.id === data.variantId)
    ) {
      throw new DomainError(
        'UNPROCESSABLE_ENTITY',
        `Variant "${data.variantId}" does not belong to product "${data.productId}".`,
      );
    }

    if (
      current.assets.some(
        (a) => a.format === data.format && a.version === data.version,
      )
    ) {
      throw new DomainError(
        'CONFLICT',
        `Version v${data.version} for format "${data.format}" already exists.`,
      );
    }

    const now = new Date().toISOString();
    const asset: ProductAsset = {
      id: `asset-${data.format}-${shortId(8)}`,
      productId: data.productId,
      variantId: data.variantId,
      format: data.format,
      storageKey: data.storageKey,
      url: data.url,
      version: data.version,
      fileSizeBytes: data.fileSizeBytes,
      status: data.status,
      stage: data.stage,
      isPublic: data.isPublic,
      checksum: data.checksum,
      inspection: data.inspection,
      reviewedBy: data.reviewedBy,
      reviewedAt: data.reviewedAt,
      reviewNotes: data.reviewNotes,
      createdAt: now,
      updatedAt: now,
    };

    this.store.products[index] = {
      ...current,
      assets: [asset, ...current.assets],
      updatedAt: now,
    };

    return Promise.resolve(asset);
  }

  async approveAsset(
    productId: string,
    assetId: string,
    input: ApproveProductAssetInput,
    promotion?: { readonly expectedKey: string; readonly storageKey: string },
  ): Promise<ProductAsset | null> {
    const parsed = parseWithSchema(approveProductAssetInputSchema, input);
    if (!parsed.ok) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid asset approval payload.',
        parsed.issues,
      );
    }
    const review = parsed.data;

    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) return Promise.resolve(null);
    const current = this.store.products[index]!;
    const assetIdx = current.assets.findIndex((a) => a.id === assetId);
    if (assetIdx === -1) return Promise.resolve(null);

    const asset = current.assets[assetIdx]!;
    if (asset.format === 'blender_source') {
      throw new DomainError(
        'UNPROCESSABLE_ENTITY',
        'Private Blender source archives cannot be marked as public AR releases.',
      );
    }
    if (review.approved && asset.isPublic && asset.stage === 'ar_ready') return asset;
    if (asset.status !== 'ready') {
      throw new DomainError(
        'CONFLICT',
        `Cannot approve asset in "${asset.status}" state.`,
      );
    }

    if (review.approved) {
      if (!promotion || asset.storageKey !== promotion.expectedKey) {
        throw new DomainError('CONFLICT', 'Asset no longer matches the staged upload.');
      }
      if (review.releaseId && current.assets.some(other => other.id !== asset.id &&
        other.variantId === asset.variantId && other.format === asset.format && other.releaseId === review.releaseId)) {
        throw new DomainError('CONFLICT', 'This release already contains that export format. Choose a new release ID for a replacement.');
      }
      if (!asset.inspection || !asset.inspection.valid) {
        throw new DomainError(
          'UNPROCESSABLE_ENTITY',
          'Asset cannot be approved for AR without a valid persisted inspection report.',
        );
      }

      if (asset.format === 'glb') {
        const metrics = asset.inspection.glbMetrics;
        if (!metrics || metrics.meshCount === 0 || !metrics.boundingBox) {
          throw new DomainError(
            'UNPROCESSABLE_ENTITY',
            'GLB lacks scene geometry or bounding box metrics and cannot gain AR approval.',
          );
        }
        const scaleWarnings = asset.inspection.warnings.filter(
          (w) =>
            w.includes('differs from catalog specification') ||
            w.includes('floor origin') ||
            w.includes('missing min/max bounds'),
        );
        if (scaleWarnings.length > 0) {
          throw new DomainError(
            'UNPROCESSABLE_ENTITY',
            'GLB has unresolved 1:1 scale or floor-origin mismatches.',
            scaleWarnings,
          );
        }
      }

      if (asset.format === 'usdz') {
        const usdz = asset.inspection.usdzMetrics;
        if (!usdz?.hasRootUsd || !usdz.isUncompressed) {
          throw new DomainError(
            'UNPROCESSABLE_ENTITY',
            'USDZ failed root USD scene or uncompressed archive checks.',
          );
        }
      }
    }

    const now = new Date().toISOString();
    const updated: ProductAsset = {
      ...asset,
      storageKey: review.approved ? promotion!.storageKey : asset.storageKey,
      url: review.approved ? '' : asset.url,
      releaseId: review.approved ? (review.releaseId ?? asset.id) : asset.releaseId,
      status: review.approved ? 'ready' : 'deprecated',
      stage: review.approved ? 'ar_ready' : 'blender_optimized',
      isPublic: review.approved,
      reviewedBy: review.reviewedBy,
      reviewedAt: now,
      reviewNotes: review.reviewNotes,
      updatedAt: now,
    };

    const nextAssets = current.assets.map(other => {
      if (other.id === asset.id) return updated;
      if (review.approved && other.variantId === asset.variantId &&
        other.releaseId !== updated.releaseId && isPublicReadyAsset(other)) {
        return { ...other, status: 'deprecated', stage: 'blender_optimized', isPublic: false } as const;
      }
      return other;
    });
    this.store.products[index] = {
      ...current,
      assets: nextAssets,
      updatedAt: now,
    };

    return Promise.resolve(updated);
  }

  async deleteAsset(
    productId: string,
    assetId: string,
  ): Promise<{
    readonly deleted: boolean;
    readonly retiredStorageKey?: string;
    readonly stillReferenced?: boolean;
  }> {
    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) return Promise.resolve({ deleted: false });
    const current = this.store.products[index]!;
    const assetIdx = current.assets.findIndex((a) => a.id === assetId);
    if (assetIdx === -1) {
      return Promise.resolve({ deleted: false });
    }

    const target = current.assets[assetIdx]!;
    const now = new Date().toISOString();
    const nextAssets = [...current.assets];
    nextAssets[assetIdx] = {
      ...target,
      status: 'deprecated',
      isPublic: false,
      stage: 'blender_optimized',
      updatedAt: now,
    };

    this.store.products[index] = {
      ...current,
      assets: nextAssets,
      updatedAt: now,
    };

    const stillReferenced = this.store.products.some((p) =>
      p.assets.some(
        (a) =>
          a.id !== target.id &&
          a.storageKey === target.storageKey &&
          !a.isPublic && (a.status === 'processing' || a.status === 'ready'),
      ),
    );

    return Promise.resolve({
      deleted: true,
      retiredStorageKey: target.storageKey,
      stillReferenced,
    });
  }

  async registerImage(input: RegisterProductImageInput): Promise<ProductImage> {
    const parsed = parseWithSchema(registerProductImageSchema, input);
    if (!parsed.ok) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid image registration payload.',
        parsed.issues,
      );
    }

    const data = parsed.data;
    const index = this.store.products.findIndex((p) => p.id === data.productId);
    if (index === -1) {
      throw new DomainError(
        'NOT_FOUND',
        `Product "${data.productId}" not found.`,
      );
    }
    const current = this.store.products[index]!;
    if (
      data.variantId &&
      !current.variants.some((v) => v.id === data.variantId)
    ) {
      throw new DomainError(
        'UNPROCESSABLE_ENTITY',
        `Variant "${data.variantId}" does not belong to product "${data.productId}".`,
      );
    }

    const image: ProductImage = {
      id: `img-${data.role}-${shortId(8)}`,
      productId: data.productId,
      variantId: data.variantId,
      role: data.role,
      storageKey: data.storageKey,
      url: data.url,
      alt: data.alt,
      width: data.width,
      height: data.height,
      sortOrder: data.sortOrder,
    };

    const baseImages =
      data.role === 'primary'
        ? current.images.map((img) =>
            img.role === 'primary' ? { ...img, role: 'gallery' as const } : img,
          )
        : [...current.images];

    const nextVariants = data.variantId
      ? current.variants.map((v) =>
          v.id === data.variantId
            ? { ...v, imageIds: Array.from(new Set([...v.imageIds, image.id])) }
            : v,
        )
      : current.variants;

    this.store.products[index] = {
      ...current,
      images: [...baseImages, image],
      variants: nextVariants,
      updatedAt: new Date().toISOString(),
    };

    return Promise.resolve(image);
  }

  async updateImage(
    productId: string,
    imageId: string,
    input: UpdateProductImageInput,
  ): Promise<ProductImage | null> {
    const parsed = parseWithSchema(updateProductImageInputSchema, input);
    if (!parsed.ok) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid image update payload.',
        parsed.issues,
      );
    }

    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) return Promise.resolve(null);
    const current = this.store.products[index]!;
    const existing = current.images.find((img) => img.id === imageId);
    if (!existing) return Promise.resolve(null);

    const data = parsed.data;
    if (
      data.variantId !== undefined &&
      data.variantId !== null &&
      !current.variants.some((v) => v.id === data.variantId)
    ) {
      throw new DomainError(
        'UNPROCESSABLE_ENTITY',
        `Variant "${data.variantId}" does not belong to product "${productId}".`,
      );
    }

    if (
      current.status === 'active' &&
      existing.role === 'primary' &&
      data.role !== undefined &&
      data.role !== 'primary'
    ) {
      const hasOtherPrimary = current.images.some(
        (img) => img.id !== imageId && img.role === 'primary',
      );
      if (!hasOtherPrimary) {
        throw new DomainError(
          'CONFLICT',
          'Active products require at least one primary image.',
        );
      }
    }

    const updatedImage: ProductImage = {
      ...existing,
      variantId:
        data.variantId === undefined
          ? existing.variantId
          : (data.variantId ?? undefined),
      role: data.role ?? existing.role,
      alt: data.alt ?? existing.alt,
      sortOrder: data.sortOrder ?? existing.sortOrder,
    };

    const nextImages = current.images.map((img) => {
      if (img.id === imageId) return updatedImage;
      if (data.role === 'primary' && img.role === 'primary') {
        return { ...img, role: 'gallery' as const };
      }
      return img;
    });

    const nextVariants =
      data.variantId !== undefined && data.variantId !== existing.variantId
        ? current.variants.map((v) => {
            let nextIds = v.imageIds.filter((id) => id !== imageId);
            if (data.variantId && v.id === data.variantId) {
              nextIds = Array.from(new Set([...nextIds, imageId]));
            }
            return { ...v, imageIds: nextIds };
          })
        : current.variants;

    this.store.products[index] = {
      ...current,
      images: nextImages,
      variants: nextVariants,
      updatedAt: new Date().toISOString(),
    };

    return Promise.resolve(updatedImage);
  }

  async reorderImages(
    productId: string,
    orderedImageIds: readonly string[],
  ): Promise<readonly ProductImage[]> {
    const parsed = parseWithSchema(reorderImagesInputSchema, { orderedImageIds });
    if (!parsed.ok) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid image order payload.',
        parsed.issues,
      );
    }

    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) {
      throw new DomainError('NOT_FOUND', `Product "${productId}" not found.`);
    }
    const current = this.store.products[index]!;
    if (current.images.length === 0) {
      throw new DomainError(
        'NOT_FOUND',
        `Product "${productId}" has no images to reorder.`,
      );
    }

    const byId = new Map(current.images.map((img) => [img.id, img]));
    const seen = new Set<string>();
    const ordered: ProductImage[] = [];

    for (const id of parsed.data.orderedImageIds) {
      const match = byId.get(id);
      if (!match) {
        throw new DomainError(
          'UNPROCESSABLE_ENTITY',
          `Image "${id}" does not belong to product "${productId}".`,
        );
      }
      if (!seen.has(id)) {
        seen.add(id);
        ordered.push(match);
      }
    }
    for (const img of current.images) {
      if (!seen.has(img.id)) {
        ordered.push(img);
      }
    }

    const renumbered = ordered.map((img, idx) => ({
      ...img,
      sortOrder: idx + 1,
    }));

    this.store.products[index] = {
      ...current,
      images: renumbered,
      updatedAt: new Date().toISOString(),
    };

    return Promise.resolve(renumbered);
  }

  async deleteImage(
    productId: string,
    imageId: string,
  ): Promise<{
    readonly deleted: boolean;
    readonly deletedStorageKey?: string;
    readonly stillReferenced?: boolean;
  }> {
    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) return Promise.resolve({ deleted: false });
    const current = this.store.products[index]!;
    const target = current.images.find((img) => img.id === imageId);
    if (!target) return Promise.resolve({ deleted: false });

    const remaining = current.images.filter((img) => img.id !== imageId);
    if (current.status === 'active') {
      if (remaining.length === 0) {
        throw new DomainError(
          'CONFLICT',
          'Cannot remove the last remaining image of an active product. Upload a replacement or unpublish first.',
        );
      }
      if (
        target.role === 'primary' &&
        !remaining.some((img) => img.role === 'primary')
      ) {
        throw new DomainError(
          'CONFLICT',
          'Cannot remove the sole primary image of an active product. Promote another image to primary or unpublish first.',
        );
      }
    }

    const nextVariants = current.variants.map((v) => ({
      ...v,
      imageIds: v.imageIds.filter((id) => id !== imageId),
    }));

    this.store.products[index] = {
      ...current,
      images: remaining,
      variants: nextVariants,
      updatedAt: new Date().toISOString(),
    };

    const stillReferenced = this.store.products.some((p) =>
      p.images.some((img) => img.storageKey === target.storageKey),
    );

    return Promise.resolve({
      deleted: true,
      deletedStorageKey: target.storageKey,
      stillReferenced,
    });
  }
}

export class SeedCategoryRepository implements CategoryRepository {
  private readonly categories: readonly Category[];

  constructor(
    storeOrCategories: SeedCatalogStore | readonly Category[] = SEED_CATEGORIES,
  ) {
    const list =
      storeOrCategories instanceof SeedCatalogStore
        ? storeOrCategories.categories
        : storeOrCategories;
    this.categories = [...list].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async findAll(): Promise<readonly Category[]> {
    return Promise.resolve(this.categories);
  }

  async findBySlug(slug: string): Promise<Category | null> {
    return Promise.resolve(
      this.categories.find((category) => category.slug === slug) ?? null,
    );
  }
}

function sortProducts(
  items: readonly Product[],
  sortBy: NonNullable<ProductQueryFilter['sortBy']>,
): Product[] {
  const copy = [...items];
  switch (sortBy) {
    case 'price_asc':
      return copy.sort(
        (a, b) => a.priceCents - b.priceCents || a.id.localeCompare(b.id),
      );
    case 'price_desc':
      return copy.sort(
        (a, b) => b.priceCents - a.priceCents || a.id.localeCompare(b.id),
      );
    case 'name_asc':
      return copy.sort(
        (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
      );
    case 'featured':
    default:
      return copy.sort(
        (a, b) =>
          a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
      );
  }
}

export { SEED_CATEGORIES, SEED_PRODUCTS };
