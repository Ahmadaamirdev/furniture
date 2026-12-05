import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveStorefrontApiUrl } from '../apps/web/src/lib/repositories/storefrontApiUrl';

const serviceUrl = 'https://internal-api.example.com';
const production = {
  VERCEL_ENV: 'production',
  VERCEL_PROJECT_PRODUCTION_URL: 'storefront.example.com',
  STOREFRONT_SERVICE_API_URL: serviceUrl,
  VITE_API_BASE_URL: 'http://localhost:4000',
};

void test('production uses the public API rewrite and respects an explicit override', () => {
  assert.equal(resolveStorefrontApiUrl(production), 'https://storefront.example.com');
  assert.equal(resolveStorefrontApiUrl({
    ...production,
    STOREFRONT_API_URL: ' https://separate-api.example.com ',
  }), 'https://separate-api.example.com');
});

void test('preview uses its binding and local mode retains its configuration', () => {
  assert.equal(resolveStorefrontApiUrl({ ...production, VERCEL_ENV: 'preview' }), serviceUrl);
  assert.equal(resolveStorefrontApiUrl({ VITE_API_BASE_URL: 'http://localhost:4000' }), 'http://localhost:4000');
  assert.equal(resolveStorefrontApiUrl({ ...production, STOREFRONT_DEMO_MODE: 'true' }), undefined);
  assert.equal(resolveStorefrontApiUrl({ STOREFRONT_API_URL: '', VITE_API_BASE_URL: 'http://localhost:4000' }), undefined);
});
