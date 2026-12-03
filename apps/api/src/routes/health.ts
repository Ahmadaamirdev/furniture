import { Hono } from 'hono';
import type { ApiDependencies } from '../container';

export function createHealthRoutes(deps: ApiDependencies): Hono {
  const app = new Hono();

  const maxPublicAssetMb =
    deps.storageAdapter.provider === 'cloudinary'
      ? deps.config.cloudinaryMaxRawMb
      : 50;

  app.get('/', (c) => {
    return c.json({
      status: 'ok',
      service: 'furniture-api',
      dataSource: deps.dataSource,
      storageProvider: deps.storageAdapter.provider,
      maxPublicAssetMb,
      supportsPrivateArchiveUpload: deps.storageAdapter.provider !== 'cloudinary',
    });
  });

  return app;
}
