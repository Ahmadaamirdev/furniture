import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Context } from 'hono';
import sharp from 'sharp';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  inspectRasterImageBytes,
  validate3dAssetUpload,
} from '@furniture/3d';
import { PrismaAdminProductRepository } from '@furniture/database';
import { buildProductImageKey } from '@furniture/storage';
import type { AssetFormat, Product } from '@furniture/types';
import {
  approveProductAssetInputSchema,
  assetFormatSchema,
  createProductInputSchema,
  createProductVariantInputSchema,
  DomainError,
  imageRoleSchema,
  parseWithSchema,
  reorderImagesInputSchema,
  updateProductImageInputSchema,
  updateProductInputSchema,
  updateProductStatusSchema,
  updateProductVariantInputSchema,
} from '@furniture/validation';
import { readDeliveryAsset } from './assetDelivery';
import type { ApiDependencies } from '../container';

const MAX_CONCURRENT_UPLOADS = 4;
const UPLOAD_TIMEOUT_MS = 30_000;
const MULTIPART_OVERHEAD_BYTES = 256 * 1024;
const MAX_BLENDER_UPLOAD_BYTES = 250 * 1024 * 1024;

let activeUploads = 0;

function constantTimeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.byteLength !== b.byteLength) {
    // Compare against b anyway to avoid leaking length via timing
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

class PayloadTooLargeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PayloadTooLargeError';
  }
}

async function readBoundedFormData(
  c: Context,
  maxBytes: number,
  timeoutMs: number = UPLOAD_TIMEOUT_MS,
): Promise<FormData> {
  const rawLength = c.req.header('Content-Length');
  if (rawLength !== undefined) {
    const parsedLen = Number(rawLength);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new PayloadTooLargeError(
        `Request payload (${parsedLen} bytes) exceeds maximum allowed upload size (${maxBytes} bytes).`,
      );
    }
  }

  const bodyStream = c.req.raw.body;
  if (!bodyStream) {
    throw new DomainError('VALIDATION_ERROR', 'Missing multipart request body.');
  }

  const signal = AbortSignal.timeout(timeoutMs);
  let totalRead = 0;
  const reader = bodyStream.getReader();

  const boundedStream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (signal.aborted) {
        await reader.cancel('Upload timed out.').catch(() => undefined);
        controller.error(new Error('Upload timed out.'));
        return;
      }

      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }

      totalRead += value.byteLength;
      if (totalRead > maxBytes) {
        await reader.cancel('Payload too large.').catch(() => undefined);
        controller.error(
          new PayloadTooLargeError(
            `Incoming upload exceeded maximum allowed size (${maxBytes} bytes).`,
          ),
        );
        return;
      }

      controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });

  const headers = new Headers(c.req.raw.headers);
  const proxyResponse = new Response(boundedStream, { headers });
  return proxyResponse.formData();
}

function resolveAdminProductUrls(
  product: Product,
  deps: ApiDependencies,
): Product {
  return {
    ...product,
    images: product.images.map((img) => ({
      ...img,
      url: img.url || deps.storageAdapter.resolvePublicUrl(img.storageKey),
    })),
    assets: product.assets.map((asset) => {
      if (
        asset.isPublic &&
        asset.format !== 'blender_source' &&
        asset.status === 'ready' &&
        asset.stage === 'ar_ready'
      ) {
        return {
          ...asset,
          url:
            asset.url ||
            deps.storageAdapter.resolvePublicUrl(asset.storageKey, {
              version: asset.version,
            }),
        };
      }
      if (
        asset.format !== 'blender_source' &&
        asset.status === 'ready' &&
        asset.stage === 'blender_optimized'
      ) {
        return {
          ...asset,
          url: `/api/v1/admin/products/${encodeURIComponent(product.id)}/assets/${encodeURIComponent(asset.id)}/content`,
        };
      }
      return { ...asset, url: '' };
    }),
  };
}

function getContentTypeForFormat(format: AssetFormat): string {
  switch (format) {
    case 'glb':
      return 'model/gltf-binary';
    case 'usdz':
      return 'model/vnd.usdz+zip';
    case 'blender_source':
      return 'application/octet-stream';
  }
}

function getExtensionForFormat(format: AssetFormat): string {
  switch (format) {
    case 'glb':
      return '.glb';
    case 'usdz':
      return '.usdz';
    case 'blender_source':
      return '.blend';
  }
}

