import { z } from 'zod';
import type {
  Category,
  CategoryRepository,
  PaginatedResult,
  PaginationParams,
  ProductQueryFilter,
  ProductRepository,
  StorefrontProduct,
} from '@furniture/types';
import {
  categorySchema,
  parseWithSchema,
  storefrontProductSchema,
} from '@furniture/validation';

const paginatedProductsResponseSchema = z.object({
  items: z.array(storefrontProductSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalPages: z.number().int().positive(),
});

const singleProductResponseSchema = z.object({
  item: storefrontProductSchema,
});

const categoryListResponseSchema = z.object({
  items: z.array(categorySchema),
});

const singleCategoryResponseSchema = z.object({
  item: categorySchema,
});

async function fetchJson<T>(
  url: string,
  schema: z.ZodType<T>,
  allowNotFound = false,
): Promise<T | null> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (allowNotFound && response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`API request failed (${response.status}): ${url}`);
  }

  const json: unknown = await response.json();
  const parsed = parseWithSchema(schema, json);
  if (!parsed.ok) {
    throw new Error(
      `API response validation failed: ${parsed.issues.join('; ')}`,
    );
  }

  return parsed.data;
}

export class ApiProductRepository implements ProductRepository {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async findMany(
    filter: ProductQueryFilter = {},
    pagination?: PaginationParams,
  ): Promise<PaginatedResult<StorefrontProduct>> {
    const params = new URLSearchParams();
    if (filter.categorySlug) params.set('categorySlug', filter.categorySlug);
    if (filter.search) params.set('search', filter.search);
    if (filter.status) params.set('status', filter.status);
    if (filter.arOnly !== undefined) params.set('arOnly', String(filter.arOnly));
    if (filter.sortBy) params.set('sortBy', filter.sortBy);
    if (pagination?.page !== undefined) {
      params.set('page', String(pagination.page));
    }
    if (pagination?.pageSize !== undefined) {
      params.set('pageSize', String(pagination.pageSize));
    }

    const query = params.toString();
    const url = `${this.baseUrl}/api/v1/products${query ? `?${query}` : ''}`;
    const result = await fetchJson(url, paginatedProductsResponseSchema);
    if (!result) {
      throw new Error('Unexpected empty response from product list endpoint.');
    }
    return result;
  }

  async findBySlug(slug: string): Promise<StorefrontProduct | null> {
    const url = `${this.baseUrl}/api/v1/products/${encodeURIComponent(slug)}`;
    const result = await fetchJson(url, singleProductResponseSchema, true);
    return result ? result.item : null;
  }

  async findById(id: string): Promise<StorefrontProduct | null> {
    // Future dedicated ID endpoint; for now lookup from list/slug if needed.
    const page = await this.findMany({}, { page: 1, pageSize: 100 });
    return page.items.find((item) => item.id === id) ?? null;
  }
}

export class ApiCategoryRepository implements CategoryRepository {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async findAll(): Promise<readonly Category[]> {
    const url = `${this.baseUrl}/api/v1/categories`;
    const result = await fetchJson(url, categoryListResponseSchema);
    return result ? result.items : [];
  }

  async findBySlug(slug: string): Promise<Category | null> {
    const url = `${this.baseUrl}/api/v1/categories/${encodeURIComponent(slug)}`;
    const result = await fetchJson(url, singleCategoryResponseSchema, true);
    return result ? result.item : null;
  }
}
