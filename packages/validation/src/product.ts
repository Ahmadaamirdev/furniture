import { z } from 'zod';
import type {
  Category,
  Product,
  ProductQueryFilter,
  PublicProductAsset,
  StorefrontProduct,
} from '@furniture/types';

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
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

/**
 * Boundary schema for customer-facing 3D assets.
 * Guarantees internal `blender_source` assets cannot cross into public payloads.
 */
export const publicProductAssetSchema: z.ZodType<PublicProductAsset> =
  productAssetSchema.extend({
    format: publicAssetFormatSchema,
    isPublic: z.literal(true),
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
  status: productStatusSchema.optional(),
  arOnly: z.boolean().optional(),
  sortBy: productSortOptionSchema.optional(),
});

export const createProductVariantInputSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  name: z.string().trim().min(1).max(120),
  material: z.string().trim().min(1).max(120),
  finish: z.string().trim().min(1).max(120),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  priceCents: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
});

export const createProductInputSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.'),
  name: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().min(2).max(200),
  description: z.string().trim().min(10).max(4000),
  categoryId: z.string().min(1),
  priceCents: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
  status: productStatusSchema.optional(),
  dimensions: productDimensionsSchema,
  metadata: productMetadataSchema,
  initialVariant: createProductVariantInputSchema,
});

export const updateProductStatusSchema = z.object({
  status: productStatusSchema,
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
