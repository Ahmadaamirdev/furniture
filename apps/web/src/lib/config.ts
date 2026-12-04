import { createPublicConfig } from '@furniture/config';

export const publicConfig = createPublicConfig({
  VITE_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  VITE_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  VITE_ASSET_BASE_URL: process.env.NEXT_PUBLIC_ASSET_BASE_URL,
  VITE_STORAGE_PROVIDER: process.env.NEXT_PUBLIC_STORAGE_PROVIDER,
  VITE_ENABLE_AR: process.env.NEXT_PUBLIC_ENABLE_AR,
});
