import { z } from 'zod';
import type {
  AssetInspectionReport,
  Category,
  Product,
  ProductQueryFilter,
  PublicProductAsset,
  StorefrontProduct,
} from '@furniture/types';

export const MAX_PRICE_CENTS = 2_147_483_647;

export const currencyCodeSchema = z.enum(['USD', 'EUR', 'GBP']);

export const productStatusSchema = z.enum(['draft', 'active', 'archived']);

export const dimensionUnitSchema = z.enum(['cm', 'mm', 'in']);

export const weightUnitSchema = z.enum(['kg', 'lb']);

export const productDimensionsSchema = z.object({
  width: z.number().positive(),
  depth: z.number().positive(),
  height: z.number().positive(),
  seatHeight: z.number().positive().optional(),
  unit: dimensionUnitSchema,
  weight: z.number().positive().optional(),
  weightUnit: weightUnitSchema.optional(),
});

export const imageRoleSchema = z.enum([
  'primary',
  'gallery',
  'thumbnail',
  'lifestyle',
]);

export const productImageSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  variantId: z.string().min(1).optional(),
  role: imageRoleSchema,
  storageKey: z.string().min(1),
  url: z.string(),
  alt: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  sortOrder: z.number().int().nonnegative(),
});

export const assetFormatSchema = z.enum(['glb', 'usdz', 'blender_source']);

export const publicAssetFormatSchema = z.enum(['glb', 'usdz']);

export const assetStatusSchema = z.enum([
  'processing',
  'ready',
  'failed',
  'deprecated',
]);

export const assetPipelineStageSchema = z.enum([
  'tripo_raw',
  'blender_optimized',
  'ar_ready',
]);

export const glbBoundingBoxSchema = z.object({
  min: z.tuple([z.number(), z.number(), z.number()]),
  max: z.tuple([z.number(), z.number(), z.number()]),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  depth: z.number().nonnegative(),
});

export const glbInspectionMetricsSchema = z.object({
  gltfVersion: z.number().int(),
  generator: z.string().optional(),
  meshCount: z.number().int().nonnegative(),
  materialCount: z.number().int().nonnegative(),
  nodeCount: z.number().int().nonnegative(),
  triangleCount: z.number().int().nonnegative(),
  textureCount: z.number().int().nonnegative(),
  usesDracoCompression: z.boolean(),
  minYOffsetMeters: z.number().optional(),
  boundingBox: glbBoundingBoxSchema.optional(),
  boundsSpace: z.enum(['scene_world', 'accessor_local']).optional(),
});

export const usdzInspectionMetricsSchema = z.object({
  isZipContainer: z.boolean(),
  fileSizeBytes: z.number().int().nonnegative(),
  entryCount: z.number().int().nonnegative().optional(),
  hasRootUsd: z.boolean().optional(),
  rootUsdFilename: z.string().optional(),
  isUncompressed: z.boolean().optional(),
  isAligned64Byte: z.boolean().optional(),
});

export const assetInspectionReportSchema: z.ZodType<AssetInspectionReport> =
  z.object({
    valid: z.boolean(),
    format: assetFormatSchema,
    fileSizeBytes: z.number().int().nonnegative(),
    isPublic: z.boolean(),
    issues: z.array(z.string()),
    warnings: z.array(z.string()),
    glbMetrics: glbInspectionMetricsSchema.optional(),
    usdzMetrics: usdzInspectionMetricsSchema.optional(),
  });

export const productAssetSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  variantId: z.string().min(1).optional(),
  format: assetFormatSchema,
  storageKey: z.string().min(1),
  url: z.string(),
  version: z.number().int().positive(),
  fileSizeBytes: z.number().int().nonnegative(),
  status: assetStatusSchema,
  stage: assetPipelineStageSchema,
  isPublic: z.boolean(),
  checksum: z.string().min(1).optional(),
  releaseId: z.string().min(1).optional(),
  inspection: assetInspectionReportSchema.optional(),
  reviewedBy: z.string().min(1).optional(),
  reviewedAt: z.string().min(1).optional(),
  reviewNotes: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

