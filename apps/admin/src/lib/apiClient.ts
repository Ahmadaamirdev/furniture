import { z } from 'zod';
import type {
  ApproveProductAssetInput,
  AssetFormat,
  AssetInspectionReport,
  Category,
  CreateProductInput,
  CreateProductVariantInput,
  ImageRole,
  Product,
  ProductAsset,
  ProductImage,
  ProductStatus,
  ProductVariant,
  StorageProviderKind,
  UpdateProductImageInput,
  UpdateProductInput,
  UpdateProductVariantInput,
} from '@furniture/types';
import {
  assetInspectionReportSchema,
  categorySchema,
  parseWithSchema,
  productAssetSchema,
  productImageSchema,
  productSchema,
  studioProductRowSchema,
  productVariantSchema,
} from '@furniture/validation';
import { adminConfig } from './config';

export interface StudioCapabilities {
  readonly storageProvider: StorageProviderKind;
  readonly maxPublicAssetMb: number;
  readonly supportsPublicUpload: boolean;
  readonly supportsModelUpload: boolean;
  readonly supportsPrivateArchiveUpload: boolean;
  readonly requiresAdminAuth: boolean;
}

export type AssetInspectionSummary = AssetInspectionReport;

export interface UploadAssetResponse {
  readonly asset: ProductAsset;
  readonly inspection: AssetInspectionReport;
  readonly deduplicated?: boolean;
  readonly requiresApproval?: boolean;
}

export class StudioApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: readonly string[];

  constructor(
    status: number,
    code: string,
    message: string,
    issues: readonly string[] = [],
  ) {
    super(message);
    this.name = 'StudioApiError';
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

interface ApiErrorBody {
  readonly error?: string;
  readonly message?: string;
  readonly issues?: readonly string[];
  readonly inspection?: AssetInspectionReport;
}

function buildHeaders(adminToken?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (adminToken && adminToken.trim().length > 0) {
    headers.Authorization = `Bearer ${adminToken.trim()}`;
  }
  return headers;
}

async function throwApiError(response: Response): Promise<never> {
  let body: ApiErrorBody = {};
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    body = {};
  }
  const issues = body.inspection?.issues ?? body.issues ?? [];
  const baseMsg = body.message ?? `Request failed (${response.status})`;
  const fullMsg =
    issues.length > 0 ? `${baseMsg}: ${issues.join('; ')}` : baseMsg;
  throw new StudioApiError(
    response.status,
    body.error ?? 'api_error',
    fullMsg,
    issues,
  );
}

function parseApiPayload<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = parseWithSchema(schema, raw);
  if (!parsed.ok) {
    throw new Error(
      `Studio API response validation failed: ${parsed.issues.join('; ')}`,
    );
  }
  return parsed.data;
}

export function resolveStudioAssetUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  return `${adminConfig.apiBaseUrl}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
}

export async function fetchStudioCapabilities(): Promise<StudioCapabilities> {
  const res = await fetch(`${adminConfig.apiBaseUrl}/api/health`);
  if (!res.ok) {
    await throwApiError(res);
  }
  const data = (await res.json()) as Partial<StudioCapabilities>;
  return {
    storageProvider: data.storageProvider ?? 'local',
    maxPublicAssetMb: data.maxPublicAssetMb ?? 10,
    supportsPublicUpload: data.supportsPublicUpload ?? true,
    supportsModelUpload: data.supportsModelUpload ?? false,
    supportsPrivateArchiveUpload: data.supportsPrivateArchiveUpload ?? true,
    requiresAdminAuth: data.requiresAdminAuth ?? true,
  };
}

export async function fetchStudioCategories(): Promise<readonly Category[]> {
  const res = await fetch(`${adminConfig.apiBaseUrl}/api/v1/categories`);
  if (!res.ok) {
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ items: z.array(categorySchema) }),
    await res.json(),
  );
  return data.items;
}

export async function fetchStudioProducts(adminToken: string, page: number) {
  const res = await fetch(`${adminConfig.apiBaseUrl}/api/v1/admin/products?page=${page}`, {headers: buildHeaders(adminToken)});
  if (!res.ok) await throwApiError(res);
  return parseApiPayload(z.object({items: z.array(studioProductRowSchema), total: z.number(), pageSize: z.number()}), await res.json());
}

export async function fetchStudioProduct(id: string, adminToken: string) {
  const res = await fetch(`${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(id)}`, {headers: buildHeaders(adminToken)});
  if (!res.ok) await throwApiError(res);
  return parseApiPayload(z.object({item: productSchema}), await res.json()).item;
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
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ item: productSchema }),
    await res.json(),
  );
  return data.item;
}

export async function updateStudioProduct(
  id: string,
  input: UpdateProductInput,
  adminToken?: string,
): Promise<Product> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...buildHeaders(adminToken),
      },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) {
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ item: productSchema }),
    await res.json(),
  );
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
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ item: productSchema }),
    await res.json(),
  );
  return data.item;
}

export async function createStudioVariant(
  productId: string,
  input: CreateProductVariantInput,
  adminToken?: string,
): Promise<ProductVariant> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/variants`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildHeaders(adminToken),
      },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) {
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ variant: productVariantSchema }),
    await res.json(),
  );
  return data.variant;
}

