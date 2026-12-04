import { randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import type {
  AdminProductRepository,
  ApproveProductAssetInput,
  AssetFormat,
  CreateProductInput,
  CreateProductVariantInput,
  FinalizeProductAssetInput,
  Product,
  ProductAsset,
  ProductImage,
  ProductStatus,
  ProductVariant,
  RegisterProductAssetInput,
  RegisterProductImageInput,
  ReserveProductAssetInput,
  UpdateProductImageInput,
  UpdateProductInput,
  UpdateProductVariantInput,
} from '@furniture/types';
import {
  approveProductAssetInputSchema,
  assetInspectionReportSchema,
  createProductInputSchema,
  createProductVariantInputSchema,
  DomainError,
  evaluatePublicationReadiness,
  parseWithSchema,
  productDimensionsSchema as productDimensionsSchemaSafe,
  registerProductAssetSchema,
  registerProductImageSchema,
  reorderImagesInputSchema,
  updateProductImageInputSchema,
  updateProductInputSchema,
  updateProductVariantInputSchema,
} from '@furniture/validation';
import { getPrismaClient } from './client';
import {
  auditPrismaProductRecord,
  mapPrismaProductForAdmin,
  type ProductIntegrityFinding,
} from './mappers';

const ADMIN_PRODUCT_INCLUDE = {
  dimensions: true,
  images: { orderBy: { sortOrder: 'asc' as const } },
  assets: { orderBy: [{ version: 'desc' as const }, { createdAt: 'desc' as const }] },
  variants: { orderBy: [{ isDefault: 'desc' as const }, { createdAt: 'asc' as const }] },
} satisfies Prisma.ProductInclude;

function rethrowPrismaError(err: unknown): never {
  if (err instanceof DomainError) {
    throw err;
  }
  const code = (err as { code?: string } | null)?.code;
  if (code === 'P2002') {
    throw new DomainError(
      'CONFLICT',
      'A product, variant, or asset revision with this unique identifier (SKU, slug, or version) already exists.',
    );
  }
  if (code === 'P2003') {
    throw new DomainError(
      'UNPROCESSABLE_ENTITY',
      'Referenced category or variant record does not exist.',
    );
  }
  if (code === 'P2025') {
    throw new DomainError('NOT_FOUND', 'Target record could not be found.');
  }
  throw err;
}

function mapAssetRecord(record: {
  id: string;
  productId: string;
  variantId: string | null;
  format: ProductAsset['format'];
  storageKey: string;
  url: string;
  version: number;
  fileSizeBytes: number;
  status: ProductAsset['status'];
  stage: ProductAsset['stage'];
  isPublic: boolean;
  checksum: string | null;
  inspectionReport: unknown;
  releaseId: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  reviewNotes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ProductAsset {
  const parsedInspection = record.inspectionReport
    ? parseWithSchema(assetInspectionReportSchema, record.inspectionReport)
    : null;

  return {
    id: record.id,
    productId: record.productId,
    variantId: record.variantId ?? undefined,
    format: record.format,
    releaseId: record.releaseId ?? undefined,
    storageKey: record.storageKey,
    url: record.url,
    version: record.version,
    fileSizeBytes: record.fileSizeBytes,
    status: record.status,
    stage: record.stage,
    isPublic: record.isPublic,
    checksum: record.checksum ?? undefined,
    inspection: parsedInspection?.ok ? parsedInspection.data : undefined,
    reviewedBy: record.reviewedBy ?? undefined,
    reviewedAt: record.reviewedAt?.toISOString(),
    reviewNotes: record.reviewNotes ?? undefined,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function mapImageRecord(record: {
  id: string;
  productId: string;
  variantId: string | null;
  role: ProductImage['role'];
  storageKey: string;
  url: string;
  alt: string;
  width: number;
  height: number;
  sortOrder: number;
}): ProductImage {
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

export class PrismaAdminProductRepository implements AdminProductRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient = getPrismaClient()) {
    this.prisma = prisma;
  }

  async listForAdmin(page: number, pageSize: number) {
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.product.count(),
      this.prisma.product.findMany({orderBy: [{createdAt: 'desc'}, {id: 'asc'}], skip: (page-1)*pageSize, take: pageSize,
        select: {id: true, sku: true, name: true, status: true, categoryId: true, currency: true, priceCents: true,
          dimensions: {select: {width: true, height: true, depth: true, unit: true}},
          _count: {select: {images: true}}, assets: {select: {format: true, isPublic: true, status: true, stage: true}}}}),
    ]);
    return {total, items: rows.map(({dimensions, _count, ...row}) => {
      if (!dimensions) throw new Error(`Missing dimensions for ${row.sku}`);
      return {...row, dimensions, photoCount: _count.images};
    })};
  }

  async findAllForAdmin(): Promise<readonly Product[]> {
    const records = await this.prisma.product.findMany({
      include: ADMIN_PRODUCT_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return records.map(mapPrismaProductForAdmin);
  }

  async auditIntegrity(): Promise<readonly ProductIntegrityFinding[]> {
    const records = await this.prisma.product.findMany({
      include: ADMIN_PRODUCT_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return records.map(auditPrismaProductRecord);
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
      throw new DomainError(
        'VALIDATION_ERROR',
        'Invalid create product payload.',
        parsed.issues,
      );
    }

    const data = parsed.data;
    const targetStatus = data.status ?? 'draft';

    try {
      const category = await this.prisma.category.findUnique({
        where: { id: data.categoryId },
      });
      if (!category) {
        throw new DomainError(
          'UNPROCESSABLE_ENTITY',
          `Category "${data.categoryId}" does not exist.`,
        );
      }

      if (targetStatus === 'active') {
        const draftPreview: Product = {
          id: 'pending',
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
              id: 'pending-var',
              productId: 'pending',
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
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const readiness = evaluatePublicationReadiness(draftPreview, {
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
          status: targetStatus,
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
              dimensionsOverride: data.initialVariant.dimensionsOverride
                ? (data.initialVariant.dimensionsOverride as unknown as Prisma.InputJsonValue)
                : undefined,
              imageIds: [],
            },
          },
        },
        include: ADMIN_PRODUCT_INCLUDE,
      });

      return mapPrismaProductForAdmin(created);
    } catch (err) {
      rethrowPrismaError(err);
    }
  }

  async findBySkuForAdmin(sku: string) {
    const row = await this.prisma.product.findFirst({where: {sku: {equals: sku, mode: 'insensitive'}}, include: ADMIN_PRODUCT_INCLUDE});
    return row && mapPrismaProductForAdmin(row);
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

    const data = parsed.data;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.product.findUnique({
          where: { id },
          include: ADMIN_PRODUCT_INCLUDE,
        });
        if (!existing) return null;

        if (data.categoryId) {
          const cat = await tx.category.findUnique({
            where: { id: data.categoryId },
          });
          if (!cat) {
            throw new DomainError(
              'UNPROCESSABLE_ENTITY',
              `Category "${data.categoryId}" does not exist.`,
            );
          }
        }

        const updated = await tx.product.update({
          where: { id },
          data: {
            variants: finish ? {update: {where: {id: finish.id}, data: {
              name: finish.name, material: finish.material, finish: finish.finish, colorHex: finish.colorHex,
              priceCents: finish.priceCents, currency: finish.currency,
              dimensionsOverride: finish.dimensionsOverride as Prisma.InputJsonValue | undefined,
            }}} : undefined,
            sku: data.sku,
            slug: data.slug,
            name: data.name,
            subtitle: data.subtitle,
            description: data.description,
            categoryId: data.categoryId,
            priceCents: data.priceCents,
            currency: data.currency,
            metadata: data.metadata
              ? (data.metadata as unknown as Prisma.InputJsonValue)
              : undefined,
            dimensions: data.dimensions
              ? {
                  upsert: {
                    create: {
                      width: data.dimensions.width,
                      depth: data.dimensions.depth,
                      height: data.dimensions.height,
                      seatHeight: data.dimensions.seatHeight ?? null,
                      unit: data.dimensions.unit,
                      weight: data.dimensions.weight ?? null,
                      weightUnit: data.dimensions.weightUnit ?? null,
                    },
                    update: {
                      width: data.dimensions.width,
                      depth: data.dimensions.depth,
                      height: data.dimensions.height,
                      seatHeight: data.dimensions.seatHeight ?? null,
                      unit: data.dimensions.unit,
                      weight: data.dimensions.weight ?? null,
                      weightUnit: data.dimensions.weightUnit ?? null,
                    },
                  },
                }
              : undefined,
          },
          include: ADMIN_PRODUCT_INCLUDE,
        });

        const mapped = mapPrismaProductForAdmin(updated);
        if (mapped.status === 'active') {
          const readiness = evaluatePublicationReadiness(mapped, {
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

        return mapped;
      });
    } catch (err) {
      rethrowPrismaError(err);
    }
  }

  async updateProductStatus(
    id: string,
    status: ProductStatus,
  ): Promise<Product | null> {
    try {
      const existing = await this.prisma.product.findUnique({
        where: { id },
        include: ADMIN_PRODUCT_INCLUDE,
      });
      if (!existing) {
        return null;
      }

      if (status === 'active') {
        const category = await this.prisma.category.findUnique({
          where: { id: existing.categoryId },
        });
        const currentProduct = mapPrismaProductForAdmin(existing);
        const readiness = evaluatePublicationReadiness(currentProduct, {
          categoryExists: Boolean(category),
        });
        if (!readiness.publishable) {
          throw new DomainError(
            'UNPROCESSABLE_ENTITY',
            'Product is not ready for publication.',
            readiness.issues,
          );
        }
      }

      const updated = await this.prisma.product.update({
        where: { id },
        data: { status },
        include: ADMIN_PRODUCT_INCLUDE,
      });

      return mapPrismaProductForAdmin(updated);
    } catch (err) {
      rethrowPrismaError(err);
    }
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

    const data = parsed.data;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.findUnique({
          where: { id: productId },
          include: { variants: true },
        });
        if (!product) {
          throw new DomainError('NOT_FOUND', `Product "${productId}" not found.`);
        }

        const shouldBeDefault = data.isDefault ?? product.variants.length === 0;
        if (shouldBeDefault) {
          await tx.productVariant.updateMany({
            where: { productId },
            data: { isDefault: false },
          });
        }

        const created = await tx.productVariant.create({
          data: {
            productId,
            sku: data.sku,
            name: data.name,
            material: data.material,
            finish: data.finish,
            colorHex: data.colorHex,
            priceCents: data.priceCents,
            currency: data.currency,
            isDefault: shouldBeDefault,
            dimensionsOverride: data.dimensionsOverride
              ? (data.dimensionsOverride as unknown as Prisma.InputJsonValue)
              : undefined,
            imageIds: [],
          },
        });

        const dimsOverride = created.dimensionsOverride
          ? parseWithSchema(productDimensionsSchemaSafe, created.dimensionsOverride)
          : null;

        return {
          id: created.id,
          productId: created.productId,
          sku: created.sku,
          name: created.name,
          material: created.material,
          finish: created.finish,
          colorHex: created.colorHex,
          priceCents: created.priceCents,
          currency: created.currency,
          isDefault: created.isDefault,
          dimensionsOverride: dimsOverride?.ok ? dimsOverride.data : undefined,
          imageIds: created.imageIds,
        };
      });
    } catch (err) {
      rethrowPrismaError(err);
    }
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
    const data = parsed.data;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const variant = await tx.productVariant.findFirst({
          where: { id: variantId, productId },
        });
        if (!variant) return null;

        if (data.isDefault === false && variant.isDefault) {
          throw new DomainError(
            'CONFLICT',
            'Cannot unset the sole default variant directly; promote another variant to default instead.',
          );
        }

        if (data.isDefault === true) {
          await tx.productVariant.updateMany({
            where: { productId, id: { not: variantId } },
            data: { isDefault: false },
          });
        }

        const updated = await tx.productVariant.update({
          where: { id: variantId },
          data: {
            sku: data.sku,
            name: data.name,
            material: data.material,
            finish: data.finish,
            colorHex: data.colorHex,
            priceCents: data.priceCents,
            currency: data.currency,
            isDefault: data.isDefault,
            dimensionsOverride:
              data.dimensionsOverride === null
                ? Prisma.DbNull
                : data.dimensionsOverride
                  ? (data.dimensionsOverride as unknown as Prisma.InputJsonValue)
                  : undefined,
          },
        });

        const dimsOverride = updated.dimensionsOverride
          ? parseWithSchema(productDimensionsSchemaSafe, updated.dimensionsOverride)
          : null;

        return {
          id: updated.id,
          productId: updated.productId,
          sku: updated.sku,
          name: updated.name,
          material: updated.material,
          finish: updated.finish,
          colorHex: updated.colorHex,
          priceCents: updated.priceCents,
          currency: updated.currency,
          isDefault: updated.isDefault,
          dimensionsOverride: dimsOverride?.ok ? dimsOverride.data : undefined,
          imageIds: updated.imageIds,
        };
      });
    } catch (err) {
      rethrowPrismaError(err);
    }
  }

  async deleteVariant(productId: string, variantId: string): Promise<boolean> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const variants = await tx.productVariant.findMany({
          where: { productId },
        });
        const target = variants.find((v) => v.id === variantId);
        if (!target) return false;

        if (variants.length <= 1) {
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

        // Never let deleted finish media fall into the shared product scope.
        await tx.productAsset.updateMany({
          where: { productId, variantId },
          data: { isPublic: false, status: 'deprecated', stage: 'blender_optimized', releaseId: null },
        });
        await tx.productImage.deleteMany({ where: { productId, variantId } });
        await tx.productVariant.delete({ where: { id: variantId } });
        return true;
      });
    } catch (err) {
      rethrowPrismaError(err);
    }
  }

  async findActiveAssetByChecksum(
    productId: string,
    format: AssetFormat,
    checksum: string,
    variantId?: string,
  ): Promise<ProductAsset | null> {
    const existing = await this.prisma.productAsset.findFirst({
      where: {
        productId,
        format,
        checksum,
        variantId: variantId ?? null,
        status: { in: ['processing', 'ready'] },
        isPublic: false,
      },
      orderBy: { version: 'desc' },
    });
    return existing ? mapAssetRecord(existing) : null;
  }

  async reserveAssetUpload(
    input: ReserveProductAssetInput,
  ): Promise<ProductAsset> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const record = await this.prisma.$transaction(async (tx) => {
          const product = await tx.product.findUnique({
            where: { id: input.productId },
            include: { variants: { select: { id: true } } },
          });
          if (!product) {
            throw new DomainError(
              'NOT_FOUND',
              `Product "${input.productId}" not found.`,
            );
          }

          if (
            input.variantId &&
            !product.variants.some((v) => v.id === input.variantId)
          ) {
            throw new DomainError(
              'UNPROCESSABLE_ENTITY',
              `Variant "${input.variantId}" does not belong to product "${input.productId}".`,
            );
          }

          const latest = await tx.productAsset.findFirst({
            where: { productId: input.productId, format: input.format },
            orderBy: { version: 'desc' },
            select: { version: true },
          });

          const nextVersion = (latest?.version ?? 0) + 1;
          const uniqueSuffix = randomUUID().slice(0, 8);
          const safeSlug =
            product.slug.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') ||
            'piece';
          const storageKey = `${input.storageKeyPrefix}/v${nextVersion}-${uniqueSuffix}/${safeSlug}-v${nextVersion}${input.fileExtension}`;

          return tx.productAsset.create({
            data: {
              productId: input.productId,
              variantId: input.variantId ?? null,
              format: input.format,
              storageKey,
              url: '',
              version: nextVersion,
              fileSizeBytes: input.fileSizeBytes,
              status: 'processing',
              stage: 'blender_optimized',
              isPublic: false,
              checksum: input.checksum,
              inspectionReport: input.inspection
                ? (input.inspection as unknown as Prisma.InputJsonValue)
                : undefined,
            },
          });
        });

        return mapAssetRecord(record);
      } catch (err) {
        const code = (err as { code?: string } | null)?.code;
        if (code === 'P2002' && attempt < 2) {
          continue;
        }
        rethrowPrismaError(err);
      }
    }

    throw new DomainError(
      'CONFLICT',
      'Concurrent asset upload could not reserve a unique revision.',
    );
  }

  async finalizeAssetUpload(
    input: FinalizeProductAssetInput,
  ): Promise<ProductAsset | null> {
    try {
      const existing = await this.prisma.productAsset.findFirst({
        where: { id: input.assetId, productId: input.productId },
      });
      if (!existing) return null;

      const updated = await this.prisma.productAsset.update({
        where: { id: input.assetId },
        data: {
          status: input.status,
          stage: input.stage,
          isPublic: input.isPublic,
          storageKey: input.storageKey ?? existing.storageKey,
          url: input.url ?? existing.url,
          inspectionReport: input.inspection
            ? (input.inspection as unknown as Prisma.InputJsonValue)
            : undefined,
          reviewedBy: input.reviewedBy,
          reviewedAt: input.reviewedAt ? new Date(input.reviewedAt) : undefined,
          reviewNotes: input.reviewNotes,
        },
      });

      return mapAssetRecord(updated);
    } catch (err) {
      rethrowPrismaError(err);
    }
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
    try {
      const record = await this.prisma.$transaction(async (tx) => {
        if (data.variantId) {
          const variant = await tx.productVariant.findFirst({
            where: { id: data.variantId, productId: data.productId },
          });
          if (!variant) {
            throw new DomainError(
              'UNPROCESSABLE_ENTITY',
              `Variant "${data.variantId}" does not belong to product "${data.productId}".`,
            );
          }
        }

        return tx.productAsset.create({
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
            inspectionReport: data.inspection
              ? (data.inspection as unknown as Prisma.InputJsonValue)
              : undefined,
            reviewedBy: data.reviewedBy ?? null,
            reviewedAt: data.reviewedAt ? new Date(data.reviewedAt) : null,
            reviewNotes: data.reviewNotes ?? null,
          },
        });
      });

      return mapAssetRecord(record);
    } catch (err) {
      rethrowPrismaError(err);
    }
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

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Serialize publication for this product across formats and API workers.
        await tx.$queryRaw`SELECT id FROM products WHERE id = ${productId} FOR UPDATE`;
        const asset = await tx.productAsset.findFirst({
          where: { id: assetId, productId },
        });
        if (!asset) return null;

        if (asset.format === 'blender_source') {
          throw new DomainError(
            'UNPROCESSABLE_ENTITY',
            'Private Blender source archives cannot be marked as public AR releases.',
          );
        }

        if (review.approved && asset.isPublic && asset.stage === 'ar_ready') {
          return mapAssetRecord(asset);
        }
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
          const inspection = asset.inspectionReport
            ? parseWithSchema(assetInspectionReportSchema, asset.inspectionReport)
            : null;
          if (!inspection?.ok || !inspection.data.valid) {
            throw new DomainError(
              'UNPROCESSABLE_ENTITY',
              'Asset cannot be approved for AR without a valid persisted inspection report.',
            );
          }

          if (asset.format === 'glb') {
            const metrics = inspection.data.glbMetrics;
            if (!metrics || metrics.meshCount === 0 || !metrics.boundingBox) {
              throw new DomainError(
                'UNPROCESSABLE_ENTITY',
                'GLB lacks scene geometry or bounding box metrics and cannot gain AR approval.',
              );
            }
            const scaleWarnings = inspection.data.warnings.filter(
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
            const usdz = inspection.data.usdzMetrics;
            if (!usdz?.hasRootUsd || !usdz.isUncompressed) {
              throw new DomainError(
                'UNPROCESSABLE_ENTITY',
                'USDZ failed root USD scene or uncompressed archive checks.',
              );
            }
          }
        }

        const result = await tx.productAsset.updateMany({
          where: { id: asset.id, storageKey: asset.storageKey, status: asset.status, isPublic: asset.isPublic },
          data: {
            storageKey: review.approved ? promotion!.storageKey : undefined,
            url: review.approved ? '' : undefined,
            releaseId: review.approved ? (review.releaseId ?? asset.id) : undefined,
            status: review.approved ? 'ready' : 'deprecated',
            stage: review.approved ? 'ar_ready' : 'blender_optimized',
            isPublic: review.approved,
            reviewedBy: review.reviewedBy,
            reviewedAt: new Date(),
            reviewNotes: review.reviewNotes ?? null,
          },
        });

        const updated = await tx.productAsset.findUnique({ where: { id: asset.id } });
        if (!updated) return null;
        if (!result.count && !(review.approved && updated.isPublic && updated.storageKey === promotion?.storageKey)) {
          throw new DomainError('CONFLICT', 'Asset review state changed. Refresh and retry.');
        }
        if (result.count && review.approved) {
          await tx.productAsset.updateMany({
            where: {
              productId,
              variantId: asset.variantId,
              id: { not: asset.id },
              isPublic: true,
              status: 'ready',
              stage: 'ar_ready',
              OR: [{ releaseId: null }, { releaseId: { not: updated.releaseId! } }],
            },
            data: { status: 'deprecated', isPublic: false, stage: 'blender_optimized' },
          });
        }
        return mapAssetRecord(updated);
      });
    } catch (err) {
      rethrowPrismaError(err);
    }
  }

  async deleteAsset(
    productId: string,
    assetId: string,
  ): Promise<{
    readonly deleted: boolean;
    readonly retiredStorageKey?: string;
    readonly stillReferenced?: boolean;
  }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const asset = await tx.productAsset.findFirst({
          where: { id: assetId, productId },
        });
        if (!asset) {
          return { deleted: false };
        }

        // Retire instead of hard-deleting so revision numbers are never reused.
        await tx.productAsset.update({
          where: { id: asset.id },
          data: {
            status: 'deprecated',
            isPublic: false,
            stage: 'blender_optimized',
          },
        });

        const otherRefs = await tx.productAsset.count({
          where: {
            storageKey: asset.storageKey,
            id: { not: asset.id },
            status: { in: ['processing', 'ready'] },
        isPublic: false,
          },
        });

        return {
          deleted: true,
          retiredStorageKey: asset.storageKey,
          stillReferenced: otherRefs > 0,
        };
      });
    } catch (err) {
      rethrowPrismaError(err);
    }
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
    try {
      const record = await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.findUnique({
          where: { id: data.productId },
          include: { variants: true },
        });
        if (!product) {
          throw new DomainError(
            'NOT_FOUND',
            `Product "${data.productId}" not found.`,
          );
        }

        if (
          data.variantId &&
          !product.variants.some((v) => v.id === data.variantId)
        ) {
          throw new DomainError(
            'UNPROCESSABLE_ENTITY',
            `Variant "${data.variantId}" does not belong to product "${data.productId}".`,
          );
        }

        if (data.role === 'primary') {
          await tx.productImage.updateMany({
            where: { productId: data.productId, role: 'primary' },
            data: { role: 'gallery' },
          });
        }

        const created = await tx.productImage.create({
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

        if (data.variantId) {
          const targetVariant = product.variants.find(
            (v) => v.id === data.variantId,
          );
          if (targetVariant) {
            await tx.productVariant.update({
              where: { id: targetVariant.id },
              data: {
                imageIds: Array.from(
                  new Set([...targetVariant.imageIds, created.id]),
                ),
              },
            });
          }
        }

        return created;
      });

      return mapImageRecord(record);
    } catch (err) {
      rethrowPrismaError(err);
    }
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

    const data = parsed.data;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.findUnique({
          where: { id: productId },
          include: { images: true, variants: true },
        });
        if (!product) return null;

        const existing = product.images.find((img) => img.id === imageId);
        if (!existing) return null;

        if (
          data.variantId !== undefined &&
          data.variantId !== null &&
          !product.variants.some((v) => v.id === data.variantId)
        ) {
          throw new DomainError(
            'UNPROCESSABLE_ENTITY',
            `Variant "${data.variantId}" does not belong to product "${productId}".`,
          );
        }

        if (
          product.status === 'active' &&
          existing.role === 'primary' &&
          data.role !== undefined &&
          data.role !== 'primary'
        ) {
          const hasOtherPrimary = product.images.some(
            (img) => img.id !== imageId && img.role === 'primary',
          );
          if (!hasOtherPrimary) {
            throw new DomainError(
              'CONFLICT',
              'Active products require at least one primary image.',
            );
          }
        }

        if (data.role === 'primary') {
          await tx.productImage.updateMany({
            where: {
              productId,
              role: 'primary',
              id: { not: imageId },
            },
            data: { role: 'gallery' },
          });
        }

        if (data.variantId !== undefined && data.variantId !== existing.variantId) {
          if (existing.variantId) {
            const prevVariant = product.variants.find(
              (v) => v.id === existing.variantId,
            );
            if (prevVariant) {
              await tx.productVariant.update({
                where: { id: prevVariant.id },
                data: {
                  imageIds: prevVariant.imageIds.filter((id) => id !== imageId),
                },
              });
            }
          }
          if (data.variantId) {
            const nextVariant = product.variants.find(
              (v) => v.id === data.variantId,
            );
            if (nextVariant) {
              await tx.productVariant.update({
                where: { id: nextVariant.id },
                data: {
                  imageIds: Array.from(
                    new Set([...nextVariant.imageIds, imageId]),
                  ),
                },
              });
            }
          }
        }

        const updated = await tx.productImage.update({
          where: { id: imageId },
          data: {
            variantId: data.variantId === undefined ? undefined : data.variantId,
            role: data.role,
            alt: data.alt,
            sortOrder: data.sortOrder,
          },
        });

        return mapImageRecord(updated);
      });
    } catch (err) {
      rethrowPrismaError(err);
    }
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

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existingImages = await tx.productImage.findMany({
          where: { productId },
          orderBy: { sortOrder: 'asc' },
        });
        if (existingImages.length === 0) {
          throw new DomainError(
            'NOT_FOUND',
            `Product "${productId}" has no images to reorder.`,
          );
        }

        const byId = new Map(existingImages.map((img) => [img.id, img]));
        const seen = new Set<string>();
        const ordered: typeof existingImages = [];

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
        for (const img of existingImages) {
          if (!seen.has(img.id)) {
            ordered.push(img);
          }
        }

        const results: ProductImage[] = [];
        for (let idx = 0; idx < ordered.length; idx++) {
          const img = ordered[idx]!;
          const updated = await tx.productImage.update({
            where: { id: img.id },
            data: { sortOrder: idx + 1 },
          });
          results.push(mapImageRecord(updated));
        }
        return results;
      });
    } catch (err) {
      rethrowPrismaError(err);
    }
  }

  async deleteImage(
    productId: string,
    imageId: string,
  ): Promise<{
    readonly deleted: boolean;
    readonly deletedStorageKey?: string;
    readonly stillReferenced?: boolean;
  }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.findUnique({
          where: { id: productId },
          include: { images: true, variants: true },
        });
        if (!product) {
          return { deleted: false };
        }

        const target = product.images.find((img) => img.id === imageId);
        if (!target) {
          return { deleted: false };
        }

        if (product.status === 'active') {
          const remaining = product.images.filter((img) => img.id !== imageId);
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

        await tx.productImage.delete({ where: { id: imageId } });

        for (const variant of product.variants) {
          if (variant.imageIds.includes(imageId)) {
            await tx.productVariant.update({
              where: { id: variant.id },
              data: {
                imageIds: variant.imageIds.filter((id) => id !== imageId),
              },
            });
          }
        }

        const otherRefs = await tx.productImage.count({
          where: { storageKey: target.storageKey },
        });

        return {
          deleted: true,
          deletedStorageKey: target.storageKey,
          stillReferenced: otherRefs > 0,
        };
      });
    } catch (err) {
      rethrowPrismaError(err);
    }
  }
}