/**
 * Boundary schema for customer-facing 3D assets.
 * Guarantees internal `blender_source` assets, review notes, and unapproved
 * or non-ready exports cannot cross into public payloads.
 */
export const publicProductAssetSchema: z.ZodType<PublicProductAsset> = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  variantId: z.string().min(1).optional(),
  format: publicAssetFormatSchema,
  storageKey: z.string().min(1),
  url: z.string(),
  version: z.number().int().positive(),
  fileSizeBytes: z.number().int().nonnegative(),
  status: z.literal('ready'),
  stage: z.literal('ar_ready'),
  isPublic: z.literal(true),
  checksum: z.string().min(1).optional(),
  releaseId: z.string().min(1).optional(),
  inspection: assetInspectionReportSchema.optional(),
  reviewedAt: z.string().min(1).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const productVariantSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  sku: z.string().min(1),
  name: z.string().min(1),
  material: z.string().min(1),
  finish: z.string().min(1),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  priceCents: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
  isDefault: z.boolean(),
  dimensionsOverride: productDimensionsSchema.optional(),
  imageIds: z.array(z.string().min(1)),
});

export const categorySchema: z.ZodType<Category> = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  sortOrder: z.number().int().nonnegative(),
  parentId: z.string().min(1).optional(),
});

export const productMetadataSchema = z.object({
  designer: z.string().min(1).optional(),
  collection: z.string().min(1).optional(),
  materials: z.array(z.string().min(1)),
  careInstructions: z.string().min(1).optional(),
  leadTimeWeeks: z.number().int().positive().optional(),
  originCountry: z.string().min(1).optional(),
  arScaleLocked: z.boolean().optional(),
});

export const productSchema: z.ZodType<Product> = z.object({
  id: z.string().min(1),
  sku: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  subtitle: z.string().min(1),
  description: z.string().min(1),
  categoryId: z.string().min(1),
  priceCents: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
  status: productStatusSchema,
  dimensions: productDimensionsSchema,
  images: z.array(productImageSchema),
  assets: z.array(productAssetSchema),
  variants: z.array(productVariantSchema),
  metadata: productMetadataSchema,
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const storefrontProductSchema: z.ZodType<StorefrontProduct> =
  z.object({
    id: z.string().min(1),
    sku: z.string().min(1),
    slug: z.string().min(1),
    name: z.string().min(1),
    subtitle: z.string().min(1),
    description: z.string().min(1),
    categoryId: z.string().min(1),
    priceCents: z.number().int().nonnegative(),
    currency: currencyCodeSchema,
    status: productStatusSchema,
    dimensions: productDimensionsSchema,
    images: z.array(productImageSchema),
    assets: z.array(publicProductAssetSchema),
    variants: z.array(productVariantSchema),
    metadata: productMetadataSchema,
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
  });

export const productSortOptionSchema = z.enum([
  'featured',
  'price_asc',
  'price_desc',
  'name_asc',
]);

export const productQueryFilterSchema: z.ZodType<ProductQueryFilter> = z.object({
  categorySlug: z.string().min(1).optional(),
  search: z.string().trim().max(120).optional(),
  arOnly: z.boolean().optional(),
  sortBy: productSortOptionSchema.optional(),
});

export const createProductVariantInputSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  name: z.string().trim().min(1).max(120),
  material: z.string().trim().min(1).max(120),
  finish: z.string().trim().min(1).max(120),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  priceCents: z.number().int().nonnegative().max(MAX_PRICE_CENTS),
  currency: currencyCodeSchema,
  isDefault: z.boolean().optional(),
  dimensionsOverride: productDimensionsSchema.optional(),
});

