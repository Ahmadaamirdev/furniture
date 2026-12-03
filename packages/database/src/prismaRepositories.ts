import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  Category,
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
import { mapPrismaCategory, mapPrismaProductToStorefront } from './mappers';

const STOREFRONT_PRODUCT_INCLUDE = {
  dimensions: true,
  images: { orderBy: { sortOrder: 'asc' as const } },
  assets: {
    where: {
      isPublic: true,
      format: { not: 'blender_source' as const },
    },
  },
  variants: true,
} satisfies Prisma.ProductInclude;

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
  ): Promise<PaginatedResult<StorefrontProduct>> {
    const parsedFilter = parseWithSchema(productQueryFilterSchema, filter);
    if (!parsedFilter.ok) {
      throw new Error(
        `Invalid product filter: ${parsedFilter.issues.join('; ')}`,
      );
    }

    const active = parsedFilter.data;
    const where: Prisma.ProductWhereInput = {
      status: active.status ?? 'active',
    };

    if (active.categorySlug && active.categorySlug !== 'all') {
      where.category = { slug: active.categorySlug };
    }

    if (active.search) {
      where.OR = [
        { name: { contains: active.search, mode: 'insensitive' } },
        { subtitle: { contains: active.search, mode: 'insensitive' } },
        { sku: { contains: active.search, mode: 'insensitive' } },
      ];
    }

    if (active.arOnly) {
      where.assets = {
        some: {
          isPublic: true,
          format: 'glb',
          status: 'ready',
        },
      };
    }

    const safePage = Math.max(1, pagination.page);
    const safePageSize = Math.max(1, pagination.pageSize);
    const skip = (safePage - 1) * safePageSize;

    const [total, records] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: STOREFRONT_PRODUCT_INCLUDE,
        orderBy: toOrderBy(active.sortBy),
        skip,
        take: safePageSize,
      }),
    ]);

    return {
      items: records.map(mapPrismaProductToStorefront),
      total,
      page: safePage,
      pageSize: safePageSize,
      totalPages: Math.max(1, Math.ceil(total / safePageSize)),
    };
  }

  async findBySlug(slug: string): Promise<StorefrontProduct | null> {
    const record = await this.prisma.product.findFirst({
      where: { slug, status: 'active' },
      include: STOREFRONT_PRODUCT_INCLUDE,
    });

    return record ? mapPrismaProductToStorefront(record) : null;
  }

  async findById(id: string): Promise<StorefrontProduct | null> {
    const record = await this.prisma.product.findFirst({
      where: { id, status: 'active' },
      include: STOREFRONT_PRODUCT_INCLUDE,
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
): Prisma.ProductOrderByWithRelationInput {
  switch (sortBy) {
    case 'price_asc':
      return { priceCents: 'asc' };
    case 'price_desc':
      return { priceCents: 'desc' };
    case 'name_asc':
      return { name: 'asc' };
    case 'featured':
    default:
      return { createdAt: 'asc' };
  }
}
