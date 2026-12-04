import type { AssetFormat, ImageRole } from '@furniture/types';

const PRIVATE_KEY_PREFIXES = ['private/', 'sources/', 'blender/', 'staging/'];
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
  readonly uniqueId?: string;
}

const CANONICAL_ASSET_EXT: Record<AssetFormat, string> = {
  glb: '.glb',
  usdz: '.usdz',
  blender_source: '.blend',
};

/**
 * Generates a canonical, server-controlled object-storage key separating public
 * 3D exports from private Blender source archives. Uses immutable versioned keys
 * with an optional unique suffix so retired or failed uploads never collide.
 */
export function buildProductAssetKey({
  productSlug,
  format,
  version,
  uniqueId,
}: BuildAssetKeyInput): string {
  const safeSlug = productSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'piece';
  const ext = CANONICAL_ASSET_EXT[format];
  const suffix = uniqueId ? `-${uniqueId.replace(/[^a-zA-Z0-9_-]+/g, '')}` : '';

  if (format === 'blender_source') {
    return `private/blender/${safeSlug}/v${version}${suffix}/${safeSlug}-v${version}${ext}`;
  }

  return `models/${safeSlug}/v${version}${suffix}/${safeSlug}-v${version}${ext}`;
}

export interface BuildImageKeyInput {
  readonly productSlug: string;
  readonly role: ImageRole;
  readonly extension: '.jpg' | '.png' | '.webp';
  readonly uniqueId?: string;
}

export function buildProductImageKey({
  productSlug,
  role,
  extension,
  uniqueId,
}: BuildImageKeyInput): string {
  const safeSlug = productSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'piece';
  const stamp = uniqueId
    ? uniqueId.replace(/[^a-zA-Z0-9_-]+/g, '')
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `images/${safeSlug}/${role}-${stamp}${extension}`;
}
