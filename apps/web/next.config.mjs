import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Keep the monorepo's root environment available to workspace commands.
for (const filename of ['.env.local', '.env']) {
  const path = fileURLToPath(new URL(`../../${filename}`, import.meta.url));
  if (existsSync(path)) process.loadEnvFile(path);
}

const publicNames = [
  'APP_NAME',
  'APP_URL',
  'ASSET_BASE_URL',
  'STORAGE_PROVIDER',
  'ENABLE_AR',
];

const vercelHost =
  process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
const vercelOrigin = vercelHost ? `https://${vercelHost}` : undefined;

const env = Object.fromEntries(
  publicNames.flatMap((name) => {
    const key = `NEXT_PUBLIC_${name}`;
    const value =
      process.env[key] ??
      process.env[`VITE_${name}`] ??
      (name === 'APP_URL' ? vercelOrigin : undefined);
    return value === undefined ? [] : [[key, value]];
  }),
);

/** @type {import('next').NextConfig} */
const config = {
  env,
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    '@furniture/config',
    '@furniture/database',
    '@furniture/storage',
    '@furniture/types',
    '@furniture/ui',
    '@furniture/validation',
  ],
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
};

export default config;
