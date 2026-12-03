import type { CategoryRepository, ProductRepository } from '@furniture/types';
import {
  SeedCategoryRepository,
  SeedProductRepository,
} from '@furniture/database/seed';
import { publicConfig } from '../config';
import {
  ApiCategoryRepository,
  ApiProductRepository,
} from './apiProductRepository';

/**
 * Central data-access composition root for the web client.
 * Uses `apps/api` when `VITE_API_BASE_URL` is set; otherwise falls back to
 * the shared seed repository so standalone frontend development stays instant.
 */
export const productRepository: ProductRepository = publicConfig.apiBaseUrl
  ? new ApiProductRepository(publicConfig.apiBaseUrl)
  : new SeedProductRepository();

export const categoryRepository: CategoryRepository = publicConfig.apiBaseUrl
  ? new ApiCategoryRepository(publicConfig.apiBaseUrl)
  : new SeedCategoryRepository();