export function createAdminProductRoutes(deps: ApiDependencies): Hono {
  const app = new Hono();

  app.use('*', async (c, next) => {
    const token = deps.config.adminApiToken;
    if (!token) {
      if (
        deps.config.nodeEnv !== 'production' &&
        deps.config.allowInsecureDemoAdmin
      ) {
        await next();
        return;
      }
      return c.json(
        {
          error: 'admin_auth_unconfigured',
          message:
            'Studio authentication is not configured. Set ADMIN_API_TOKEN on the API server.',
        },
        503,
      );
    }

    const authHeader = c.req.header('Authorization') ?? '';
    const prefix = 'Bearer ';
    if (
      !authHeader.startsWith(prefix) ||
      !constantTimeTokenMatch(authHeader.slice(prefix.length), token)
    ) {
      return c.json(
        { error: 'unauthorized', message: 'Valid admin bearer token required.' },
        401,
      );
    }

    await next();
  });

  app.get('/', async (c) => {
    const parsed = z.object({page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(24)}).safeParse(c.req.query());
    if (!parsed.success) return c.json({error: 'invalid_pagination'}, 400);
    const {page, pageSize} = parsed.data;
    return c.json({...await deps.adminProductRepository.listForAdmin(page, pageSize), page, pageSize});
  });

  app.get('/audit', async (c) => {
    if (deps.adminProductRepository instanceof PrismaAdminProductRepository) {
      const findings = await deps.adminProductRepository.auditIntegrity();
      return c.json({ findings });
    }
    const items = await deps.adminProductRepository.findAllForAdmin();
    return c.json({
      findings: items.map((item) => ({
        productId: item.id,
        slug: item.slug,
        status: item.status,
        issues: [],
        warnings: [],
      })),
    });
  });

  app.get('/:id', async (c) => {
    const id = c.req.param('id');
    const product = await deps.adminProductRepository.findByIdForAdmin(id);
    if (!product) {
      return c.json(
        { error: 'not_found', message: `Product "${id}" not found.` },
        404,
      );
    }
    return c.json({ item: resolveAdminProductUrls(product, deps) });
  });

  app.post('/', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = parseWithSchema(createProductInputSchema, body);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid product payload.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const created = await deps.adminProductRepository.createProduct(parsed.data);
    return c.json({ item: resolveAdminProductUrls(created, deps) }, 201);
  });

  app.post('/import', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const importSchema = z.object({
      dryRun: z.boolean().optional(),
      items: z.array(createProductInputSchema.partial().extend({
        sku: createProductInputSchema.shape.sku,
        dimensions: createProductInputSchema.shape.dimensions.partial().optional(),
        metadata: createProductInputSchema.shape.metadata.partial().optional(),
        initialVariant: updateProductVariantInputSchema.omit({isDefault: true}).extend({
          dimensionsOverride: createProductVariantInputSchema.shape.dimensionsOverride,
        }).optional(),
      })).min(1).max(250),
    });
    const parsed = parseWithSchema(importSchema, body);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid catalogue import payload.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const createdSkus: string[] = [];
    const updatedSkus: string[] = [];
    const errors: Array<{ sku: string; message: string }> = [];

    for (const item of parsed.data.items) {
      const existing = await deps.adminProductRepository.findBySkuForAdmin(item.sku);
      if (parsed.data.dryRun) {
        if (existing) {
          updatedSkus.push(item.sku);
        } else {
          createdSkus.push(item.sku);
        }
        continue;
      }

      try {
        if (existing) {
          const finishSku = item.initialVariant?.sku?.toLowerCase();
          const target = finishSku
            ? existing.variants.find(variant => variant.sku.toLowerCase() === finishSku)
            : existing.variants.find(variant => variant.isDefault);
          if (!target) throw new Error('Imported finish SKU or default finish was not found.');
          const { initialVariant, status: _status, sku: _sku, ...changes } = item;
          await deps.adminProductRepository.updateProduct(existing.id, {
            ...changes,
            dimensions: changes.dimensions && {...existing.dimensions, ...changes.dimensions},
            metadata: changes.metadata && {...existing.metadata, ...changes.metadata},
          }, { ...initialVariant, id: target.id, sku: undefined,
            priceCents: initialVariant?.priceCents ?? (target.isDefault ? item.priceCents : undefined),
            currency: initialVariant?.currency ?? (target.isDefault ? item.currency : undefined),
          });
          updatedSkus.push(item.sku);
        } else {
          await deps.adminProductRepository.createProduct(createProductInputSchema.parse({...item, status: 'draft'}));
          createdSkus.push(item.sku);
        }
      } catch (err) {
        errors.push({
          sku: item.sku,
          message: err instanceof Error ? err.message : 'Import failed.',
        });
      }
    }

    return c.json({
      dryRun: Boolean(parsed.data.dryRun),
      totalProcessed: parsed.data.items.length,
      createdSkus,
      updatedSkus,
      errors,
    });
  });

  app.patch('/:id', async (c) => {
    const id = c.req.param('id');
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = parseWithSchema(updateProductInputSchema, body);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid product update payload.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const updated = await deps.adminProductRepository.updateProduct(
      id,
      parsed.data,
    );
    if (!updated) {
      return c.json(
        { error: 'not_found', message: `Product "${id}" not found.` },
        404,
      );
    }
    return c.json({ item: resolveAdminProductUrls(updated, deps) });
  });

  app.patch('/:id/status', async (c) => {
    const id = c.req.param('id');
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = parseWithSchema(updateProductStatusSchema, body);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid product status.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const updated = await deps.adminProductRepository.updateProductStatus(
      id,
      parsed.data.status,
    );
    if (!updated) {
      return c.json(
        { error: 'not_found', message: `Product "${id}" not found.` },
        404,
      );
    }

    return c.json({ item: resolveAdminProductUrls(updated, deps) });
  });

  app.post('/:id/variants', async (c) => {
    const id = c.req.param('id');
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = parseWithSchema(createProductVariantInputSchema, body);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid variant payload.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const variant = await deps.adminProductRepository.createVariant(
      id,
      parsed.data,
    );
    return c.json({ variant }, 201);
  });

  app.patch('/:id/variants/:variantId', async (c) => {
    const id = c.req.param('id');
    const variantId = c.req.param('variantId');
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = parseWithSchema(updateProductVariantInputSchema, body);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid variant update payload.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const variant = await deps.adminProductRepository.updateVariant(
      id,
      variantId,
      parsed.data,
    );
    if (!variant) {
      return c.json(
        { error: 'not_found', message: `Variant "${variantId}" not found.` },
        404,
      );
    }
    return c.json({ variant });
  });

  app.delete('/:id/variants/:variantId', async (c) => {
    const id = c.req.param('id');
    const variantId = c.req.param('variantId');
    const deleted = await deps.adminProductRepository.deleteVariant(
      id,
      variantId,
    );
    if (!deleted) {
      return c.json(
        { error: 'not_found', message: `Variant "${variantId}" not found.` },
        404,
      );
    }
    return c.json({ deleted: true });
  });

  app.post('/:id/assets', async (c) => {
    if (activeUploads >= MAX_CONCURRENT_UPLOADS) {
      return c.json(
        {
          error: 'too_many_uploads',
          message: 'Upload concurrency limit reached. Retry in a few seconds.',
        },
        429,
        { 'Retry-After': '5' },
      );
    }

    activeUploads++;
    try {
      const id = c.req.param('id');
      const product = await deps.adminProductRepository.findByIdForAdmin(id);
      if (!product) {
        return c.json(
          { error: 'not_found', message: `Product "${id}" not found.` },
          404,
        );
      }

      const maxPublicBytes =
        deps.storageAdapter.provider === 'cloudinary'
          ? deps.config.cloudinaryMaxRawMb * 1024 * 1024
          : 50 * 1024 * 1024;
      const maxStreamBytes =
        Math.max(maxPublicBytes, MAX_BLENDER_UPLOAD_BYTES) +
        MULTIPART_OVERHEAD_BYTES;

      let formData: FormData;
      try {
        formData = await readBoundedFormData(c, maxStreamBytes);
      } catch (err) {
        if (err instanceof PayloadTooLargeError) {
          return c.json(
            { error: 'payload_too_large', message: err.message },
            413,
          );
        }
        return c.json(
          {
            error: 'validation_error',
            message: 'Expected multipart/form-data with "file" and "format".',
          },
          400,
        );
      }

      const rawFormat = formData.get('format');
      const parsedFormat = parseWithSchema(assetFormatSchema, rawFormat);
      if (!parsedFormat.ok) {
        return c.json(
          {
            error: 'validation_error',
            message: 'Invalid asset format.',
            issues: parsedFormat.issues,
          },
          400,
        );
      }

      const fileEntry = formData.get('file');
      if (!(fileEntry instanceof File)) {
        return c.json(
          {
            error: 'validation_error',
            message: 'Form field "file" must be a binary file upload.',
          },
          400,
        );
      }

      const rawVariantId = formData.get('variantId');
      const variantId =
        typeof rawVariantId === 'string' && rawVariantId.trim().length > 0
          ? rawVariantId.trim()
          : undefined;

      const selectedVariant = variantId
        ? product.variants.find((v) => v.id === variantId)
        : undefined;
      if (variantId && !selectedVariant) {
        return c.json(
          {
            error: 'unprocessable_entity',
            message: `Variant "${variantId}" does not belong to product "${product.id}".`,
          },
          422,
        );
      }

      const format = parsedFormat.data;
      const bytes = new Uint8Array(await fileEntry.arrayBuffer());
      const expectedDimensions =
        selectedVariant?.dimensionsOverride ?? product.dimensions;

      const inspection = validate3dAssetUpload({
        format,
        bytes,
        expectedDimensions,
        storageProvider: deps.storageAdapter.provider,
        maxPublicBytes,
      });

      if (!inspection.valid) {
        return c.json(
          {
            error: 'asset_validation_failed',
            message: '3D asset failed validation checks.',
            inspection,
          },
          400,
        );
      }

      const checksum = createHash('sha256').update(bytes).digest('hex');

      const duplicate =
        await deps.adminProductRepository.findActiveAssetByChecksum(
          product.id,
          format,
          checksum,
          variantId,
        );
      if (duplicate) {
        const resolved = resolveAdminProductUrls(
          { ...product, assets: [duplicate] },
          deps,
        ).assets[0]!;
        return c.json(
          {
            asset: resolved,
            inspection: duplicate.inspection ?? inspection,
            deduplicated: true,
          },
          200,
        );
      }

      const safeSlug =
        product.slug.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') ||
        'piece';
      const supportsPrivateStaging = deps.storageAdapter.provider === 'local' ||
        ((deps.storageAdapter.provider === 'r2' || deps.storageAdapter.provider === 'hybrid') &&
          typeof deps.uploadAdapter.assertPrivateStaging === 'function');
      if (!supportsPrivateStaging || !deps.uploadAdapter.readObject) {
        return c.json({error: 'private_staging_unavailable', message: 'Set up separate private staging storage before uploading models.'}, 422);
      }
      const storageKeyPrefix = format === 'blender_source'
        ? `private/blender/${safeSlug}`
        : `staging/${safeSlug}`;

      const reserved = await deps.adminProductRepository.reserveAssetUpload({
        productId: product.id,
        variantId,
        format,
        storageKeyPrefix,
        fileExtension: getExtensionForFormat(format),
        fileSizeBytes: bytes.byteLength,
        isPublic: false,
        checksum,
        inspection,
      });

      try {
        await deps.uploadAdapter.putObject(reserved.storageKey, bytes, {
          isPublic: false,
          contentType: getContentTypeForFormat(format),
        });
      } catch (uploadErr) {
        await deps.adminProductRepository
          .finalizeAssetUpload({
            assetId: reserved.id,
            productId: product.id,
            status: 'failed',
            stage: 'blender_optimized',
            isPublic: false,
            reviewNotes:
              uploadErr instanceof Error
                ? `Storage upload failed: ${uploadErr.message}`
                : 'Storage upload failed.',
          })
          .catch(() => undefined);

        return c.json(
          {
            error: 'storage_upload_failed',
            message:
              uploadErr instanceof Error
                ? uploadErr.message
                : 'Unable to store uploaded 3D asset.',
          },
          502,
        );
      }

      const finalized = await deps.adminProductRepository.finalizeAssetUpload({
        assetId: reserved.id,
        productId: product.id,
        status: 'ready',
        stage: 'blender_optimized',
        isPublic: false,
        inspection,
      });

      const resolvedAsset = resolveAdminProductUrls(
        { ...product, assets: [finalized ?? reserved] },
        deps,
      ).assets[0]!;

      return c.json(
        {
          asset: resolvedAsset,
          inspection,
          requiresApproval: format !== 'blender_source',
        },
        201,
      );
    } finally {
      activeUploads = Math.max(0, activeUploads - 1);
    }
  });

  app.get('/:id/assets/:assetId/content', async (c) => {
    const id = c.req.param('id');
    const assetId = c.req.param('assetId');
    const product = await deps.adminProductRepository.findByIdForAdmin(id);
    if (!product) {
      return c.json({ error: 'not_found' }, 404);
    }
    const asset = product.assets.find((a) => a.id === assetId);
    if (!asset) {
      return c.json({ error: 'not_found' }, 404);
    }

    if (typeof deps.uploadAdapter.readObject !== 'function') {
      if (asset.isPublic || asset.storageKey.startsWith('models/')) {
        return c.redirect(
          deps.storageAdapter.resolvePublicUrl(asset.storageKey, {
            version: asset.version,
          }),
          302,
        );
      }
      return c.json(
        {
          error: 'preview_unavailable',
          message: 'Direct preview streaming is unavailable for this storage provider.',
        },
        404,
      );
    }

    const storedInPublicRoot =
      asset.isPublic && !asset.storageKey.startsWith('staging/') && !asset.storageKey.startsWith('private/');
    try {
      const bytes = await deps.uploadAdapter.readObject(asset.storageKey, {
        isPublic: storedInPublicRoot,
      });
      return new Response(Buffer.from(bytes), {
        status: 200,
        headers: {
          'Content-Type': getContentTypeForFormat(asset.format),
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      return c.json({ error: 'not_found' }, 404);
    }
  });

  app.post('/:id/assets/:assetId/approve', async (c) => {
    const id = c.req.param('id');
    const assetId = c.req.param('assetId');
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = parseWithSchema(approveProductAssetInputSchema, body);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid approval payload.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const product = await deps.adminProductRepository.findByIdForAdmin(id);
    if (!product) {
      return c.json(
        { error: 'not_found', message: `Product "${id}" not found.` },
        404,
      );
    }
    const target = product.assets.find((a) => a.id === assetId);
    if (!target) {
      return c.json(
        { error: 'not_found', message: `Asset "${assetId}" not found.` },
        404,
      );
    }

    let promotion: {expectedKey: string; storageKey: string} | undefined;
    if (parsed.data.approved && !(target.isPublic && target.stage === 'ar_ready')) {
      const storage = deps.uploadAdapter;
      const releaseId = parsed.data.releaseId;
      if (releaseId && product.assets.some(asset => asset.id !== target.id &&
        asset.variantId === target.variantId && asset.format === target.format && asset.releaseId === releaseId)) {
        return c.json({error: 'release_format_conflict', message: 'Choose a new release ID for the replacement export.'}, 409);
      }
      if (target.status !== 'ready' || !target.storageKey.startsWith('staging/') || !storage.readObject || !target.checksum) {
        return c.json({error: 'invalid_staging_state', message: 'Upload a private staged export before approval.'}, 409);
      }
      const key = `models/releases/${target.id}/v${target.version}${getExtensionForFormat(target.format)}`;
      try {
        const bytes = await storage.readObject(target.storageKey, {isPublic: false});
        const hash = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');
        if (hash(bytes) !== target.checksum) {
          return c.json({error: 'staging_checksum_mismatch'}, 422);
        }
        const inspection = validate3dAssetUpload({
          format: target.format, bytes,
          expectedDimensions: product.variants.find(variant => variant.id === target.variantId)?.dimensionsOverride ?? product.dimensions,
          storageProvider: deps.storageAdapter.provider,
        });
        const invalidGeometry = target.format === 'glb' &&
          (!inspection.glbMetrics?.boundingBox || inspection.warnings.some(warning =>
            /differs from catalog specification|floor origin|missing min\/max bounds/.test(warning)));
        const invalidArchive = target.format === 'usdz' &&
          (!inspection.usdzMetrics?.hasRootUsd || !inspection.usdzMetrics.isUncompressed);
        if (!inspection.valid || invalidGeometry || invalidArchive) {
          return c.json({error: 'asset_validation_failed', inspection}, 422);
        }
        await storage.putObject(key, bytes, {isPublic: true, contentType: getContentTypeForFormat(target.format)});
        const delivered = storage.provider === 'local'
          ? await storage.readObject(key, {isPublic: true})
          : await readDeliveryAsset(deps.storageAdapter.resolvePublicUrl(key), target.fileSizeBytes);
        if (hash(delivered) !== target.checksum) {
          return c.json({error: 'promotion_verification_failed'}, 502);
        }
      } catch {
        const current = (await deps.adminProductRepository.findByIdForAdmin(id))?.assets.find(asset => asset.id === assetId);
        if (current?.isPublic && current.storageKey === key) {
          const asset = resolveAdminProductUrls({ ...product, assets: [current] }, deps).assets[0];
          return c.json({asset});
        }
        return c.json({error: 'promotion_failed', message: 'Storage promotion failed. Retry approval.'}, 502);
      }
      promotion = {expectedKey: target.storageKey, storageKey: key};
    }
    const finalAsset = await deps.adminProductRepository.approveAsset(id, assetId, parsed.data, promotion);
    if (!finalAsset) return c.json({error: 'not_found'}, 404);
    if (promotion && finalAsset.isPublic && finalAsset.storageKey === promotion.storageKey) {
      // The committed asset no longer points to this uniquely reserved private key.
      await deps.uploadAdapter.deleteObject?.(promotion.expectedKey, {isPublic: false}).catch(() => undefined);
    }

    const resolvedAsset = resolveAdminProductUrls(
      { ...product, assets: [finalAsset] },
      deps,
    ).assets[0]!;

    return c.json({ asset: resolvedAsset });
  });

  app.delete('/:id/assets/:assetId', async (c) => {
    const id = c.req.param('id');
    const assetId = c.req.param('assetId');
    const result = await deps.adminProductRepository.deleteAsset(id, assetId);
    if (!result.deleted) {
      return c.json(
        { error: 'not_found', message: `Asset "${assetId}" not found.` },
        404,
      );
    }

    if (
      result.retiredStorageKey &&
      !result.stillReferenced &&
      typeof deps.uploadAdapter.deleteObject === 'function'
    ) {
      const wasPublicRoot =
        !result.retiredStorageKey.startsWith('staging/') &&
        !result.retiredStorageKey.startsWith('private/');
      await deps.uploadAdapter
        .deleteObject(result.retiredStorageKey, { isPublic: wasPublicRoot })
        .catch(() => undefined);
    }

    return c.json({ deleted: true });
  });

  app.post('/:id/images', async (c) => {
    if (activeUploads >= MAX_CONCURRENT_UPLOADS) {
      return c.json(
        {
          error: 'too_many_uploads',
          message: 'Upload concurrency limit reached. Retry in a few seconds.',
        },
        429,
        { 'Retry-After': '5' },
      );
    }

    activeUploads++;
    try {
      const id = c.req.param('id');
      const product = await deps.adminProductRepository.findByIdForAdmin(id);
      if (!product) {
        return c.json(
          { error: 'not_found', message: `Product "${id}" not found.` },
          404,
        );
      }

      const maxImageBytes =
        (deps.storageAdapter.provider === 'cloudinary'
          ? deps.config.cloudinaryMaxRawMb
          : 20) *
        1024 *
        1024;

      let formData: FormData;
      try {
        formData = await readBoundedFormData(
          c,
          maxImageBytes + MULTIPART_OVERHEAD_BYTES,
        );
      } catch (err) {
        if (err instanceof PayloadTooLargeError) {
          return c.json(
            { error: 'payload_too_large', message: err.message },
            413,
          );
        }
        return c.json(
          {
            error: 'validation_error',
            message: 'Expected multipart/form-data with "file" and "role".',
          },
          400,
        );
      }

      const parsedRole = parseWithSchema(imageRoleSchema, formData.get('role'));
      if (!parsedRole.ok) {
        return c.json(
          {
            error: 'validation_error',
            message: 'Invalid image role.',
            issues: parsedRole.issues,
          },
          400,
        );
      }

      const fileEntry = formData.get('file');
      if (!(fileEntry instanceof File)) {
        return c.json(
          {
            error: 'validation_error',
            message: 'Form field "file" must be an image file upload.',
          },
          400,
        );
      }

      const bytes = new Uint8Array(await fileEntry.arrayBuffer());
      if (bytes.byteLength === 0 || bytes.byteLength > maxImageBytes) {
        return c.json(
          {
            error: 'validation_error',
            message: `Image size must be between 1 byte and ${Math.round(maxImageBytes / (1024 * 1024))} MB.`,
          },
          400,
        );
      }

      let decodedImage;
      try {
        decodedImage = inspectRasterImageBytes(bytes);
        // Force a full bounded pixel decode before accepting original bytes.
        await sharp(bytes, {failOn: 'warning', limitInputPixels: 24_000_000}).raw().toBuffer();
      } catch (err) {
        return c.json(
          {
            error: 'validation_error',
            message:
              err instanceof Error
                ? err.message
                : 'Uploaded image could not be decoded as JPEG, PNG, or WebP.',
          },
          400,
        );
      }

      const rawAlt = formData.get('alt');
      const alt =
        typeof rawAlt === 'string' && rawAlt.trim().length > 0
          ? rawAlt.trim().slice(0, 240)
          : `${product.name} ${parsedRole.data} view`;

      const rawVariantId = formData.get('variantId');
      const variantId =
        typeof rawVariantId === 'string' && rawVariantId.trim().length > 0
          ? rawVariantId.trim()
          : undefined;

      if (variantId && !product.variants.some((v) => v.id === variantId)) {
        return c.json(
          {
            error: 'unprocessable_entity',
            message: `Variant "${variantId}" does not belong to product "${product.id}".`,
          },
          422,
        );
      }

      const storageKey = buildProductImageKey({
        productSlug: product.slug,
        role: parsedRole.data,
        extension: decodedImage.extension,
        uniqueId: randomUUID().slice(0, 10),
      });

      await deps.uploadAdapter.putObject(storageKey, bytes, {
        isPublic: true,
        contentType: decodedImage.contentType,
      });

      const nextSortOrder =
        product.images.reduce((max, img) => Math.max(max, img.sortOrder), 0) +
        1;

      try {
        const registered = await deps.adminProductRepository.registerImage({
          productId: product.id,
          variantId,
          role: parsedRole.data,
          storageKey,
          url: '',
          alt,
          width: decodedImage.width,
          height: decodedImage.height,
          sortOrder: nextSortOrder,
        });

        return c.json(
          {
            image: {
              ...registered,
              url: deps.storageAdapter.resolvePublicUrl(registered.storageKey),
            },
          },
          201,
        );
      } catch (dbErr) {
        if (typeof deps.uploadAdapter.deleteObject === 'function') {
          await deps.uploadAdapter
            .deleteObject(storageKey, { isPublic: true })
            .catch(() => undefined);
        }
        throw dbErr;
      }
    } finally {
      activeUploads = Math.max(0, activeUploads - 1);
    }
  });

  app.patch('/:id/images/:imageId', async (c) => {
    const id = c.req.param('id');
    const imageId = c.req.param('imageId');
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = parseWithSchema(updateProductImageInputSchema, body);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid image update payload.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const updated = await deps.adminProductRepository.updateImage(
      id,
      imageId,
      parsed.data,
    );
    if (!updated) {
      return c.json(
        { error: 'not_found', message: `Image "${imageId}" not found.` },
        404,
      );
    }

    return c.json({
      image: {
        ...updated,
        url: updated.url || deps.storageAdapter.resolvePublicUrl(updated.storageKey),
      },
    });
  });

  app.put('/:id/images/order', async (c) => {
    const id = c.req.param('id');
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = parseWithSchema(reorderImagesInputSchema, body);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid image order payload.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const images = await deps.adminProductRepository.reorderImages(
      id,
      parsed.data.orderedImageIds,
    );
    return c.json({
      images: images.map((img) => ({
        ...img,
        url: img.url || deps.storageAdapter.resolvePublicUrl(img.storageKey),
      })),
    });
  });

  app.delete('/:id/images/:imageId', async (c) => {
    const id = c.req.param('id');
    const imageId = c.req.param('imageId');
    const result = await deps.adminProductRepository.deleteImage(id, imageId);
    if (!result.deleted) {
      return c.json(
        { error: 'not_found', message: `Image "${imageId}" not found.` },
        404,
      );
    }

    if (
      result.deletedStorageKey &&
      !result.stillReferenced &&
      typeof deps.uploadAdapter.deleteObject === 'function'
    ) {
      await deps.uploadAdapter
        .deleteObject(result.deletedStorageKey, { isPublic: true })
        .catch(() => undefined);
    }

    return c.json({ deleted: true });
  });

  return app;
}
