import { Prisma, type PrismaClient } from '@prisma/client';
import type {
  Category,
  CatalogueCard,
  CategoryRepository,
  PaginatedResult,
  PaginationParams,
  ProductQueryFilter,
  ProductRepository,
  StorefrontProduct,
} from '@furniture/types';
import { parseWithSchema, productQueryFilterSchema } from '@furniture/validation';
import { CATALOGUE_DEFAULTS } from '@furniture/config';
import { getPrismaClient } from './client';
import { LEGACY_MISMATCHED_ASSETS } from './legacyAssetMismatches';
import { mapPrismaCategory, mapPrismaProductToStorefront } from './mappers';

const PUBLIC_READY_ASSET = {
  isPublic: true,
  status: 'ready',
  stage: 'ar_ready',
  NOT: LEGACY_MISMATCHED_ASSETS.map(({ productId, storageKey }) => ({ productId, storageKey })),
} satisfies Prisma.ProductAssetWhereInput;

const STOREFRONT_PRODUCT_INCLUDE = {
  dimensions: true,
  images: { orderBy: { sortOrder: 'asc' as const } },
  assets: {
    where: { ...PUBLIC_READY_ASSET, format: { not: 'blender_source' as const } },
    orderBy: [{ version: 'desc' as const }, { updatedAt: 'desc' as const }],
  },
  variants: { orderBy: { isDefault: 'desc' as const } },
} satisfies Prisma.ProductInclude;

const LEGACY_REVIEW_COLUMNS = {
  inspectionReport: true,
  releaseId: true,
  reviewedBy: true,
  reviewedAt: true,
  reviewNotes: true,
} as const satisfies Prisma.ProductAssetOmit;

function isMissingAssetColumn(error: unknown, columns: object): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2022') return false;
  const column = error.meta?.column;
  if (typeof column !== 'string') return false;

  // Prisma qualifies relation filters with a generated alias such as t0.
  const matched = /^(?:product_assets|t\d+)\.(\w+)$/.exec(column);
  return Boolean(matched?.[1] && Object.hasOwn(columns, matched[1]));
}

export class PrismaProductRepository implements ProductRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient = getPrismaClient()) {
    this.prisma = prisma;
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

    const active = parsedFilter.data;
    const where: Prisma.ProductWhereInput = {
      status: 'active',
    };

    if (active.categorySlug && active.categorySlug !== 'all') {
      where.category = { slug: active.categorySlug };
    }

    if (active.search) {
      where.OR = [
        { name: { contains: active.search, mode: 'insensitive' } },
        { subtitle: { contains: active.search, mode: 'insensitive' } },
        { sku: { contains: active.search, mode: 'insensitive' } },
        {
          variants: {
            some: {
              OR: [
                { material: { contains: active.search, mode: 'insensitive' } },
                { finish: { contains: active.search, mode: 'insensitive' } },
                { sku: { contains: active.search, mode: 'insensitive' } },
              ],
            },
          },
        },
      ];
    }

    if (active.arOnly) {
      where.assets = {
        some: {
          ...PUBLIC_READY_ASSET,
          format: { in: ['glb', 'usdz'] },
          releaseId: { not: null },
        },
      };
    }

    const safePage = Math.max(1, pagination.page);
    const safePageSize = Math.max(1, Math.min(100, pagination.pageSize));
    const skip = (safePage - 1) * safePageSize;

    const [total, records] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        select: {
          id: true, slug: true, name: true, subtitle: true, categoryId: true, priceCents: true, currency: true,
          dimensions: {select: {width: true, height: true, depth: true, unit: true}},
          images: {orderBy: [{sortOrder: 'asc'}, {id: 'asc'}], select: {
            id: true, productId: true, variantId: true, role: true, storageKey: true, url: true, alt: true,
            width: true, height: true, sortOrder: true,
          }},
          _count: {select: {assets: {where: {...PUBLIC_READY_ASSET, format: 'glb'}}}},
        },
        orderBy: toOrderBy(active.sortBy),
        skip,
        take: safePageSize,
      }),
    ]).catch((error: unknown) => {
      // A database without release IDs cannot contain an eligible AR release.
      if (active.arOnly && isMissingAssetColumn(error, { releaseId: true })) {
        return [0, []] as const;
      }
      throw error;
    });

    return {
      items: records.map(({images, _count, dimensions, ...card}) => {
        if (!dimensions) throw new Error(`Missing dimensions for ${card.slug}`);
        const photo = images.find(i => i.role === 'primary') ?? images.find(i => i.role === 'thumbnail') ?? images[0];
        return {...card, dimensions, hasModel: _count.assets > 0, thumbnail: photo && {...photo, variantId: photo.variantId ?? undefined}};
      }),
      total,
      page: safePage,
      pageSize: safePageSize,
      totalPages: Math.max(1, Math.ceil(total / safePageSize)),
    };
  }

  async findBySlug(slug: string): Promise<StorefrontProduct | null> {
    return this.findPublishedProduct({ slug });
  }

  async findById(id: string): Promise<StorefrontProduct | null> {
    return this.findPublishedProduct({ id });
  }

  private async findPublishedProduct(identity: { slug: string } | { id: string }) {
    const where = { ...identity, status: 'active' as const };
    const record = await this.prisma.product.findFirst({
      where,
      include: STOREFRONT_PRODUCT_INCLUDE,
    }).catch((error: unknown) => {
      if (!isMissingAssetColumn(error, LEGACY_REVIEW_COLUMNS)) throw error;

      // Older catalogs still have public photography and preview assets.
      // Release identity remains absent until it is reviewed and persisted.
      return this.prisma.product.findFirst({
        where,
        include: {
          ...STOREFRONT_PRODUCT_INCLUDE,
          assets: { ...STOREFRONT_PRODUCT_INCLUDE.assets, omit: LEGACY_REVIEW_COLUMNS },
        },
      });
    });

    return record ? mapPrismaProductToStorefront(record) : null;
  }
}

export class PrismaCategoryRepository implements CategoryRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient = getPrismaClient()) {
    this.prisma = prisma;
  }

  async findAll(): Promise<readonly Category[]> {
    const records = await this.prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    return records.map(mapPrismaCategory);
  }

  async findBySlug(slug: string): Promise<Category | null> {
    const record = await this.prisma.category.findUnique({ where: { slug } });
    return record ? mapPrismaCategory(record) : null;
  }
}

function toOrderBy(
  sortBy: ProductQueryFilter['sortBy'],
): Prisma.ProductOrderByWithRelationInput[] {
  switch (sortBy) {
    case 'price_asc':
      return [{ priceCents: 'asc' }, { id: 'asc' }];
    case 'price_desc':
      return [{ priceCents: 'desc' }, { id: 'asc' }];
    case 'name_asc':
      return [{ name: 'asc' }, { id: 'asc' }];
    case 'featured':
    default:
      return [{ createdAt: 'asc' }, { id: 'asc' }];
  }
}
