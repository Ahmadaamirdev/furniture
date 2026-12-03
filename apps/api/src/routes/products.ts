import { Hono } from 'hono';
import { z } from 'zod';
import { CATALOGUE_DEFAULTS } from '@furniture/config';
import { resolveStorefrontProductUrls } from '@furniture/storage';
import { parseWithSchema, productQueryFilterSchema } from '@furniture/validation';
import type { ApiDependencies } from '../container';

const productListQuerySchema = productQueryFilterSchema.and(
  z.object({
    page: z.coerce
      .number()
      .int()
      .min(1)
      .default(1),
    pageSize: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(CATALOGUE_DEFAULTS.defaultPageSize),
  }),
);

export function createProductRoutes(deps: ApiDependencies): Hono {
  const app = new Hono();

  app.get('/', async (c) => {
    const raw = c.req.query();
    const normalizedInput = {
      categorySlug: raw.categorySlug || undefined,
      search: raw.search || undefined,
      status: raw.status || undefined,
      arOnly:
        raw.arOnly === 'true'
          ? true
          : raw.arOnly === 'false'
            ? false
            : undefined,
      sortBy: raw.sortBy || undefined,
      page: raw.page,
      pageSize: raw.pageSize,
    };

    const parsed = parseWithSchema(productListQuerySchema, normalizedInput);
    if (!parsed.ok) {
      return c.json(
        {
          error: 'validation_error',
          message: 'Invalid product query parameters.',
          issues: parsed.issues,
        },
        400,
      );
    }

    const { page, pageSize, ...filter } = parsed.data;
    const result = await deps.productRepository.findMany(filter, {
      page,
      pageSize,
    });

    return c.json({
      ...result,
      items: result.items.map((product) =>
        resolveStorefrontProductUrls(product, deps.storageAdapter),
      ),
    });
  });

  app.get('/:slug', async (c) => {
    const slug = c.req.param('slug');
    const product = await deps.productRepository.findBySlug(slug);
    if (!product) {
      return c.json(
        { error: 'not_found', message: `Product "${slug}" not found.` },
        404,
      );
    }

    return c.json({
      item: resolveStorefrontProductUrls(product, deps.storageAdapter),
    });
  });

  return app;
}
