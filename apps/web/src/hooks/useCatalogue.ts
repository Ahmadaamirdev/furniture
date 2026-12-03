import { useCallback, useEffect, useState } from 'react';
import type {
  Category,
  ProductQueryFilter,
  StorefrontProduct,
} from '@furniture/types';
import { categoryRepository, productRepository } from '../lib/repositories';

interface CatalogueState {
  readonly products: readonly StorefrontProduct[];
  readonly categories: readonly Category[];
  readonly total: number;
  readonly isLoading: boolean;
  readonly error: string | null;
}

export function useCatalogue(initialFilter: ProductQueryFilter = {}) {
  const [filter, setFilter] = useState<ProductQueryFilter>(initialFilter);
  const [state, setState] = useState<CatalogueState>({
    products: [],
    categories: [],
    total: 0,
    isLoading: true,
    error: null,
  });

  const loadCatalogue = useCallback(async (activeFilter: ProductQueryFilter) => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const [categories, result] = await Promise.all([
        categoryRepository.findAll(),
        productRepository.findMany(activeFilter),
      ]);
      setState({
        products: result.items,
        categories,
        total: result.total,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error:
          err instanceof Error
            ? err.message
            : 'Unable to load furniture catalogue.',
      }));
    }
  }, []);

  useEffect(() => {
    void loadCatalogue(filter);
  }, [filter, loadCatalogue]);

  const reload = useCallback(() => {
    void loadCatalogue(filter);
  }, [filter, loadCatalogue]);

  return {
    ...state,
    filter,
    setFilter,
    reload,
  };
}
