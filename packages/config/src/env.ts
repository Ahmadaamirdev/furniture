import type { StorageProviderKind } from '@furniture/types';
import {
  parseWithSchema,
  publicEnvSchema,
  serverEnvSchema,
} from '@furniture/validation';

export interface PublicAppConfig {
  readonly appName: string;
  readonly appUrl: string;
  readonly apiBaseUrl: string;
  readonly assetBaseUrl: string;
  readonly storageProvider: StorageProviderKind;
  readonly demoMode: boolean;
  readonly enableAr: boolean;
}

export interface ServerAppConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly databaseUrl?: string;
  readonly databaseUrlUnpooled?: string;
  readonly apiPort: number;
  readonly publicAppUrl: string;
  readonly adminAppUrl: string;
  readonly assetBaseUrl: string;
  readonly storageProvider: StorageProviderKind;
  readonly cloudinaryUrl?: string;
  readonly cloudinaryMaxRawMb: number;
  readonly r2AccountId?: string;
  readonly r2BucketName?: string;
  readonly r2PrivacyApiToken?: string;
  readonly storageReadinessKey?: string;
  readonly r2PrivateBucketName?: string;
  readonly r2AccessKeyId?: string;
  readonly r2SecretAccessKey?: string;
  readonly r2PublicBaseUrl?: string;
  readonly adminApiToken?: string;
  readonly allowInsecureDemoAdmin: boolean;
  readonly localPublicAssetDir?: string;
  readonly localPrivateAssetDir?: string;
  readonly useSeedData: boolean;
}

export const CATALOGUE_DEFAULTS = {
  defaultCurrency: 'USD',
  defaultPageSize: 12,
  arScaleMode: 'fixed',
} as const;

/**
 * Parses browser-safe environment configuration without throwing on missing
 * optional prototype values, while validating provided URLs and flags.
 */
export function createPublicConfig(
  rawEnv: Record<string, unknown> = {},
): PublicAppConfig {
  const parsed = parseWithSchema(publicEnvSchema, {
    VITE_APP_NAME: nonEmptyOrUndefined(rawEnv.VITE_APP_NAME),
    VITE_APP_URL: nonEmptyOrUndefined(rawEnv.VITE_APP_URL),
    VITE_API_BASE_URL:
      typeof rawEnv.VITE_API_BASE_URL === 'string'
        ? rawEnv.VITE_API_BASE_URL
        : undefined,
    VITE_ASSET_BASE_URL:
      typeof rawEnv.VITE_ASSET_BASE_URL === 'string'
        ? rawEnv.VITE_ASSET_BASE_URL
        : undefined,
    VITE_STORAGE_PROVIDER: nonEmptyOrUndefined(rawEnv.VITE_STORAGE_PROVIDER),
    VITE_DEMO_MODE: nonEmptyOrUndefined(rawEnv.VITE_DEMO_MODE),
    VITE_ENABLE_AR: nonEmptyOrUndefined(rawEnv.VITE_ENABLE_AR),
  });

  if (!parsed.ok) {
    throw new Error(
      `Invalid public environment configuration: ${parsed.issues.join('; ')}`,
    );
  }

  return {
    appName: parsed.data.VITE_APP_NAME,
    appUrl: trimTrailingSlash(parsed.data.VITE_APP_URL),
    apiBaseUrl: trimTrailingSlash(parsed.data.VITE_API_BASE_URL),
    assetBaseUrl: trimTrailingSlash(parsed.data.VITE_ASSET_BASE_URL),
    storageProvider: parsed.data.VITE_STORAGE_PROVIDER,
    demoMode: parsed.data.VITE_DEMO_MODE,
    enableAr: parsed.data.VITE_ENABLE_AR,
  };
}

/**
 * Parses server-side configuration for future API/database/storage services.
 */
