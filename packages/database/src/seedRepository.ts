import type {
  AdminProductRepository,
  Category,
  CategoryRepository,
  CreateProductInput,
  PaginatedResult,
  PaginationParams,
  Product,
  ProductAsset,
  ProductImage,
  ProductQueryFilter,
  ProductRepository,
  ProductStatus,
  PublicProductAsset,
  RegisterProductAssetInput,
  RegisterProductImageInput,
  StorefrontProduct,
} from '@furniture/types';
import {
  createProductInputSchema,
  parseWithSchema,
  productQueryFilterSchema,
  registerProductAssetSchema,
  registerProductImageSchema,
  storefrontProductSchema,
} from '@furniture/validation';
import { CATALOGUE_DEFAULTS } from '@furniture/config';
import { SEED_CATEGORIES, SEED_PRODUCTS } from './seedData';

function isPublicAsset(
  asset: Product['assets'][number],
): asset is PublicProductAsset {
  return asset.isPublic && asset.format !== 'blender_source';
}

export function projectToStorefrontProduct(product: Product): StorefrontProduct {
  const projected: StorefrontProduct = {
    ...product,
    assets: product.assets.filter(isPublicAsset),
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
 * Admin Studio mutations (`createProduct`, `registerAsset`, `updateProductStatus`)
 * are immediately visible to Storefront queries in the same API process.
 */
export class SeedCatalogStore {
  readonly products: Product[];
  readonly categories: readonly Category[];

  constructor(
    products: readonly Product[] = SEED_PRODUCTS,
    categories: readonly Category[] = SEED_CATEGORIES,
  ) {
    this.products = products.map((product) => ({ ...product }));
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
  ): Promise<PaginatedResult<StorefrontProduct>> {
    const parsedFilter = parseWithSchema(productQueryFilterSchema, filter);
    if (!parsedFilter.ok) {
      throw new Error(
        `Invalid product filter: ${parsedFilter.issues.join('; ')}`,
      );
    }

    const activeFilter = parsedFilter.data;
    const statusTarget = activeFilter.status ?? 'active';

    let results = this.store.products
      .filter((product) => product.status === statusTarget)
      .map(projectToStorefrontProduct);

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
          product.metadata.materials.some((m) => m.toLowerCase().includes(q)),
      );
    }

    if (activeFilter.arOnly) {
      results = results.filter((product) =>
        product.assets.some(
          (asset) => asset.format === 'glb' && asset.status === 'ready',
        ),
      );
    }

    results = sortProducts(results, activeFilter.sortBy ?? 'featured');

    const safePage = Math.max(1, pagination.page);
    const safePageSize = Math.max(1, pagination.pageSize);
    const total = results.length;
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const start = (safePage - 1) * safePageSize;

    return Promise.resolve({
      items: results.slice(start, start + safePageSize),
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

  async findAllForAdmin(): Promise<readonly Product[]> {
    return Promise.resolve([...this.store.products]);
  }

  async findByIdForAdmin(id: string): Promise<Product | null> {
    return Promise.resolve(
      this.store.products.find((product) => product.id === id) ?? null,
    );
  }

  async createProduct(input: CreateProductInput): Promise<Product> {
    const parsed = parseWithSchema(createProductInputSchema, input);
    if (!parsed.ok) {
      throw new Error(
        `Invalid create product payload: ${parsed.issues.join('; ')}`,
      );
    }

    const data = parsed.data;
    if (
      this.store.products.some(
        (item) => item.slug === data.slug || item.sku === data.sku,
      )
    ) {
      throw new Error(
        `A product with SKU "${data.sku}" or slug "${data.slug}" already exists.`,
      );
    }

    const now = new Date().toISOString();
    const productId = `prod-${data.slug}-${Date.now()}`;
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
      status: data.status ?? 'draft',
      dimensions: data.dimensions,
      images: [],
      assets: [],
      variants: [
        {
          id: `var-${Date.now()}`,
          productId,
          sku: data.initialVariant.sku,
          name: data.initialVariant.name,
          material: data.initialVariant.material,
          finish: data.initialVariant.finish,
          colorHex: data.initialVariant.colorHex,
          priceCents: data.initialVariant.priceCents,
          currency: data.initialVariant.currency,
          isDefault: true,
          imageIds: [],
        },
      ],
      metadata: data.metadata,
      createdAt: now,
      updatedAt: now,
    };

    this.store.products.unshift(created);
    return Promise.resolve(created);
  }

  async updateProductStatus(
    id: string,
    status: ProductStatus,
  ): Promise<Product | null> {
    const index = this.store.products.findIndex((p) => p.id === id);
    if (index === -1) {
      return Promise.resolve(null);
    }

    const current = this.store.products[index];
    if (!current) {
      return Promise.resolve(null);
    }

    const updated: Product = {
      ...current,
      status,
      updatedAt: new Date().toISOString(),
    };
    this.store.products[index] = updated;
    return Promise.resolve(updated);
  }

  async registerAsset(input: RegisterProductAssetInput): Promise<ProductAsset> {
    const parsed = parseWithSchema(registerProductAssetSchema, input);
    if (!parsed.ok) {
      throw new Error(
        `Invalid asset registration payload: ${parsed.issues.join('; ')}`,
      );
    }

    const data = parsed.data;
    const index = this.store.products.findIndex((p) => p.id === data.productId);
    if (index === -1) {
      throw new Error(`Product "${data.productId}" not found.`);
    }

    const current = this.store.products[index];
    if (!current) {
      throw new Error(`Product "${data.productId}" not found.`);
    }

    const now = new Date().toISOString();
    const asset: ProductAsset = {
      id: `asset-${data.format}-${Date.now()}`,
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

  async deleteAsset(productId: string, assetId: string): Promise<boolean> {
    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) return Promise.resolve(false);
    const current = this.store.products[index];
    if (!current) return Promise.resolve(false);
    const nextAssets = current.assets.filter((a) => a.id !== assetId);
    if (nextAssets.length === current.assets.length) {
      return Promise.resolve(false);
    }
    this.store.products[index] = {
      ...current,
      assets: nextAssets,
      updatedAt: new Date().toISOString(),
    };
    return Promise.resolve(true);
  }

  async registerImage(input: RegisterProductImageInput): Promise<ProductImage> {
    const parsed = parseWithSchema(registerProductImageSchema, input);
    if (!parsed.ok) {
      throw new Error(
        `Invalid image registration payload: ${parsed.issues.join('; ')}`,
      );
    }

    const data = parsed.data;
    const index = this.store.products.findIndex((p) => p.id === data.productId);
    if (index === -1) {
      throw new Error(`Product "${data.productId}" not found.`);
    }
    const current = this.store.products[index];
    if (!current) {
      throw new Error(`Product "${data.productId}" not found.`);
    }

    const image: ProductImage = {
      id: `img-${data.role}-${Date.now()}`,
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

    this.store.products[index] = {
      ...current,
      images: [...current.images, image],
      updatedAt: new Date().toISOString(),
    };

    return Promise.resolve(image);
  }

  async deleteImage(productId: string, imageId: string): Promise<boolean> {
    const index = this.store.products.findIndex((p) => p.id === productId);
    if (index === -1) return Promise.resolve(false);
    const current = this.store.products[index];
    if (!current) return Promise.resolve(false);
    const nextImages = current.images.filter((img) => img.id !== imageId);
    if (nextImages.length === current.images.length) {
      return Promise.resolve(false);
    }
    this.store.products[index] = {
      ...current,
      images: nextImages,
      updatedAt: new Date().toISOString(),
    };
    return Promise.resolve(true);
  }
}

export class SeedCategoryRepository implements CategoryRepository {
  private readonly categories: readonly Category[];

  constructor(storeOrCategories: SeedCatalogStore | readonly Category[] = SEED_CATEGORIES) {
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
  items: readonly StorefrontProduct[],
  sortBy: NonNullable<ProductQueryFilter['sortBy']>,
): StorefrontProduct[] {
  const copy = [...items];
  switch (sortBy) {
    case 'price_asc':
      return copy.sort((a, b) => a.priceCents - b.priceCents);
    case 'price_desc':
      return copy.sort((a, b) => b.priceCents - a.priceCents);
    case 'name_asc':
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case 'featured':
    default:
      return copy;
  }
}

export { SEED_CATEGORIES, SEED_PRODUCTS };
