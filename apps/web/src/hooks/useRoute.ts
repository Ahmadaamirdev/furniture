import { useCallback, useEffect, useState } from 'react';
import type { AppRoute } from '../types';

function parseRouteFromLocation(): AppRoute {
  const pathMatch = /^\/products\/([^/]+)\/?$/.exec(window.location.pathname);
  if (pathMatch?.[1]) {
    return { kind: 'product', slug: decodeURIComponent(pathMatch[1]) };
  }

  const params = new URLSearchParams(window.location.search);
  const productSlug = params.get('product');
  if (productSlug && productSlug.trim().length > 0) {
    return { kind: 'product', slug: productSlug.trim() };
  }

  return { kind: 'catalogue' };
}

export function useRoute() {
  const [route, setRoute] = useState<AppRoute>(parseRouteFromLocation);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToCatalogue = useCallback(() => {
    window.history.pushState({}, '', '/');
    setRoute({ kind: 'catalogue' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateToProduct = useCallback((slug: string) => {
    const nextUrl = `/products/${encodeURIComponent(slug)}`;
    window.history.pushState({}, '', nextUrl);
    setRoute({ kind: 'product', slug });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return {
    route,
    navigateToCatalogue,
    navigateToProduct,
  };
}
