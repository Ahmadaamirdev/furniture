import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  AdminProductRepository,
  CreateProductInput,
  Product,
  ProductAsset,
  ProductImage,
  ProductStatus,
  RegisterProductAssetInput,
  RegisterProductImageInput,
} from '@furniture/types';
import {
  createProductInputSchema,
  parseWithSchema,
  registerProductAssetSchema,
  registerProductImageSchema,
} from '@furniture/validation';
import { getPrismaClient } from './client';
import { mapPrismaProductForAdmin } from './mappers';

const ADMIN_PRODUCT_INCLUDE = {
  dimensions: true,
  images: { orderBy: { sortOrder: 'asc' as const } },
  assets: { orderBy: { createdAt: 'desc' as const } },
  variants: true,
} satisfies Prisma.ProductInclude;

export class PrismaAdminProductRepository implements AdminProductRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient = getPrismaClient()) {
    this.prisma = prisma;
  }

  async findAllForAdmin(): Promise<readonly Product[]> {
    const records = await this.prisma.product.findMany({
      include: ADMIN_PRODUCT_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return records.map(mapPrismaProductForAdmin);
  }

  async findByIdForAdmin(id: string): Promise<Product | null> {
    const record = await this.prisma.product.findUnique({
      where: { id },
      include: ADMIN_PRODUCT_INCLUDE,
    });
    return record ? mapPrismaProductForAdmin(record) : null;
  }

  async createProduct(input: CreateProductInput): Promise<Product> {
    const parsed = parseWithSchema(createProductInputSchema, input);
    if (!parsed.ok) {
      throw new Error(
        `Invalid create product payload: ${parsed.issues.join('; ')}`,
      );
    }

    const data = parsed.data;
    const created = await this.prisma.product.create({
      data: {
        sku: data.sku,
        slug: data.slug,
        name: data.name,
        subtitle: data.subtitle,
        description: data.description,
        categoryId: data.categoryId,
        priceCents: data.priceCents,
        currency: data.currency,
        status: data.status ?? 'draft',
        metadata: data.metadata,
        dimensions: {
          create: {
            width: data.dimensions.width,
            depth: data.dimensions.depth,
            height: data.dimensions.height,
            seatHeight: data.dimensions.seatHeight ?? null,
            unit: data.dimensions.unit,
            weight: data.dimensions.weight ?? null,
            weightUnit: data.dimensions.weightUnit ?? null,
          },
        },
        variants: {
          create: {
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
        },
      },
      include: ADMIN_PRODUCT_INCLUDE,
    });

    return mapPrismaProductForAdmin(created);
  }

  async updateProductStatus(
    id: string,
    status: ProductStatus,
  ): Promise<Product | null> {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return null;
    }

    const updated = await this.prisma.product.update({
      where: { id },
      data: { status },
      include: ADMIN_PRODUCT_INCLUDE,
    });

    return mapPrismaProductForAdmin(updated);
  }

  async registerAsset(input: RegisterProductAssetInput): Promise<ProductAsset> {
    const parsed = parseWithSchema(registerProductAssetSchema, input);
    if (!parsed.ok) {
      throw new Error(
        `Invalid asset registration payload: ${parsed.issues.join('; ')}`,
      );
    }

    const data = parsed.data;
    const record = await this.prisma.productAsset.create({
      data: {
        productId: data.productId,
        variantId: data.variantId ?? null,
        format: data.format,
        storageKey: data.storageKey,
        url: data.url,
        version: data.version,
        fileSizeBytes: data.fileSizeBytes,
        status: data.status,
        stage: data.stage,
        isPublic: data.isPublic,
        checksum: data.checksum ?? null,
      },
    });

    return {
      id: record.id,
      productId: record.productId,
      variantId: record.variantId ?? undefined,
      format: record.format,
      storageKey: record.storageKey,
      url: record.url,
      version: record.version,
      fileSizeBytes: record.fileSizeBytes,
      status: record.status,
      stage: record.stage,
      isPublic: record.isPublic,
      checksum: record.checksum ?? undefined,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  async deleteAsset(productId: string, assetId: string): Promise<boolean> {
    const deleted = await this.prisma.productAsset.deleteMany({
      where: { id: assetId, productId },
    });
    return deleted.count > 0;
  }

  async registerImage(input: RegisterProductImageInput): Promise<ProductImage> {
    const parsed = parseWithSchema(registerProductImageSchema, input);
    if (!parsed.ok) {
      throw new Error(
        `Invalid image registration payload: ${parsed.issues.join('; ')}`,
      );
    }

    const data = parsed.data;
    const record = await this.prisma.productImage.create({
      data: {
        productId: data.productId,
        variantId: data.variantId ?? null,
        role: data.role,
        storageKey: data.storageKey,
        url: data.url,
        alt: data.alt,
        width: data.width,
        height: data.height,
        sortOrder: data.sortOrder,
      },
    });

    return {
      id: record.id,
      productId: record.productId,
      variantId: record.variantId ?? undefined,
      role: record.role,
      storageKey: record.storageKey,
      url: record.url,
      alt: record.alt,
      width: record.width,
      height: record.height,
      sortOrder: record.sortOrder,
    };
  }

  async deleteImage(productId: string, imageId: string): Promise<boolean> {
    const deleted = await this.prisma.productImage.deleteMany({
      where: { id: imageId, productId },
    });
    return deleted.count > 0;
  }
}
