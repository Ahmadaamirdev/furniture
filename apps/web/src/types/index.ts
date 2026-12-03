export type AppRoute =
  | { readonly kind: 'catalogue' }
  | { readonly kind: 'product'; readonly slug: string };
