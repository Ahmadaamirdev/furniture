'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { CatalogueCard, Category, PaginatedResult, ProductQueryFilter } from '@furniture/types';
import { buildCatalogueUrl } from '../../lib/routes';
import { CategoryFilterBar } from '../categories/CategoryFilterBar';
import { ProductGrid } from './ProductGrid';

export function CatalogueControls({ categories, result, filter }: {
  readonly categories: readonly Category[];
  readonly result: PaginatedResult<CatalogueCard>;
  readonly filter: ProductQueryFilter;
}) {
  const router = useRouter();
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const committedSearch = filter.search ?? '';
  const [search, setSearch] = useState(committedSearch);
  const [previousSearch, setPreviousSearch] = useState(committedSearch);

  if (previousSearch !== committedSearch) {
    setPreviousSearch(committedSearch);
    if (search.trim() === previousSearch) setSearch(committedSearch);
  }

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  const changeSearch = (value: string) => {
    setSearch(value);
    clearTimeout(searchTimer.current);
    if (value.trim() === committedSearch && !pending) return;

    const href = buildCatalogueUrl({ ...filter, search: value }, 1);
    searchTimer.current = setTimeout(() => {
      startTransition(() => router.replace(href, { scroll: false }));
    }, 250);
  };

  const changeFilters = (next: ProductQueryFilter) => {
    clearTimeout(searchTimer.current);
    startTransition(() => router.push(buildCatalogueUrl({ ...next, search }, 1), { scroll: false }));
  };

  return (
    <div className="space-y-10" aria-busy={pending}>
      <CategoryFilterBar
        categories={categories}
        filter={filter}
        search={search}
        onSearchChange={changeSearch}
        onFilterChange={changeFilters}
        totalCount={result.total}
      />
      <ProductGrid
        products={result.items}
        categories={categories}
        total={result.total}
        page={result.page}
        pageSize={result.pageSize}
        totalPages={result.totalPages}
        catalogueUrl={buildCatalogueUrl(filter, result.page)}
        onPageChange={(page) => {
          clearTimeout(searchTimer.current);
          const destination = search.trim() === committedSearch ? page : 1;
          startTransition(() => router.push(buildCatalogueUrl({ ...filter, search }, destination)));
        }}
        onResetFilters={() => {
          clearTimeout(searchTimer.current);
          setSearch('');
          startTransition(() => router.push('/'));
        }}
      />
    </div>
  );
}
