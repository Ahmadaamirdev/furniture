import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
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
 * Explicitly blocks non-public keys (`.blend`, `private/`, `staging/`, `..`)
 * before touching disk, streams bytes, and supports HTTP Range requests for 3D models.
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

    let fileStat;
    try {
      fileStat = await stat(fullPath);
      if (!fileStat.isFile()) {
        return c.json({ error: 'not_found' }, 404);
      }
    } catch {
      return c.json({ error: 'not_found' }, 404);
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_BY_EXT[ext] ?? 'application/octet-stream';
    const totalSize = fileStat.size;
    const baseHeaders: Record<string, string> = {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    };

    if (ext === '.svg') {
      baseHeaders['Content-Security-Policy'] =
        "default-src 'none'; style-src 'unsafe-inline'; sandbox";
    }

    const rangeHeader = c.req.header('Range');
    if (rangeHeader && rangeHeader.startsWith('bytes=') && totalSize > 0) {
      const [startStr, endStr] = rangeHeader.slice(6).split('-');
      const start = startStr ? Number.parseInt(startStr, 10) : 0;
      const end = endStr
        ? Math.min(totalSize - 1, Number.parseInt(endStr, 10))
        : totalSize - 1;

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 0 ||
        end < start ||
        start >= totalSize
      ) {
        return new Response(null, {
          status: 416,
          headers: { 'Content-Range': `bytes */${totalSize}` },
        });
      }

      const stream = Readable.toWeb(
        createReadStream(fullPath, { start, end }),
      ) as ReadableStream;
      return new Response(stream, {
        status: 206,
        headers: {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Content-Length': String(end - start + 1),
        },
      });
    }

    const stream = Readable.toWeb(createReadStream(fullPath)) as ReadableStream;
    return new Response(stream, {
      status: 200,
      headers: {
        ...baseHeaders,
        'Content-Length': String(totalSize),
      },
    });
  });

  return app;
}
