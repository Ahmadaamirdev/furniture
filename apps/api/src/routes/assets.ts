import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Hono } from 'hono';
import { isPublicStorageKey, normalizeStorageKey } from '@furniture/storage';
import type { ApiDependencies } from '../container';

const MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.glb': 'model/gltf-binary',
  '.usdz': 'model/vnd.usdz+zip',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

/**
 * Local static asset delivery route for `/assets/*` during prototype development.
 * Explicitly blocks non-public keys (`.blend`, `private/`, `..`) before reading disk.
 */
export function createLocalAssetRoutes(deps: ApiDependencies): Hono {
  const app = new Hono();
  const publicRoot = path.resolve(deps.publicAssetDir);

  app.get('/*', async (c) => {
    if (deps.storageAdapter.provider !== 'local') {
      return c.json({ error: 'not_found' }, 404);
    }

    const rawPath = c.req.path.replace(/^\/assets\/?/, '');
    const cleanKey = normalizeStorageKey(rawPath);

    if (!isPublicStorageKey(cleanKey)) {
      return c.json(
        { error: 'forbidden', message: 'Non-public asset access denied.' },
        403,
      );
    }

    const fullPath = path.resolve(publicRoot, cleanKey);
    if (!fullPath.startsWith(publicRoot + path.sep)) {
      return c.json({ error: 'forbidden' }, 403);
    }

    try {
      const content = await readFile(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      const contentType = MIME_BY_EXT[ext] ?? 'application/octet-stream';

      return c.body(content, 200, {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=300',
      });
    } catch {
      return c.json({ error: 'not_found' }, 404);
    }
  });

  return app;
}
