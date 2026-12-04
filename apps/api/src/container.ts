import path from 'node:path';
import type {
  AdminProductRepository,
  AssetStorageAdapter,
  CategoryRepository,
  ProductRepository,
  StorageUploadAdapter,
} from '@furniture/types';
import type { ServerAppConfig } from '@furniture/config';
import {
  PrismaAdminProductRepository,
  PrismaCategoryRepository,
  PrismaProductRepository,
  SeedAdminProductRepository,
  SeedCatalogStore,
  SeedCategoryRepository,
  SeedProductRepository,
} from '@furniture/database';
import { createAssetStorageAdapter } from '@furniture/storage';
import {
  createStorageUploadAdapter,
  parseCloudinaryUrl,
} from '@furniture/storage/server';
import { serverConfig } from './config';

export type DataSourceMode = 'postgresql' | 'seed';

export interface ApiDependencies {
  readonly dataSource: DataSourceMode;
  readonly productRepository: ProductRepository;
  readonly adminProductRepository: AdminProductRepository;
  readonly categoryRepository: CategoryRepository;
  readonly storageAdapter: AssetStorageAdapter;
  readonly uploadAdapter: StorageUploadAdapter;
  readonly publicAssetDir: string;
  readonly privateAssetDir: string;
  readonly config: ServerAppConfig;
}

export function assertRuntimeConfigSafety(config: ServerAppConfig): void {
  if (config.nodeEnv === 'production') {
    if (!config.adminApiToken) {
      throw new Error(
        'Production startup refused: ADMIN_API_TOKEN must be configured.',
      );
    }
    if (config.allowInsecureDemoAdmin) {
      throw new Error(
        'Production startup refused: ALLOW_INSECURE_DEMO_ADMIN cannot be enabled in production.',
      );
    }
    if (config.useSeedData || !config.databaseUrl) {
      throw new Error(
        'Production startup refused: durable DATABASE_URL is required and USE_SEED_DATA must be false.',
      );
    }
    if (config.storageProvider === 'local') {
      throw new Error(
        'Production startup refused: volatile STORAGE_PROVIDER="local" is not supported in production.',
      );
    }
    if (config.storageProvider === 's3') {
      throw new Error(
        'Production startup refused: STORAGE_PROVIDER="s3" upload adapter is not implemented.',
      );
    }
  }
}

function resolveDefaultAssetDirs(config: ServerAppConfig) {
  const repoRoot = path.resolve(import.meta.dirname, '../../..');
  return {
    publicAssetDir:
      config.localPublicAssetDir ??
      path.join(repoRoot, 'apps', 'web', 'public', 'assets'),
    privateAssetDir:
      config.localPrivateAssetDir ??
      path.join(repoRoot, '.storage', 'private'),
  };
}

export function createApiDependencies(
  config: ServerAppConfig = serverConfig,
): ApiDependencies {
  assertRuntimeConfigSafety(config);

  const { publicAssetDir, privateAssetDir } = resolveDefaultAssetDirs(config);

  const effectiveAssetBaseUrl =
    config.assetBaseUrl ||
    ((config.storageProvider === 'cloudinary' ||
      config.storageProvider === 'hybrid') &&
    config.cloudinaryUrl
      ? `https://res.cloudinary.com/${parseCloudinaryUrl(config.cloudinaryUrl).cloudName}`
      : '');

  const storageAdapter = createAssetStorageAdapter({
    provider: config.storageProvider,
    assetBaseUrl: effectiveAssetBaseUrl,
    r2PublicBaseUrl: config.r2PublicBaseUrl,
  });

  const uploadAdapter = createStorageUploadAdapter({
    provider: config.storageProvider,
    publicRootDir: publicAssetDir,
    privateRootDir: privateAssetDir,
    cloudinaryUrl: config.cloudinaryUrl,
    r2: {
      accountId: config.r2AccountId,
      bucketName: config.r2BucketName,
      privateBucketName: config.r2PrivateBucketName,
      privacyApiToken: config.r2PrivacyApiToken,
      accessKeyId: config.r2AccessKeyId,
      secretAccessKey: config.r2SecretAccessKey,
    },
  });

  const usePostgres = Boolean(config.databaseUrl) && !config.useSeedData;

  if (usePostgres) {
    return {
      dataSource: 'postgresql',
      productRepository: new PrismaProductRepository(),
      adminProductRepository: new PrismaAdminProductRepository(),
      categoryRepository: new PrismaCategoryRepository(),
      storageAdapter,
      uploadAdapter,
      publicAssetDir,
      privateAssetDir,
      config,
    };
  }

  const sharedStore = new SeedCatalogStore();

  return {
    dataSource: 'seed',
    productRepository: new SeedProductRepository(sharedStore),
    adminProductRepository: new SeedAdminProductRepository(sharedStore),
    categoryRepository: new SeedCategoryRepository(sharedStore),
    storageAdapter,
    uploadAdapter,
    publicAssetDir,
    privateAssetDir,
    config,
  };
}
