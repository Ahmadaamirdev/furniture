import type { Prisma } from '@prisma/client';
import type { Category, Product, StorefrontProduct } from '@furniture/types';
import {
  parseWithSchema,
  productDimensionsSchema,
  productMetadataSchema,
  productSchema,
  storefrontProductSchema,
} from '@furniture/validation';

export type PrismaProductWithRelations = Prisma.ProductGetPayload<{
  include: {
    dimensions: true;
    images: true;
    assets: true;
    variants: true;
  };
}>;

export type PrismaCategoryRecord = Prisma.CategoryGetPayload<object>;

export function mapPrismaCategory(record: PrismaCategoryRecord): Category {
  return {
    id: record.id,
    slug: record.slug,
    name: record.name,
    description: record.description,
    sortOrder: record.sortOrder,
    parentId: record.parentId ?? undefined,
  };
}

/**
 * Projects a PostgreSQL/Prisma product record into a validated `StorefrontProduct`.
 * Private `blender_source` assets and `isPublic: false` entries must already be
 * filtered at the query level and are additionally enforced by `storefrontProductSchema`.
 */
export function mapPrismaProductToStorefront(
  record: PrismaProductWithRelations,
): StorefrontProduct {
  if (!record.dimensions) {
    throw new Error(
      `Product "${record.slug}" is missing its ProductDimension record.`,
    );
  }

  const parsedMetadata = parseWithSchema(productMetadataSchema, record.metadata);
  if (!parsedMetadata.ok) {
    throw new Error(
      `Invalid metadata on product "${record.slug}": ${parsedMetadata.issues.join('; ')}`,
    );
  }

  const candidate = {
    id: record.id,
    sku: record.sku,
    slug: record.slug,
    name: record.name,
    subtitle: record.subtitle,
    description: record.description,
    categoryId: record.categoryId,
    priceCents: record.priceCents,
    currency: record.currency,
    status: record.status,
    dimensions: {
      width: record.dimensions.width,
      depth: record.dimensions.depth,
      height: record.dimensions.height,
      seatHeight: record.dimensions.seatHeight ?? undefined,
      unit: record.dimensions.unit,
      weight: record.dimensions.weight ?? undefined,
      weightUnit: record.dimensions.weightUnit ?? undefined,
    },
    images: record.images
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((img) => ({
        id: img.id,
        productId: img.productId,
        variantId: img.variantId ?? undefined,
        role: img.role,
        storageKey: img.storageKey,
        url: img.url,
        alt: img.alt,
        width: img.width,
        height: img.height,
        sortOrder: img.sortOrder,
      })),
    assets: record.assets
      .filter((asset) => asset.isPublic && asset.format !== 'blender_source')
      .map((asset) => ({
        id: asset.id,
        productId: asset.productId,
        variantId: asset.variantId ?? undefined,
        format: asset.format,
        storageKey: asset.storageKey,
        url: asset.url,
        version: asset.version,
        fileSizeBytes: asset.fileSizeBytes,
        status: asset.status,
        stage: asset.stage,
        isPublic: true as const,
        checksum: asset.checksum ?? undefined,
        createdAt: asset.createdAt.toISOString(),
        updatedAt: asset.updatedAt.toISOString(),
      })),
    variants: record.variants.map((variant) => {
      const dimsOverride = variant.dimensionsOverride
        ? parseWithSchema(productDimensionsSchema, variant.dimensionsOverride)
        : null;

      return {
        id: variant.id,
        productId: variant.productId,
        sku: variant.sku,
        name: variant.name,
        material: variant.material,
        finish: variant.finish,
        colorHex: variant.colorHex,
        priceCents: variant.priceCents,
        currency: variant.currency,
        isDefault: variant.isDefault,
        dimensionsOverride: dimsOverride?.ok ? dimsOverride.data : undefined,
        imageIds: variant.imageIds,
      };
    }),
    metadata: parsedMetadata.data,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };

  const validated = parseWithSchema(storefrontProductSchema, candidate);
  if (!validated.ok) {
    throw new Error(
      `Storefront mapping failed for "${record.slug}": ${validated.issues.join('; ')}`,
    );
  }

  return validated.data;
}

/**
 * Projects a full PostgreSQL/Prisma product record for internal Studio/Admin workflows.
 * Retains draft/archived records and `blender_source` archive metadata.
 */
export function mapPrismaProductForAdmin(
  record: PrismaProductWithRelations,
): Product {
  if (!record.dimensions) {
    throw new Error(
      `Product "${record.slug}" is missing its ProductDimension record.`,
    );
  }

  const parsedMetadata = parseWithSchema(productMetadataSchema, record.metadata);
  if (!parsedMetadata.ok) {
    throw new Error(
      `Invalid metadata on product "${record.slug}": ${parsedMetadata.issues.join('; ')}`,
    );
  }

  const candidate = {
    id: record.id,
    sku: record.sku,
    slug: record.slug,
    name: record.name,
    subtitle: record.subtitle,
    description: record.description,
    categoryId: record.categoryId,
    priceCents: record.priceCents,
    currency: record.currency,
    status: record.status,
    dimensions: {
      width: record.dimensions.width,
      depth: record.dimensions.depth,
      height: record.dimensions.height,
      seatHeight: record.dimensions.seatHeight ?? undefined,
      unit: record.dimensions.unit,
      weight: record.dimensions.weight ?? undefined,
      weightUnit: record.dimensions.weightUnit ?? undefined,
    },
    images: record.images
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((img) => ({
        id: img.id,
        productId: img.productId,
        variantId: img.variantId ?? undefined,
        role: img.role,
        storageKey: img.storageKey,
        url: img.url,
        alt: img.alt,
        width: img.width,
        height: img.height,
        sortOrder: img.sortOrder,
      })),
    assets: record.assets.map((asset) => ({
      id: asset.id,
      productId: asset.productId,
      variantId: asset.variantId ?? undefined,
      format: asset.format,
      storageKey: asset.storageKey,
      url: asset.url,
      version: asset.version,
      fileSizeBytes: asset.fileSizeBytes,
      status: asset.status,
      stage: asset.stage,
      isPublic: asset.isPublic,
      checksum: asset.checksum ?? undefined,
      createdAt: asset.createdAt.toISOString(),
      updatedAt: asset.updatedAt.toISOString(),
    })),
    variants: record.variants.map((variant) => {
      const dimsOverride = variant.dimensionsOverride
        ? parseWithSchema(productDimensionsSchema, variant.dimensionsOverride)
        : null;

      return {
        id: variant.id,
        productId: variant.productId,
        sku: variant.sku,
        name: variant.name,
        material: variant.material,
        finish: variant.finish,
        colorHex: variant.colorHex,
        priceCents: variant.priceCents,
        currency: variant.currency,
        isDefault: variant.isDefault,
        dimensionsOverride: dimsOverride?.ok ? dimsOverride.data : undefined,
        imageIds: variant.imageIds,
      };
    }),
    metadata: parsedMetadata.data,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };

  const validated = parseWithSchema(productSchema, candidate);
  if (!validated.ok) {
    throw new Error(
      `Admin product mapping failed for "${record.slug}": ${validated.issues.join('; ')}`,
    );
  }

  return validated.data;
}
