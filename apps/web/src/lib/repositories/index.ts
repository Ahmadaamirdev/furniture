import 'server-only';
import { resolveStorefrontApiUrl } from './storefrontApiUrl';
import type { CategoryRepository, ProductRepository } from '@furniture/types';
import {
  SeedCategoryRepository,
  SeedProductRepository,
} from '@furniture/database/seed';
import {
  ApiCategoryRepository,
  ApiProductRepository,
} from './apiProductRepository';

export function getStorefrontRepositories(): {
  productRepository: ProductRepository;
  categoryRepository: CategoryRepository;
} {
  const apiUrl = resolveStorefrontApiUrl(process.env);
  if (apiUrl) {
    const { origin, pathname } = new URL(apiUrl);
    return {
      productRepository: new ApiProductRepository(origin + pathname),
      categoryRepository: new ApiCategoryRepository(origin + pathname),
    };
  }

  const demoMode = process.env.STOREFRONT_DEMO_MODE ?? process.env.VITE_DEMO_MODE;
  if (process.env.NODE_ENV === 'production' && demoMode !== 'true') {
    throw new Error('Configure STOREFRONT_API_URL or explicitly enable STOREFRONT_DEMO_MODE.');
  }

  return {
    productRepository: new SeedProductRepository(),
    categoryRepository: new SeedCategoryRepository(),
  };
}
