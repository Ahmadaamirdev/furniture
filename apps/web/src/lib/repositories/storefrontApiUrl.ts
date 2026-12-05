export function resolveStorefrontApiUrl(env: NodeJS.ProcessEnv): string | undefined {
  const explicitUrl = env.STOREFRONT_API_URL?.trim();
  if (explicitUrl) return explicitUrl;
  if ((env.STOREFRONT_DEMO_MODE ?? env.VITE_DEMO_MODE) === 'true') return undefined;

  // Production already routes /api/* to Hono on the public deployment domain.
  // Keep preview traffic on its own deployment through the service binding.
  if (env.VERCEL_ENV === 'production' && env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }

  const serviceUrl = env.STOREFRONT_SERVICE_API_URL?.trim();
  if (serviceUrl) return serviceUrl;

  return env.STOREFRONT_API_URL === undefined
    ? env.VITE_API_BASE_URL?.trim() || undefined
    : undefined;
}
