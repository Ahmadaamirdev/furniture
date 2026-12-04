import type {
  AssetFormat,
  AssetInspectionReport,
  DimensionUnit,
  GlbInspectionMetrics,
  ProductDimensions,
  StorageProviderKind,
  UsdzInspectionMetrics,
} from '@furniture/types';
import { inspectGlbBytes } from './glbInspector';
import { inspectUsdzBytes } from './usdzInspector';

export interface ValidateAssetOptions {
  readonly format: AssetFormat;
  readonly bytes: Uint8Array;
  readonly expectedDimensions?: ProductDimensions;
  readonly scaleToleranceRatio?: number;
  readonly storageProvider?: StorageProviderKind;
  readonly maxPublicBytes?: number;
}

const DEFAULT_PUBLIC_MAX_BYTES = 50 * 1024 * 1024;
const CLOUDINARY_FREE_MAX_BYTES = 10 * 1024 * 1024;
const MOBILE_AR_WARN_BYTES = 8 * 1024 * 1024;
const DRACO_RECOMMEND_BYTES = 5 * 1024 * 1024;
const BLENDER_MAX_BYTES = 250 * 1024 * 1024;
const DEFAULT_SCALE_TOLERANCE = 0.08;
const FLOOR_ORIGIN_TOLERANCE_METERS = 0.02;

