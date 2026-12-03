import type { AssetFormat, ImageRole } from '@furniture/types';

const PRIVATE_KEY_PREFIXES = ['private/', 'sources/', 'blender/'];
const PRIVATE_EXTENSIONS = ['.blend', '.blend1', '.fbx', '.max', '.ma', '.mb'];

/**
 * Normalizes a storage key and verifies that it points to a customer-safe
 * public asset rather than internal Blender/CAD source geometry or traversal paths.
 */
export function normalizeStorageKey(storageKey: string): string {
  return storageKey.trim().replace(/\\/g, '/').replace(/^\/+/, '');
}

export function isPublicStorageKey(storageKey: string): boolean {
  const normalized = normalizeStorageKey(storageKey).toLowerCase();
  if (normalized.length === 0 || normalized.includes('..')) {
    return false;
  }

  if (PRIVATE_KEY_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return false;
  }

  if (PRIVATE_EXTENSIONS.some((ext) => normalized.endsWith(ext))) {
    return false;
  }

  return true;
}

export interface BuildAssetKeyInput {
  readonly productSlug: string;
  readonly format: AssetFormat;
  readonly version: number;
  readonly filename: string;
}

/**
 * Generates a canonical object-storage key separating public 3D exports from
 * private Blender source archives.
 */
export function buildProductAssetKey({
  productSlug,
  format,
  version,
  filename,
}: BuildAssetKeyInput): string {
  const safeSlug = productSlug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const safeFile = filename.trim().replace(/[^a-zA-Z0-9._-]+/g, '-');

  if (format === 'blender_source') {
    return `private/blender/${safeSlug}/v${version}/${safeFile}`;
  }

  return `models/${safeSlug}/v${version}/${safeFile}`;
}

export interface BuildImageKeyInput {
  readonly productSlug: string;
  readonly role: ImageRole;
  readonly filename: string;
}

export function buildProductImageKey({
  productSlug,
  role,
  filename,
}: BuildImageKeyInput): string {
  const safeSlug = productSlug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const safeFile = filename.trim().replace(/[^a-zA-Z0-9._-]+/g, '-');
  return `images/${safeSlug}/${role}-${Date.now()}-${safeFile}`;
}
