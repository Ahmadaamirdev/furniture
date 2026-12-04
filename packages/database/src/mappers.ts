import type { Prisma } from '@prisma/client';
import type { Category, Product, StorefrontProduct } from '@furniture/types';
import {
  assetInspectionReportSchema,
  evaluatePublicationReadiness,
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

type AssetReviewFields = 'inspectionReport' | 'releaseId' | 'reviewedBy' | 'reviewedAt' | 'reviewNotes';
type AssetRecord = PrismaProductWithRelations['assets'][number];
type StorefrontProductRecord = Omit<PrismaProductWithRelations, 'assets'> & {
  assets: (Omit<AssetRecord, AssetReviewFields> & Partial<Pick<AssetRecord, AssetReviewFields>>)[];
};

export type PrismaCategoryRecord = Prisma.CategoryGetPayload<object>;

export interface ProductIntegrityFinding {
  readonly productId: string;
  readonly slug: string;
  readonly status: Product['status'];
  readonly issues: readonly string[];
  readonly warnings: readonly string[];
}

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

function mapBaseProductFields(record: Omit<PrismaProductWithRelations, 'assets'>) {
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

  const images = record.images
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
    }));

  const variants = record.variants.map((variant) => {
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
  });

  return {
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
    images,
    variants,
    metadata: parsedMetadata.data,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function parseAssetInspection(raw: unknown) {
  if (!raw) return undefined;
  const parsed = parseWithSchema(assetInspectionReportSchema, raw);
  return parsed.ok ? parsed.data : undefined;
}

/**
 * Projects a PostgreSQL/Prisma product record into a validated `StorefrontProduct`.
 * Private `blender_source` assets, internal review notes, and unapproved/non-ready
 * assets are stripped at both query and DTO boundaries.
 */
export function mapPrismaProductToStorefront(
  record: StorefrontProductRecord,
): StorefrontProduct {
  const base = mapBaseProductFields(record);

  const candidate = {
    ...base,
    assets: record.assets
      .filter(
        (asset) =>
          asset.isPublic &&
          asset.format !== 'blender_source' &&
          asset.status === 'ready' &&
          asset.stage === 'ar_ready',
      )
      .slice()
      .sort((a, b) => b.version - a.version)
      .map((asset) => ({
        id: asset.id,
        productId: asset.productId,
        variantId: asset.variantId ?? undefined,
        format: asset.format,
        releaseId: asset.releaseId ?? undefined,
        storageKey: asset.storageKey,
        url: asset.url,
        version: asset.version,
        fileSizeBytes: asset.fileSizeBytes,
        status: 'ready' as const,
        stage: 'ar_ready' as const,
        isPublic: true as const,
        checksum: asset.checksum ?? undefined,
        inspection: parseAssetInspection(asset.inspectionReport),
        reviewedAt: asset.reviewedAt?.toISOString(),
        createdAt: asset.createdAt.toISOString(),
        updatedAt: asset.updatedAt.toISOString(),
      })),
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
 * Retains draft/archived records, staged assets, and `blender_source` archive metadata.
 */
export function mapPrismaProductForAdmin(
  record: PrismaProductWithRelations,
): Product {
  const base = mapBaseProductFields(record);

  const candidate = {
    ...base,
    assets: record.assets
      .slice()
      .sort((a, b) => b.version - a.version)
      .map((asset) => ({
        id: asset.id,
        productId: asset.productId,
        variantId: asset.variantId ?? undefined,
        format: asset.format,
        releaseId: asset.releaseId ?? undefined,
        storageKey: asset.storageKey,
        url: asset.url,
        version: asset.version,
        fileSizeBytes: asset.fileSizeBytes,
        status: asset.status,
        stage: asset.stage,
        isPublic: asset.isPublic,
        checksum: asset.checksum ?? undefined,
        inspection: parseAssetInspection(asset.inspectionReport),
        reviewedBy: asset.reviewedBy ?? undefined,
        reviewedAt: asset.reviewedAt?.toISOString(),
        reviewNotes: asset.reviewNotes ?? undefined,
        createdAt: asset.createdAt.toISOString(),
        updatedAt: asset.updatedAt.toISOString(),
      })),
  };

  const validated = parseWithSchema(productSchema, candidate);
  if (!validated.ok) {
    throw new Error(
      `Admin product mapping failed for "${record.slug}": ${validated.issues.join('; ')}`,
    );
  }

  return validated.data;
}

/**
 * Non-throwing integrity check for legacy/corrupt database rows so Studio and
 * CLI audits can identify repairable records without failing healthy listings.
 */
export function auditPrismaProductRecord(
  record: PrismaProductWithRelations,
): ProductIntegrityFinding {
  const issues: string[] = [];
  const warnings: string[] = [];

  if (!record.dimensions) {
    issues.push('Missing ProductDimension row.');
  }

  const parsedMetadata = parseWithSchema(productMetadataSchema, record.metadata);
  if (!parsedMetadata.ok) {
    issues.push(`Invalid metadata JSON: ${parsedMetadata.issues.join('; ')}`);
  }

  for (const variant of record.variants) {
    if (variant.dimensionsOverride) {
      const override = parseWithSchema(
        productDimensionsSchema,
        variant.dimensionsOverride,
      );
      if (!override.ok) {
        issues.push(
          `Variant "${variant.sku}" has invalid dimensionsOverride: ${override.issues.join('; ')}`,
        );
      }
    }
  }

  if (issues.length === 0) {
    try {
      const mapped = mapPrismaProductForAdmin(record);
      const readiness = evaluatePublicationReadiness(mapped);
      if (mapped.status === 'active' && !readiness.publishable) {
        issues.push(...readiness.issues);
      } else if (!readiness.publishable) {
        warnings.push(...readiness.issues);
      }
      warnings.push(...readiness.warnings);
    } catch (err) {
      issues.push(err instanceof Error ? err.message : 'Mapping error.');
    }
  }

  return {
    productId: record.id,
    slug: record.slug,
    status: record.status,
    issues,
    warnings,
  };
}
