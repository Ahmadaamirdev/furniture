import { Hono } from 'hono';
import type { ApiDependencies } from '../container';

export function createCategoryRoutes(deps: ApiDependencies): Hono {
  const app = new Hono();

  app.get('/', async (c) => {
    const categories = await deps.categoryRepository.findAll();
    return c.json({ items: categories });
  });

  app.get('/:slug', async (c) => {
    const slug = c.req.param('slug');
    const category = await deps.categoryRepository.findBySlug(slug);
    if (!category) {
      return c.json(
        { error: 'not_found', message: `Category "${slug}" not found.` },
        404,
      );
    }
    return c.json({ item: category });
  });

  return app;
}
