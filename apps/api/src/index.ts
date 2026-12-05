import { Hono } from 'hono';
import { createApiApp } from './app';
import { serverConfig } from './config';
import { createApiDependencies } from './container';

let cachedApp: Hono | null = null;

function getApiApp(): Hono {
  if (!cachedApp) {
    cachedApp = createApiApp(createApiDependencies(serverConfig));
  }
  return cachedApp;
}

/**
 * Vercel Hono service entrypoint (`export default app`).
 * Initialization is deferred to request runtime so service bindings and
 * production environment variables resolve cleanly at runtime rather than build time.
 */
const app = new Hono();
app.all('*', (c) => getApiApp().fetch(c.req.raw));

export default app;
