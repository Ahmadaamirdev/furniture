import type {
  AssetFormat,
  Category,
  CreateProductInput,
  ImageRole,
  Product,
  ProductAsset,
  ProductImage,
  ProductStatus,
  StorageProviderKind,
} from '@furniture/types';
import { adminConfig } from './config';

export interface StudioCapabilities {
  readonly storageProvider: StorageProviderKind;
  readonly maxPublicAssetMb: number;
  readonly supportsPrivateArchiveUpload: boolean;
}

export interface AssetInspectionSummary {
  readonly valid: boolean;
  readonly format: AssetFormat;
  readonly fileSizeBytes: number;
  readonly isPublic: boolean;
  readonly issues: readonly string[];
  readonly warnings: readonly string[];
  readonly glbMetrics?: {
    readonly gltfVersion: number;
    readonly generator?: string;
    readonly meshCount: number;
    readonly materialCount: number;
    readonly nodeCount: number;
    readonly triangleCount: number;
    readonly textureCount: number;
    readonly usesDracoCompression: boolean;
    readonly minYOffsetMeters?: number;
    readonly boundingBox?: {
      readonly width: number;
      readonly height: number;
      readonly depth: number;
    };
  };
}

export interface UploadAssetResponse {
  readonly asset: ProductAsset;
  readonly inspection: AssetInspectionSummary;
}

interface ApiErrorBody {
  readonly message?: string;
  readonly issues?: readonly string[];
  readonly inspection?: AssetInspectionSummary;
}

function buildHeaders(adminToken?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (adminToken && adminToken.trim().length > 0) {
    headers.Authorization = `Bearer ${adminToken.trim()}`;
  }
  return headers;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ApiErrorBody;
    const issueList =
      body.inspection?.issues ?? body.issues ?? [];
    if (issueList.length > 0) {
      return `${body.message ?? 'Request failed'}: ${issueList.join('; ')}`;
    }
    return body.message ?? `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}

export function resolveStudioAssetUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  return `${adminConfig.apiBaseUrl}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
}

export async function fetchStudioCapabilities(): Promise<StudioCapabilities> {
  const res = await fetch(`${adminConfig.apiBaseUrl}/health`);
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
  const data = (await res.json()) as Partial<StudioCapabilities>;
  return {
    storageProvider: data.storageProvider ?? 'local',
    maxPublicAssetMb: data.maxPublicAssetMb ?? 10,
    supportsPrivateArchiveUpload: data.supportsPrivateArchiveUpload ?? true,
  };
}

export async function fetchStudioCategories(): Promise<readonly Category[]> {
  const res = await fetch(`${adminConfig.apiBaseUrl}/api/v1/categories`);
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
  const data = (await res.json()) as { items: Category[] };
  return data.items;
}

export async function fetchStudioProducts(
  adminToken?: string,
): Promise<readonly Product[]> {
  const res = await fetch(`${adminConfig.apiBaseUrl}/api/v1/admin/products`, {
    headers: buildHeaders(adminToken),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
  const data = (await res.json()) as { items: Product[] };
  return data.items;
}

export async function createStudioProduct(
  input: CreateProductInput,
  adminToken?: string,
): Promise<Product> {
  const res = await fetch(`${adminConfig.apiBaseUrl}/api/v1/admin/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildHeaders(adminToken),
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
  const data = (await res.json()) as { item: Product };
  return data.item;
}

export async function updateStudioProductStatus(
  id: string,
  status: ProductStatus,
  adminToken?: string,
): Promise<Product> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...buildHeaders(adminToken),
      },
      body: JSON.stringify({ status }),
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
  const data = (await res.json()) as { item: Product };
  return data.item;
}

export async function uploadStudioProductAsset(
  productId: string,
  payload: {
    readonly format: AssetFormat;
    readonly file: File;
  },
  adminToken?: string,
): Promise<UploadAssetResponse> {
  const formData = new FormData();
  formData.append('format', payload.format);
  formData.append('file', payload.file);

  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/assets`,
    {
      method: 'POST',
      headers: buildHeaders(adminToken),
      body: formData,
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
  return (await res.json()) as UploadAssetResponse;
}

export async function deleteStudioProductAsset(
  productId: string,
  assetId: string,
  adminToken?: string,
): Promise<void> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/assets/${encodeURIComponent(assetId)}`,
    {
      method: 'DELETE',
      headers: buildHeaders(adminToken),
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
}

export async function uploadStudioProductImage(
  productId: string,
  payload: {
    readonly role: ImageRole;
    readonly alt: string;
    readonly file: File;
  },
  adminToken?: string,
): Promise<ProductImage> {
  const formData = new FormData();
  formData.append('role', payload.role);
  formData.append('alt', payload.alt);
  formData.append('file', payload.file);

  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/images`,
    {
      method: 'POST',
      headers: buildHeaders(adminToken),
      body: formData,
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
  const data = (await res.json()) as { image: ProductImage };
  return data.image;
}

export async function deleteStudioProductImage(
  productId: string,
  imageId: string,
  adminToken?: string,
): Promise<void> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`,
    {
      method: 'DELETE',
      headers: buildHeaders(adminToken),
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
}
