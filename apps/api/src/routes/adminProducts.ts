import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { validate3dAssetUpload } from '@furniture/3d';
import { buildProductAssetKey } from '@furniture/storage';
import type { AssetFormat, Product } from '@furniture/types';
import {
  assetFormatSchema,
  createProductInputSchema,
  parseWithSchema,
  updateProductStatusSchema,
} from '@furniture/validation';
import type { ApiDependencies } from '../container';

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
    assets: product.assets.map((asset) => ({
      ...asset,
      url:
        asset.isPublic && asset.format !== 'blender_source'
          ? asset.url ||
            deps.storageAdapter.resolvePublicUrl(asset.storageKey, {
              version: asset.version,
            })
          : '',
    })),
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

export function createAdminProductRoutes(deps: ApiDependencies): Hono {
  const app = new Hono();

  app.use('*', async (c, next) => {
    const token = deps.config.adminApiToken;
    if (token) {
      const authHeader = c.req.header('Authorization');
      if (authHeader !== `Bearer ${token}`) {
        return c.json(
          { error: 'unauthorized', message: 'Valid admin token required.' },
          401,
        );
      }
    }
    await next();
  });

  app.get('/', async (c) => {
    const items = await deps.adminProductRepository.findAllForAdmin();
    return c.json({
      items: items.map((item) => resolveAdminProductUrls(item, deps)),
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

  app.post('/:id/assets', async (c) => {
    const id = c.req.param('id');
    const product = await deps.adminProductRepository.findByIdForAdmin(id);
    if (!product) {
      return c.json(
        { error: 'not_found', message: `Product "${id}" not found.` },
        404,
      );
    }

    const formData = await c.req.formData().catch(() => null);
    if (!formData) {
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

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    const format = parsedFormat.data;
    const maxPublicBytes =
      deps.storageAdapter.provider === 'cloudinary'
        ? deps.config.cloudinaryMaxRawMb * 1024 * 1024
        : undefined;

    const inspection = validate3dAssetUpload({
      format,
      bytes,
      expectedDimensions: product.dimensions,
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

    const existingForFormat = product.assets.filter(
      (asset) => asset.format === format,
    );
    const nextVersion =
      existingForFormat.reduce((max, a) => Math.max(max, a.version), 0) + 1;

    const storageKey = buildProductAssetKey({
      productSlug: product.slug,
      format,
      version: nextVersion,
      filename: fileEntry.name || `${product.slug}.${format}`,
    });

    const isPublic = format !== 'blender_source';
    await deps.uploadAdapter.putObject(storageKey, bytes, {
      isPublic,
      contentType: getContentTypeForFormat(format),
    });

    const checksum = createHash('sha256').update(bytes).digest('hex');

    const registered = await deps.adminProductRepository.registerAsset({
      productId: product.id,
      variantId,
      format,
      storageKey,
      url: '',
      version: nextVersion,
      fileSizeBytes: bytes.byteLength,
      status: 'ready',
      stage: isPublic ? 'ar_ready' : 'blender_optimized',
      isPublic,
      checksum,
    });

    const resolvedAsset = {
      ...registered,
      url: isPublic
        ? deps.storageAdapter.resolvePublicUrl(registered.storageKey, {
            version: registered.version,
          })
        : '',
    };

    return c.json(
      {
        asset: resolvedAsset,
        inspection,
      },
      201,
    );
  });

  return app;
}
