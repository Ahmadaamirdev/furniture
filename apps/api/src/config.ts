import { createServerConfig } from '@furniture/config';
import { loadWorkspaceEnv } from '@furniture/config/node';

loadWorkspaceEnv(import.meta.dirname);

export const serverConfig = createServerConfig(process.env);