export function createServerConfig(
  rawEnv: Record<string, unknown>,
): ServerAppConfig {
  const parsed = parseWithSchema(serverEnvSchema, {
    NODE_ENV: nonEmptyOrUndefined(rawEnv.NODE_ENV),
    DATABASE_URL: nonEmptyOrUndefined(rawEnv.DATABASE_URL),
    DATABASE_URL_UNPOOLED: nonEmptyOrUndefined(rawEnv.DATABASE_URL_UNPOOLED),
    API_PORT: nonEmptyOrUndefined(rawEnv.API_PORT),
    NEXT_PUBLIC_APP_URL: nonEmptyOrUndefined(rawEnv.NEXT_PUBLIC_APP_URL),
    ADMIN_APP_URL: nonEmptyOrUndefined(rawEnv.ADMIN_APP_URL),
    ASSET_BASE_URL:
      typeof rawEnv.ASSET_BASE_URL === 'string'
        ? rawEnv.ASSET_BASE_URL
        : undefined,
    STORAGE_PROVIDER: nonEmptyOrUndefined(rawEnv.STORAGE_PROVIDER),
    CLOUDINARY_URL: nonEmptyOrUndefined(rawEnv.CLOUDINARY_URL),
    CLOUDINARY_MAX_RAW_MB: nonEmptyOrUndefined(rawEnv.CLOUDINARY_MAX_RAW_MB),
    R2_ACCOUNT_ID: nonEmptyOrUndefined(rawEnv.R2_ACCOUNT_ID),
    R2_BUCKET_NAME: nonEmptyOrUndefined(rawEnv.R2_BUCKET_NAME),
    R2_PRIVACY_API_TOKEN: nonEmptyOrUndefined(rawEnv.R2_PRIVACY_API_TOKEN),
    STORAGE_READINESS_KEY: nonEmptyOrUndefined(rawEnv.STORAGE_READINESS_KEY),
    R2_PRIVATE_BUCKET_NAME: nonEmptyOrUndefined(rawEnv.R2_PRIVATE_BUCKET_NAME),
    R2_ACCESS_KEY_ID: nonEmptyOrUndefined(rawEnv.R2_ACCESS_KEY_ID),
    R2_SECRET_ACCESS_KEY: nonEmptyOrUndefined(rawEnv.R2_SECRET_ACCESS_KEY),
    R2_PUBLIC_BASE_URL: nonEmptyOrUndefined(rawEnv.R2_PUBLIC_BASE_URL),
    ADMIN_API_TOKEN: nonEmptyOrUndefined(rawEnv.ADMIN_API_TOKEN),
    ALLOW_INSECURE_DEMO_ADMIN: nonEmptyOrUndefined(
      rawEnv.ALLOW_INSECURE_DEMO_ADMIN,
    ),
    LOCAL_PUBLIC_ASSET_DIR: nonEmptyOrUndefined(rawEnv.LOCAL_PUBLIC_ASSET_DIR),
    LOCAL_PRIVATE_ASSET_DIR: nonEmptyOrUndefined(
      rawEnv.LOCAL_PRIVATE_ASSET_DIR,
    ),
    USE_SEED_DATA: nonEmptyOrUndefined(rawEnv.USE_SEED_DATA),
  });

  if (!parsed.ok) {
    throw new Error(
      `Invalid server environment configuration: ${parsed.issues.join('; ')}`,
    );
  }

  return {
    nodeEnv: parsed.data.NODE_ENV,
    databaseUrl: parsed.data.DATABASE_URL,
    databaseUrlUnpooled: parsed.data.DATABASE_URL_UNPOOLED,
    apiPort: parsed.data.API_PORT,
    publicAppUrl: trimTrailingSlash(parsed.data.NEXT_PUBLIC_APP_URL),
    adminAppUrl: trimTrailingSlash(parsed.data.ADMIN_APP_URL),
    assetBaseUrl: trimTrailingSlash(parsed.data.ASSET_BASE_URL),
    storageProvider: parsed.data.STORAGE_PROVIDER,
    cloudinaryUrl: parsed.data.CLOUDINARY_URL,
    cloudinaryMaxRawMb: parsed.data.CLOUDINARY_MAX_RAW_MB,
    r2AccountId: parsed.data.R2_ACCOUNT_ID,
    r2BucketName: parsed.data.R2_BUCKET_NAME,
    r2PrivacyApiToken: parsed.data.R2_PRIVACY_API_TOKEN,
    storageReadinessKey: parsed.data.STORAGE_READINESS_KEY,
    r2PrivateBucketName: parsed.data.R2_PRIVATE_BUCKET_NAME,
    r2AccessKeyId: parsed.data.R2_ACCESS_KEY_ID,
    r2SecretAccessKey: parsed.data.R2_SECRET_ACCESS_KEY,
    r2PublicBaseUrl: parsed.data.R2_PUBLIC_BASE_URL
      ? trimTrailingSlash(parsed.data.R2_PUBLIC_BASE_URL)
      : undefined,
    adminApiToken: parsed.data.ADMIN_API_TOKEN,
    allowInsecureDemoAdmin: parsed.data.ALLOW_INSECURE_DEMO_ADMIN,
    localPublicAssetDir: parsed.data.LOCAL_PUBLIC_ASSET_DIR,
    localPrivateAssetDir: parsed.data.LOCAL_PRIVATE_ASSET_DIR,
    useSeedData: parsed.data.USE_SEED_DATA,
  };
}

function nonEmptyOrUndefined(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}
