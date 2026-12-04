import type { Product, StorefrontProduct } from '@furniture/types';
import { MAX_PRICE_CENTS } from './product';

export type DomainErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UNPROCESSABLE_ENTITY'
  | 'FORBIDDEN';

const STATUS_BY_CODE: Record<DomainErrorCode, number> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  FORBIDDEN: 403,
};

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly httpStatus: number;
  readonly issues: readonly string[];

  constructor(
    code: DomainErrorCode,
    message: string,
    issues: readonly string[] = [],
  ) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.httpStatus = STATUS_BY_CODE[code];
    this.issues = issues;
  }
}

export interface PublicationReadinessReport {
  readonly publishable: boolean;
  readonly issues: readonly string[];
  readonly warnings: readonly string[];
}

export function evaluatePublicationReadiness(
  product: Product,
  options: { readonly categoryExists?: boolean } = {},
): PublicationReadinessReport {
  const issues: string[] = [];
  const warnings: string[] = [];

  if (options.categoryExists === false || !product.categoryId.trim()) {
    issues.push('Product must belong to an existing category.');
  }

  if (!product.sku.trim() || !product.slug.trim() || !product.name.trim()) {
    issues.push('Product must have a valid SKU, slug, and name.');
  }

  if (!product.subtitle.trim() || product.description.trim().length < 10) {
    issues.push(
      'Product must include a subtitle and description (at least 10 characters).',
    );
  }

  if (
    !Number.isInteger(product.priceCents) ||
    product.priceCents < 0 ||
    product.priceCents > MAX_PRICE_CENTS
  ) {
    issues.push('Product price must be a non-negative integer within range.');
  }

  if (
    !product.dimensions ||
    product.dimensions.width <= 0 ||
    product.dimensions.depth <= 0 ||
    product.dimensions.height <= 0
  ) {
    issues.push('Product dimensions (width, depth, height) must be positive.');
  }

  if (product.metadata.materials.length === 0) {
    issues.push('At least one primary material must be recorded.');
  }

  if (product.variants.length === 0) {
    issues.push('Product must have at least one finish/material variant.');
  } else {
    const defaultCount = product.variants.filter((v) => v.isDefault).length;
    if (defaultCount !== 1) {
      issues.push(
        `Product must have exactly 1 default variant (currently has ${defaultCount}).`,
      );
    }

    const seenSkus = new Set<string>();
    for (const variant of product.variants) {
      const normalizedSku = variant.sku.trim().toLowerCase();
      if (seenSkus.has(normalizedSku)) {
        issues.push(`Duplicate variant SKU "${variant.sku}".`);
      }
      seenSkus.add(normalizedSku);

      if (
        !Number.isInteger(variant.priceCents) ||
        variant.priceCents < 0 ||
        variant.priceCents > MAX_PRICE_CENTS
      ) {
        issues.push(
          `Variant "${variant.name}" has an invalid price (${variant.priceCents}).`,
        );
      }
    }
  }

  if (product.images.length === 0) {
    issues.push(
      'At least one verified product image is required before publishing.',
    );
  } else if (!product.images.some((img) => img.role === 'primary')) {
    issues.push(
      'A primary product image (role="primary") is required before publishing.',
    );
  }

  const readyPublicAssets = product.assets.filter(
    (asset) =>
      asset.isPublic &&
      asset.format !== 'blender_source' &&
      asset.status === 'ready' &&
      asset.stage === 'ar_ready',
  );

  if (readyPublicAssets.length === 0) {
    warnings.push(
      'No approved AR-ready 3D model attached; piece will publish as a 2D catalogue listing.',
    );
  } else {
    const hasGlb = readyPublicAssets.some((a) => a.format === 'glb');
    const hasUsdz = readyPublicAssets.some((a) => a.format === 'usdz');
    if (hasGlb && !hasUsdz) {
      warnings.push(
        'Approved GLB exists without a paired approved USDZ export; iOS AR Quick Look will remain unavailable until USDZ is approved.',
      );
    }
  }

  return {
    publishable: issues.length === 0,
    issues,
    warnings,
  };
}

/**
 * Shared eligibility check for whether a product (or specific variant)
 * has an approved, public, AR-ready GLB model.
 */
export function hasApprovedArGlb(
  product: Pick<Product | StorefrontProduct, 'assets'>,
  variantId?: string,
): boolean {
  return product.assets.some(
    (asset) =>
      asset.isPublic &&
      asset.format === 'glb' &&
      asset.status === 'ready' &&
      asset.stage === 'ar_ready' &&
      (!variantId || asset.variantId === variantId || asset.variantId === undefined),
  );
}
