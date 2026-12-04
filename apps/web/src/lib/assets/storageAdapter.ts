import type { AssetStorageAdapter } from '@furniture/types';
import { createAssetStorageAdapter } from '@furniture/storage';
import { publicConfig } from '../config';

export const assetStorage: AssetStorageAdapter = createAssetStorageAdapter({
  provider: publicConfig.storageProvider,
  assetBaseUrl: publicConfig.assetBaseUrl,
});
