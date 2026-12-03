import { Hono } from 'hono';
import { cors } from 'hono/cors';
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

  app.use(
    '/health',
    cors({
      origin: [
        deps.config.publicAppUrl,
        deps.config.adminAppUrl,
        'http://localhost:5173',
        'http://localhost:5174',
      ],
      allowMethods: ['GET', 'OPTIONS'],
    }),
  );

  app.use(
    '/api/*',
    cors({
      origin: [
        deps.config.publicAppUrl,
        deps.config.adminAppUrl,
        'http://localhost:5173',
        'http://localhost:5174',
      ],
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(
    '/assets/*',
    cors({
      origin: '*',
      allowMethods: ['GET', 'OPTIONS'],
    }),
  );

  app.onError((err, c) => {
    console.error('[api] unhandled error:', err);
    return c.json(
      {
        error: 'internal_error',
        message: 'An unexpected error occurred while processing the request.',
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

  app.route('/health', createHealthRoutes(deps));
  app.route('/assets', createLocalAssetRoutes(deps));
  app.route('/api/v1/categories', createCategoryRoutes(deps));
  app.route('/api/v1/products', createProductRoutes(deps));
  app.route('/api/v1/admin/products', createAdminProductRoutes(deps));

  return app;
}