export async function updateStudioVariant(
  productId: string,
  variantId: string,
  input: UpdateProductVariantInput,
  adminToken?: string,
): Promise<ProductVariant> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...buildHeaders(adminToken),
      },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) {
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ variant: productVariantSchema }),
    await res.json(),
  );
  return data.variant;
}

export async function deleteStudioVariant(
  productId: string,
  variantId: string,
  adminToken?: string,
): Promise<void> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
    {
      method: 'DELETE',
      headers: buildHeaders(adminToken),
    },
  );
  if (!res.ok) {
    await throwApiError(res);
  }
}

export async function uploadStudioProductAsset(
  productId: string,
  payload: {
    readonly format: AssetFormat;
    readonly file: File;
    readonly variantId?: string;
  },
  adminToken?: string,
): Promise<UploadAssetResponse> {
  const formData = new FormData();
  formData.append('format', payload.format);
  formData.append('file', payload.file);
  if (payload.variantId) {
    formData.append('variantId', payload.variantId);
  }

  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/assets`,
    {
      method: 'POST',
      headers: buildHeaders(adminToken),
      body: formData,
    },
  );
  if (!res.ok) {
    await throwApiError(res);
  }
  return parseApiPayload(
    z.object({
      asset: productAssetSchema,
      inspection: assetInspectionReportSchema,
      deduplicated: z.boolean().optional(),
      requiresApproval: z.boolean().optional(),
    }),
    await res.json(),
  );
}

export async function approveStudioProductAsset(
  productId: string,
  assetId: string,
  input: ApproveProductAssetInput,
  adminToken?: string,
): Promise<ProductAsset> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/assets/${encodeURIComponent(assetId)}/approve`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildHeaders(adminToken),
      },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) {
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ asset: productAssetSchema }),
    await res.json(),
  );
  return data.asset;
}

export async function fetchStudioProtectedAssetBlobUrl(
  rawUrl: string,
  adminToken?: string,
): Promise<string> {
  const targetUrl = resolveStudioAssetUrl(rawUrl);
  const res = await fetch(targetUrl, {
    headers: buildHeaders(adminToken),
  });
  if (!res.ok) {
    await throwApiError(res);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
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
    await throwApiError(res);
  }
}

export async function uploadStudioProductImage(
  productId: string,
  payload: {
    readonly role: ImageRole;
    readonly alt: string;
    readonly file: File;
    readonly variantId?: string;
  },
  adminToken?: string,
): Promise<ProductImage> {
  const formData = new FormData();
  formData.append('role', payload.role);
  formData.append('alt', payload.alt);
  formData.append('file', payload.file);
  if (payload.variantId) {
    formData.append('variantId', payload.variantId);
  }

  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/images`,
    {
      method: 'POST',
      headers: buildHeaders(adminToken),
      body: formData,
    },
  );
  if (!res.ok) {
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ image: productImageSchema }),
    await res.json(),
  );
  return data.image;
}

export async function updateStudioProductImage(
  productId: string,
  imageId: string,
  input: UpdateProductImageInput,
  adminToken?: string,
): Promise<ProductImage> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...buildHeaders(adminToken),
      },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) {
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ image: productImageSchema }),
    await res.json(),
  );
  return data.image;
}

export async function reorderStudioProductImages(
  productId: string,
  orderedImageIds: readonly string[],
  adminToken?: string,
): Promise<readonly ProductImage[]> {
  const res = await fetch(
    `${adminConfig.apiBaseUrl}/api/v1/admin/products/${encodeURIComponent(productId)}/images/order`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...buildHeaders(adminToken),
      },
      body: JSON.stringify({ orderedImageIds }),
    },
  );
  if (!res.ok) {
    await throwApiError(res);
  }
  const data = parseApiPayload(
    z.object({ images: z.array(productImageSchema) }),
    await res.json(),
  );
  return data.images;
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
    await throwApiError(res);
  }
}
