import type { ProductQueryFilter, ProductSortOption } from '@furniture/types';
import type { AppRoute } from '../types';

const VALID_SORTS = new Set<ProductSortOption>([
  'featured',
  'price_asc',
  'price_desc',
  'name_asc',
]);

function safeDecodeURIComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function buildCatalogueUrl(
  filter: ProductQueryFilter,
  page: number,
): string {
  const params = new URLSearchParams();
  if (filter.categorySlug && filter.categorySlug !== 'all') {
    params.set('category', filter.categorySlug);
  }
  if (filter.search?.trim()) {
    params.set('q', filter.search.trim());
  }
  if (filter.arOnly) {
    params.set('ar', '1');
  }
  if (filter.sortBy && filter.sortBy !== 'featured') {
    params.set('sort', filter.sortBy);
  }
  if (page > 1) {
    params.set('page', String(page));
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

export function buildProductUrl(slug: string, variantId?: string, from?: string): string {
  const base = `/products/${encodeURIComponent(slug)}`;
  const query = new URLSearchParams();
  if (variantId) query.set('variant', variantId);
  if (from && from !== '/') query.set('from', from);
  return query.size ? `${base}?${query.toString()}` : base;
}

export type RouteSearchParams = Record<string, string | string[] | undefined>;

export function toSearchParams(search: RouteSearchParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
      params.append(key, item);
    }
  }
  return params;
}

export function catalogueReturnUrl(from: string | null): string {
  if (!from?.startsWith('/?')) return '/';
  const route = parseRouteFromLocation('/', from.slice(1));
  return route.kind === 'catalogue' ? buildCatalogueUrl(route.filter, route.page) : '/';
}

export function parseRouteFromLocation(
  pathname: string,
  search: string,
): AppRoute {
  const params = new URLSearchParams(search);

  const pathMatch = /^\/products\/([^/]+)\/?$/.exec(pathname);
  if (pathMatch?.[1]) {
    const decodedSlug = safeDecodeURIComponent(pathMatch[1]);
    if (decodedSlug && decodedSlug.trim().length > 0) {
      const variantParam = params.get('variant')?.trim();
      return {
        kind: 'product',
        slug: decodedSlug,
        variantId: variantParam || undefined,
      };
    }
  }

  const legacySlug = params.get('product');
  if (legacySlug && legacySlug.trim().length > 0) {
    const variantParam = params.get('variant')?.trim();
    return {
      kind: 'product',
      slug: legacySlug.trim(),
      variantId: variantParam || undefined,
    };
  }

  const categorySlug = params.get('category')?.trim() || undefined;
  const searchQuery = params.get('q')?.trim() || undefined;
  const arOnly = params.get('ar') === '1' ? true : undefined;
  const rawSort = params.get('sort') as ProductSortOption | null;
  const sortBy = rawSort && VALID_SORTS.has(rawSort) ? rawSort : undefined;
  const rawPage = Number.parseInt(params.get('page') ?? '1', 10);
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return {
    kind: 'catalogue',
    filter: {
      categorySlug,
      search: searchQuery,
      arOnly,
      sortBy,
    },
    page,
  };
}