function toMeters(value: number, unit: DimensionUnit): number {
  switch (unit) {
    case 'mm':
      return value / 1000;
    case 'cm':
      return value / 100;
    case 'in':
      return value * 0.0254;
  }
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function checkGlbScale(
  metrics: GlbInspectionMetrics,
  expected: ProductDimensions,
  tolerance: number,
): string[] {
  const warnings: string[] = [];
  if (!metrics.boundingBox) {
    warnings.push(
      'GLB accessors are missing min/max bounds; unable to verify 1:1 AR scale automatically.',
    );
    return warnings;
  }

  const expectedW = toMeters(expected.width, expected.unit);
  const expectedH = toMeters(expected.height, expected.unit);
  const expectedD = toMeters(expected.depth, expected.unit);

  const actualSorted = [
    metrics.boundingBox.width,
    metrics.boundingBox.depth,
  ].sort((a, b) => a - b);
  const expectedSorted = [expectedW, expectedD].sort((a, b) => a - b);

  const checks: Array<{ label: string; actual: number; expected: number }> = [
    { label: 'height (Y)', actual: metrics.boundingBox.height, expected: expectedH },
    {
      label: 'footprint min axis',
      actual: actualSorted[0] ?? 0,
      expected: expectedSorted[0] ?? 0,
    },
    {
      label: 'footprint max axis',
      actual: actualSorted[1] ?? 0,
      expected: expectedSorted[1] ?? 0,
    },
  ];

  for (const check of checks) {
    if (check.expected <= 0) continue;
    const diffRatio = Math.abs(check.actual - check.expected) / check.expected;
    if (diffRatio > tolerance) {
      warnings.push(
        `GLB ${check.label} (${check.actual.toFixed(3)} m) differs from catalog specification (${check.expected.toFixed(3)} m) by ${Math.round(diffRatio * 100)}%. Verify Blender unit scale before AR publishing.`,
      );
    }
  }

  return warnings;
}

/**
 * Validates uploaded 3D assets (GLB, USDZ, or internal Blender source) for
 * structural integrity, storage-provider limits, mobile file-size budgets,
 * and 1:1 AR scale alignment.
 */
export function validate3dAssetUpload({
  format,
  bytes,
  expectedDimensions,
  scaleToleranceRatio = DEFAULT_SCALE_TOLERANCE,
  storageProvider,
  maxPublicBytes,
}: ValidateAssetOptions): AssetInspectionReport {
  const issues: string[] = [];
  const warnings: string[] = [];
  const fileSizeBytes = bytes.byteLength;
  const isPublic = format !== 'blender_source';

  if (fileSizeBytes === 0) {
    issues.push('Uploaded file is empty (0 bytes).');
    return {
      valid: false,
      format,
      fileSizeBytes,
      isPublic,
      issues,
      warnings,
    };
  }

  if (format === 'blender_source' && storageProvider === 'cloudinary') {
    issues.push(
      'Private .blend source archives cannot be uploaded when STORAGE_PROVIDER="cloudinary" (Cloudinary Free limits raw files to 10 MB). Keep .blend masters in local backup or switch to Neon Object Storage / Cloudflare R2.',
    );
    return {
      valid: false,
      format,
      fileSizeBytes,
      isPublic,
      issues,
      warnings,
    };
  }

  const effectivePublicMax =
    maxPublicBytes ??
    (storageProvider === 'cloudinary'
      ? CLOUDINARY_FREE_MAX_BYTES
      : DEFAULT_PUBLIC_MAX_BYTES);

  const maxBytes = isPublic ? effectivePublicMax : BLENDER_MAX_BYTES;
  if (fileSizeBytes > maxBytes) {
    const providerHint =
      storageProvider === 'cloudinary'
        ? ' (Cloudinary raw file limit). Optimize geometry with Draco compression and 1K/2K textures in Blender, or raise CLOUDINARY_MAX_RAW_MB on a paid plan.'
        : '.';
    issues.push(
      `File size (${formatMegabytes(fileSizeBytes)}) exceeds the ${formatMegabytes(maxBytes)} limit for ${format}${providerHint}`,
    );
  } else if (isPublic && fileSizeBytes > MOBILE_AR_WARN_BYTES) {
    warnings.push(
      `Asset is ${formatMegabytes(fileSizeBytes)}; consider Draco mesh compression and smaller textures in Blender for faster mobile AR loading.`,
    );
  }

  let glbMetrics: GlbInspectionMetrics | undefined;
  let usdzMetrics: UsdzInspectionMetrics | undefined;

  if (format === 'glb') {
    try {
      glbMetrics = inspectGlbBytes(bytes);
      if (glbMetrics.meshCount === 0) {
        issues.push('GLB contains 0 meshes.');
      }
      if (glbMetrics.triangleCount > 150_000) {
        warnings.push(
          `GLB has ${glbMetrics.triangleCount.toLocaleString()} triangles; target <= 100,000 triangles for smooth mobile AR.`,
        );
      }
      if (
        fileSizeBytes > DRACO_RECOMMEND_BYTES &&
        !glbMetrics.usesDracoCompression
      ) {
        warnings.push(
          'GLB does not use Draco compression (KHR_draco_mesh_compression). Enabling Draco in Blender usually shrinks mesh size by 60–80%.',
        );
      }
      if (
        glbMetrics.minYOffsetMeters !== undefined &&
        Math.abs(glbMetrics.minYOffsetMeters) > FLOOR_ORIGIN_TOLERANCE_METERS
      ) {
        warnings.push(
          `GLB floor origin Y is ${glbMetrics.minYOffsetMeters.toFixed(3)} m (expected ~0.000 m). Align the base to Z=0 in Blender and Apply All Transforms so the piece sits flush on the floor in AR.`,
        );
      }
      if (expectedDimensions) {
        warnings.push(
          ...checkGlbScale(glbMetrics, expectedDimensions, scaleToleranceRatio),
        );
      }
    } catch (err) {
      issues.push(err instanceof Error ? err.message : 'Invalid GLB file.');
    }
  } else if (format === 'usdz') {
    try {
      usdzMetrics = inspectUsdzBytes(bytes);
      if (usdzMetrics.isAligned64Byte === false) {
        warnings.push(
          'USDZ data offsets are not 64-byte aligned; Apple AR Quick Look recommends 64-byte alignment via usdzip/Reality Converter.',
        );
      }
    } catch (err) {
      issues.push(err instanceof Error ? err.message : 'Invalid USDZ file.');
    }
  }

  return {
    valid: issues.length === 0,
    format,
    fileSizeBytes,
    isPublic,
    issues,
    warnings,
    glbMetrics,
    usdzMetrics,
  };
}
