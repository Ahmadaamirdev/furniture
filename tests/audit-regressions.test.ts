import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { it } from 'node:test';
import type { Product, ProductAsset, StorefrontProduct } from '@furniture/types';
import { buildProductViewerSources, selectProductImages } from '../apps/web/src/lib/assets/assetSelector';
import { createTestApiHarness, makeTestPng, makeTestUsdz } from './helpers/fixtures';

const token = { Authorization: 'Bearer test-admin-secret-token-1234' };
const studio = '/api/v1/admin/products';
const catalogue = '/api/v1/products';
const json = (method: string, body: unknown) => ({
  method, headers: { ...token, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

const targets = process.env.AUDIT_TEST_POSTGRES === 'true' ? ['postgres'] : ['seed'];
for (const target of targets) {
  void it(`${target}: creates, imports, publishes, paginates and promotes a two-finish product`, async () => {
    assert.ok(target === 'seed' || process.env.DATABASE_URL, 'Set disposable DATABASE_URL for Postgres tests.');
    const harness = createTestApiHarness(target === 'postgres'
      ? { DATABASE_URL: process.env.DATABASE_URL!, USE_SEED_DATA: 'false' }
      : undefined);
    const { app, deps } = harness;
    const sku = 'AUDIT-' + randomUUID().slice(0, 8);
    const slug = sku.toLowerCase();
    async function request<T>(path: string, options?: RequestInit, status = 200): Promise<T> {
      const response = await app.request(path, options);
      const body: unknown = await response.json();
      assert.equal(response.status, status, JSON.stringify(body));
      return body as T;
    }

    try {
      const created = await request<{ item: Product }>(studio, json('POST', {
        sku, slug, name: 'Audit Bench', subtitle: 'White oak bench',
        description: 'A bench for a disposable audit of the furniture catalogue.',
        categoryId: 'cat-seating', priceCents: 128000, currency: 'USD',
        dimensions: { width: 150, depth: 42, height: 45, unit: 'cm' },
        metadata: { materials: ['White Oak'], designer: 'Fixture designer' },
        initialVariant: {
          sku: sku + '-OAK', name: 'Oak', material: 'White Oak',
          finish: 'Oiled', colorHex: '#AB9770', priceCents: 128000, currency: 'USD',
        },
      }), 201);
      const id = created.item.id;
      const first = created.item.variants[0]!;
      const { variant: second } = await request<{ variant: Product['variants'][number] }>(`${studio}/${id}/variants`, json('POST', {
        sku: sku + '-SMOKED', name: 'Smoked', material: 'Smoked Oak',
        finish: 'Matte', colorHex: '#553311', priceCents: 149000, currency: 'GBP',
        dimensionsOverride: { width: 150, depth: 42, height: 45, unit: 'cm' },
      }), 201);

      const imageBody = (bytes: Uint8Array, variantId: string) => {
        const body = new FormData();
        body.set('file', new File([Buffer.from(bytes)], 'bench.png', { type: 'image/png' }));
        body.set('role', 'primary');
        body.set('variantId', variantId);
        return { method: 'POST', headers: token, body };
      };
      const photo = await makeTestPng(72, 54);
      await request(`${studio}/${id}/images`, imageBody(photo.subarray(0, 24), first.id), 400);
      await request(`${studio}/${id}/images`, imageBody(photo, first.id), 201);
      await request(`${studio}/${id}/status`, json('PATCH', {status: 'active'}));
      const read = async () => (await request<{ item: StorefrontProduct }>(`${catalogue}/${slug}`)).item;
      const card = async () => (await request<{items: {priceCents: number; hasModel: boolean; slug: string}[]}>(
        `${catalogue}?search=${sku}&categorySlug=seating&pageSize=1`,
      )).items[0]!;
      assert.equal((await card()).priceCents, 128000);
      assert.equal(selectProductImages(await read(), second).length, 0);
      assert.equal((await card()).hasModel, false);

      const arOnly = async () => request<{items: {slug: string}[]}>(`${catalogue}?search=${sku}&arOnly=true`);
      assert.equal((await arOnly()).items.length, 0);

      const importItems = async (item: unknown) => request<{errors: unknown[]}>(`${studio}/import`, json('POST', {items: [item]}));
      const update = {sku, priceCents: 135000, initialVariant: { sku: first.sku, priceCents: 135000 }};
      for (let attempt = 0; attempt < 2; attempt++) assert.deepEqual((await importItems(update)).errors, []);
      assert.equal((await card()).priceCents, 135000);
      let latest = await read();
      assert.equal(latest.variants.find(variant => variant.isDefault)?.priceCents, 135000);
      assert.equal(latest.variants.find(variant => variant.id === second.id)?.priceCents, 149000);
      assert.equal(latest.variants.find(variant => variant.id === second.id)?.currency, 'GBP');
      assert.equal(latest.metadata.designer, 'Fixture designer');
      assert.deepEqual(latest.dimensions, { width: 150, depth: 42, height: 45, unit: 'cm' });
      assert.deepEqual(latest.variants.find(variant => variant.id === second.id)?.dimensionsOverride,
        { width: 150, depth: 42, height: 45, unit: 'cm' });

      assert.equal((await importItems({...update, categoryId: 'missing-category', priceCents: 120000})).errors.length, 1);
      latest = await read();
      assert.equal(latest.priceCents, 135000);
      assert.equal(latest.variants.find(variant => variant.isDefault)?.priceCents, 135000);
      assert.deepEqual((await importItems({sku, initialVariant: {sku: second.sku, priceCents: 144000}})).errors, []);
      assert.equal((await read()).variants.find(variant => variant.id === second.id)?.priceCents, 144000);

      const stage = async (format: 'glb' | 'usdz', variantId?: string) => {
        const body = new FormData();
        const bytes = format === 'glb'
          ? await readFile(new URL('../apps/web/public/assets/models/soren-oak-bench.glb', import.meta.url))
          : makeTestUsdz({align64: true});
        body.set('file', new File([Buffer.from(bytes)], `bench.${format}`));
        body.set('format', format);
        if (variantId) body.set('variantId', variantId);
        return (await request<{asset: ProductAsset}>(`${studio}/${id}/assets`, {method: 'POST', body, headers: token}, 201)).asset;
      };
      const approve = (asset: ProductAsset, releaseId: string, status = 200) =>
        request<{asset: ProductAsset}>(`${studio}/${id}/assets/${asset.id}/approve`,
          json('POST', {approved: true, reviewedBy: 'Fixture operator', releaseId}), status);

      const glb = await stage('glb');
      assert.equal((await app.request('/assets/' + glb.storageKey)).status, 403);
      const initial = await approve(glb, 'release-one');
      const usd = await stage('usdz');
      await approve(usd, 'release-one');
      let sources = buildProductViewerSources(await read(), first);
      assert.ok(sources.glbUrl && sources.usdzUrl && sources.androidArEligible);
      assert.equal((await app.request('/assets/' + initial.asset.storageKey)).status, 200);
      assert.equal((await card()).hasModel, true);

      const variantUsd = await stage('usdz', first.id);
      await approve(variantUsd, 'release-two');
      sources = buildProductViewerSources(await read(), first);
      assert.equal(sources.glbUrl, undefined, 'Never mix variant USDZ with base GLB.');
      assert.ok(sources.usdzUrl);
      const variantGlb = await stage('glb', second.id);
      await approve(variantGlb, 'release-two');
      sources = buildProductViewerSources(await read(), second);
      assert.ok(sources.glbUrl);
      assert.equal(sources.usdzUrl, undefined, 'Never mix variant GLB with base USDZ.');

      const replacement = await stage('glb');
      const realPut = deps.uploadAdapter.putObject.bind(deps.uploadAdapter);
      deps.uploadAdapter.putObject = () => Promise.reject(new Error('Interrupted public copy'));
      try { await approve(replacement, 'release-three', 502); }
      finally { deps.uploadAdapter.putObject = realPut; }
      assert.equal(buildProductViewerSources(await read()).glbUrl, initial.asset.url);
      const realApprove = deps.adminProductRepository.approveAsset.bind(deps.adminProductRepository);
      deps.adminProductRepository.approveAsset = () => Promise.reject(new Error('Interrupted before commit'));
      try { await approve(replacement, 'release-three', 500); }
      finally { deps.adminProductRepository.approveAsset = realApprove; }
      assert.equal(buildProductViewerSources(await read()).glbUrl, initial.asset.url);
      const [retryA, retryB] = await Promise.all([approve(replacement, 'release-three'), approve(replacement, 'release-three')]);
      assert.equal(retryA.asset.storageKey, retryB.asset.storageKey);
      sources = buildProductViewerSources(await read());
      assert.equal(sources.glbUrl, retryA.asset.url);
      assert.equal(sources.usdzUrl, undefined, 'An older USDZ must not pair with a new GLB.');
      const newUsd = await stage('usdz');
      await approve(newUsd, 'release-four');
      sources = buildProductViewerSources(await read());
      assert.ok(sources.usdzUrl);
      assert.equal(sources.glbUrl, undefined, 'An older GLB must not pair with a new USDZ.');
      assert.equal((await arOnly()).items[0]?.slug, slug);
      assert.equal((await app.request('/assets/' + replacement.storageKey)).status, 403);

      const list = async (page: number) => request<{items: Product[]; total: number}>(
        `${studio}?page=${page}&pageSize=1`, { headers: token },
      );
      const [pageOne, pageTwo] = await Promise.all([list(1), list(2)]);
      assert.equal(pageOne.total, pageTwo.total);
      assert.notEqual(pageOne.items[0]?.id, pageTwo.items[0]?.id);
      assert.equal('variants' in pageOne.items[0]!, false);
      assert.equal((await request<{ item: Product }>(`${studio}/${id}`, { headers: token })).item.variants.length, 2);
    } finally {
      harness.cleanup();
    }
  });
}
