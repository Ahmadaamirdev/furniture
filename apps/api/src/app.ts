import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { DomainError } from '@furniture/validation';
import type { ApiDependencies } from './container';
import { createApiDependencies } from './container';
import { createAdminProductRoutes } from './routes/adminProducts';
import { createLocalAssetRoutes } from './routes/assets';
import { createCategoryRoutes } from './routes/categories';
import { createHealthRoutes } from './routes/health';
import { createProductRoutes } from './routes/products';

export function createApiApp(
  deps: ApiDependencies = createApiDependencies(),
): Hono {
  const app = new Hono();

  const vercelOrigins = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .filter((host): host is string => Boolean(host && host.trim()))
    .map((host) => `https://${host.trim()}`);

  const allowedOrigins = Array.from(
    new Set(
      deps.config.nodeEnv === 'production'
        ? [deps.config.publicAppUrl, deps.config.adminAppUrl, ...vercelOrigins]
        : [
            deps.config.publicAppUrl,
            deps.config.adminAppUrl,
            ...vercelOrigins,
            'http://localhost:5173',
            'http://localhost:5174',
          ],
    ),
  );

  app.use('*', async (c, next) => {
    const requestId = c.req.header('X-Request-Id') || randomUUID();
    c.header('X-Request-Id', requestId);
    c.header('X-Content-Type-Options', 'nosniff');
    await next();
  });

  app.use(
    '/health*',
    cors({
      origin: allowedOrigins,
      allowMethods: ['GET', 'OPTIONS'],
    }),
  );

  app.use(
    '/api/*',
    cors({
      origin: allowedOrigins,
      allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    }),
  );

  app.use(
    '/assets/*',
    cors({
      origin: '*',
      allowMethods: ['GET', 'HEAD', 'OPTIONS'],
    }),
  );

  app.onError((err, c) => {
    const requestId = c.res.headers.get('X-Request-Id') ?? 'unknown';
    if (err instanceof DomainError) {
      return c.json(
        {
          error: err.code.toLowerCase(),
          message: err.message,
          issues: err.issues,
          requestId,
        },
        err.httpStatus as 400 | 403 | 404 | 409 | 422,
      );
    }

    console.error(`[api] unhandled error (requestId=${requestId}):`, err);
    return c.json(
      {
        error: 'internal_error',
        message: 'An unexpected error occurred while processing the request.',
        requestId,
      },
      500,
    );
  });

  app.notFound((c) => {
    return c.json(
      { error: 'not_found', message: `Route "${c.req.path}" not found.` },
      404,
    );
  });

  const healthRoutes = createHealthRoutes(deps);
  app.route('/health', healthRoutes);
  app.route('/api/health', healthRoutes);
  app.route('/assets', createLocalAssetRoutes(deps));
  app.route('/api/v1/categories', createCategoryRoutes(deps));
  app.route('/api/v1/products', createProductRoutes(deps));
  app.route('/api/v1/admin/products', createAdminProductRoutes(deps));

  return app;
}
