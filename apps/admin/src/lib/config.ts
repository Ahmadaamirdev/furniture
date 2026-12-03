import { createPublicConfig } from '@furniture/config';

const parsed = createPublicConfig(import.meta.env);

export const adminConfig = {
  ...parsed,
  apiBaseUrl: parsed.apiBaseUrl || 'http://localhost:4000',
} as const;
