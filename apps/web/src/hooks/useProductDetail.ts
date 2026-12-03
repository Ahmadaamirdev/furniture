import { useCallback, useEffect, useState } from 'react';
import type { Category, StorefrontProduct } from '@furniture/types';
import { categoryRepository, productRepository } from '../lib/repositories';

interface ProductDetailState {
  readonly product: StorefrontProduct | null;
  readonly category: Category | null;
  readonly isLoading: boolean;
  readonly error: string | null;
}

export function useProductDetail(slug: string) {
  const [state, setState] = useState<ProductDetailState>({
    product: null,
    category: null,
    isLoading: true,
    error: null,
  });

  const fetchProduct = useCallback(async (targetSlug: string) => {
    setState({
      product: null,
      category: null,
      isLoading: true,
      error: null,
    });

    try {
      const product = await productRepository.findBySlug(targetSlug);
      if (!product) {
        setState({
          product: null,
          category: null,
          isLoading: false,
          error: `Furniture piece "${targetSlug}" could not be found.`,
        });
        return;
      }

      const categories = await categoryRepository.findAll();
      const category =
        categories.find((cat) => cat.id === product.categoryId) ?? null;

      setState({
        product,
        category,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      setState({
        product: null,
        category: null,
        isLoading: false,
        error:
          err instanceof Error
            ? err.message
            : 'Failed to load product details.',
      });
    }
  }, []);

  useEffect(() => {
    void fetchProduct(slug);
  }, [slug, fetchProduct]);

  return {
    ...state,
    reload: () => void fetchProduct(slug),
  };
}
