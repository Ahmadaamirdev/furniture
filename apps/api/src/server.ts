import { serve } from '@hono/node-server';
import { createApiApp } from './app';
import { serverConfig } from './config';
import { createApiDependencies } from './container';

const deps = createApiDependencies(serverConfig);
const app = createApiApp(deps);

serve(
  {
    fetch: app.fetch,
    port: serverConfig.apiPort,
  },
  (info) => {
    console.info(
      `[api] listening on http://localhost:${info.port} (dataSource=${deps.dataSource}, storage=${deps.storageAdapter.provider})`,
    );
  },
);
