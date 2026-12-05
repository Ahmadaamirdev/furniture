import { createPublicConfig } from '@furniture/config';

interface ViteMetaEnv {
  readonly DEV?: boolean;
  readonly [key: string]: unknown;
}

const viteEnv: ViteMetaEnv =
  (import.meta as ImportMeta & { readonly env?: ViteMetaEnv }).env ?? {};

const parsed = createPublicConfig(viteEnv);

const isStandaloneViteDev =
  Boolean(viteEnv.DEV) &&
  (typeof window === 'undefined' || window.location.port === '5174');

export const adminConfig = {
  ...parsed,
  // Same-origin relative URLs on Vercel (/api/*); localhost:4000 only in standalone Vite dev (`:5174`).
  apiBaseUrl: parsed.apiBaseUrl || (isStandaloneViteDev ? 'http://localhost:4000' : ''),
} as const;
