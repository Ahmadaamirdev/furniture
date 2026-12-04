import type { ProductQueryFilter } from '@furniture/types';

export type AppRoute =
  | {
      readonly kind: 'catalogue';
      readonly filter: ProductQueryFilter;
      readonly page: number;
    }
  | {
      readonly kind: 'product';
      readonly slug: string;
      readonly variantId?: string;
    };