export const updateProductVariantInputSchema = z.object({
  sku: z.string().trim().min(2).max(64).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  material: z.string().trim().min(1).max(120).optional(),
  finish: z.string().trim().min(1).max(120).optional(),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  priceCents: z.number().int().nonnegative().max(MAX_PRICE_CENTS).optional(),
  currency: currencyCodeSchema.optional(),
  isDefault: z.boolean().optional(),
  dimensionsOverride: productDimensionsSchema.nullable().optional(),
});

const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug may only contain lowercase letters, numbers, and single hyphens.',
  );

export const createProductInputSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  slug: slugSchema,
  name: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().min(2).max(200),
  description: z.string().trim().min(10).max(4000),
  categoryId: z.string().min(1),
  priceCents: z.number().int().nonnegative().max(MAX_PRICE_CENTS),
  currency: currencyCodeSchema,
  status: productStatusSchema.optional(),
  dimensions: productDimensionsSchema,
  metadata: productMetadataSchema.extend({
    materials: z
      .array(z.string().trim().min(1))
      .min(1, 'At least one primary material is required.'),
  }),
  initialVariant: createProductVariantInputSchema,
});

export const updateProductInputSchema = z.object({
  sku: z.string().trim().min(2).max(64).optional(),
  slug: slugSchema.optional(),
  name: z.string().trim().min(2).max(160).optional(),
  subtitle: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().min(10).max(4000).optional(),
  categoryId: z.string().min(1).optional(),
  priceCents: z.number().int().nonnegative().max(MAX_PRICE_CENTS).optional(),
  currency: currencyCodeSchema.optional(),
  dimensions: productDimensionsSchema.optional(),
  metadata: productMetadataSchema.optional(),
});

export const updateProductStatusSchema = z.object({
  status: productStatusSchema,
});

export const updateProductImageInputSchema = z.object({
  variantId: z.string().min(1).nullable().optional(),
  role: imageRoleSchema.optional(),
  alt: z.string().trim().min(1).max(240).optional(),
  sortOrder: z.number().int().nonnegative().optional(),
});

export const reorderImagesInputSchema = z.object({
  orderedImageIds: z.array(z.string().min(1)).min(1),
});

export const approveProductAssetInputSchema = z.object({
  approved: z.boolean(),
  releaseId: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  reviewedBy: z.string().trim().min(1).max(120),
  reviewNotes: z.string().trim().max(1000).optional(),
});

export const registerProductAssetSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).optional(),
  format: assetFormatSchema,
  storageKey: z.string().min(1),
  url: z.string(),
  version: z.number().int().positive(),
  fileSizeBytes: z.number().int().nonnegative(),
  status: assetStatusSchema,
  stage: assetPipelineStageSchema,
  isPublic: z.boolean(),
  checksum: z.string().min(1).optional(),
  releaseId: z.string().min(1).optional(),
  inspection: assetInspectionReportSchema.optional(),
  reviewedBy: z.string().min(1).optional(),
  reviewedAt: z.string().min(1).optional(),
  reviewNotes: z.string().optional(),
});

export const registerProductImageSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).optional(),
  role: imageRoleSchema,
  storageKey: z.string().min(1),
  url: z.string(),
  alt: z.string().trim().min(1).max(240),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  sortOrder: z.number().int().nonnegative(),
});

const cardDimensions = productDimensionsSchema.pick({ width: true, depth: true, height: true, unit: true });
export const catalogueCardSchema = z.object({
  id: z.string(), slug: slugSchema, name: z.string(), subtitle: z.string(),
  categoryId: z.string(), currency: currencyCodeSchema, priceCents: z.number().int(),
  dimensions: cardDimensions, thumbnail: productImageSchema.optional(), hasModel: z.boolean(),
});
export const studioProductRowSchema = catalogueCardSchema.omit({ slug: true, subtitle: true, thumbnail: true, hasModel: true }).extend({
  sku: z.string(), status: productStatusSchema, photoCount: z.number().int(),
  assets: z.array(productAssetSchema.pick({format: true, isPublic: true, status: true, stage: true})),
});
