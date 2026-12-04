import { Hono } from 'hono';
import { getPrismaClient } from '@furniture/database';
import { createLocalAssetRoutes } from './assets';
import { readDeliveryAsset } from './assetDelivery';
import type { ApiDependencies } from '../container';

export function createHealthRoutes(deps: ApiDependencies): Hono {
  const app = new Hono();

  const provider = deps.storageAdapter.provider;
  const maxPublicAssetMb =
    provider === 'cloudinary' ? deps.config.cloudinaryMaxRawMb : 50;

  const supportsPrivateArchiveUpload =
    provider === 'local' ||
    ((provider === 'r2' || provider === 'hybrid') &&
      Boolean(
        deps.config.r2PrivateBucketName &&
          deps.config.r2PrivateBucketName !== deps.config.r2BucketName,
      ));

  const supportsPublicUpload = provider !== 's3';

  app.get('/', (c) => {
    return c.json({
      status: 'ok',
      service: 'furniture-api',
      dataSource: deps.dataSource,
      storageProvider: provider,
      maxPublicAssetMb,
      supportsPublicUpload,
      supportsModelUpload: supportsPrivateArchiveUpload,
      supportsPrivateArchiveUpload,
      requiresAdminAuth:
        Boolean(deps.config.adminApiToken) ||
        !(
          deps.config.nodeEnv !== 'production' &&
          deps.config.allowInsecureDemoAdmin
        ),
    });
  });

  app.get('/live', (c) => {
    return c.json({
      status: 'ok',
      service: 'furniture-api',
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  app.get('/ready', async (c) => {
    const checks: Record<string, { ok: boolean; detail?: string }> = {};

    if (deps.dataSource === 'postgresql') {
      try {
        await getPrismaClient().$queryRaw`SELECT 1`;
        checks.database = { ok: true };
      } catch {
        checks.database = {
          ok: false,
          detail:
            'Database connectivity check failed.',
        };
      }
    } else {
      checks.database = {
        ok: deps.config.nodeEnv !== 'production',
        detail: 'Running in in-memory seed mode.',
      };
    }

    try {
      const key = deps.config.storageReadinessKey ?? (provider === 'local' ? 'images/soren-bench-primary.svg' : undefined);
      if (!key) throw new Error('Missing storage probe key.');
      if (provider === 'local') {
        const path = new URL(deps.storageAdapter.resolvePublicUrl(key), c.req.url).pathname;
        const response = await new Hono().route('/assets', createLocalAssetRoutes(deps))
          .request(path, {headers: {Range: 'bytes=0-0'}});
        if (response.status !== 206 || (await response.arrayBuffer()).byteLength !== 1) {
          throw new Error('Local asset delivery probe failed.');
        }
      } else {
        await readDeliveryAsset(deps.storageAdapter.resolvePublicUrl(key), 1, true);
      }
      checks.storage = {ok: true};
    } catch {
      checks.storage = {ok: false, detail: 'Storage delivery probe failed.'};
    }

    const allHealthy = Object.values(checks).every((entry) => entry.ok);
    return c.json(
      {
        status: allHealthy ? 'ready' : 'degraded',
        service: 'furniture-api',
        dataSource: deps.dataSource,
        storageProvider: provider,
        checks,
      },
      allHealthy ? 200 : 503,
    );
  });

  return app;
}
