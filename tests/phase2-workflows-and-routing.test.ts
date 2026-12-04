import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { buildProductUrl, catalogueReturnUrl, parseRouteFromLocation } from '../apps/web/src/lib/routes';
import { createTestApiHarness, makeTestPng } from './helpers/fixtures';

void describe('Phase 2-6 Workflows, Routing, Pagination & Build Contracts', () => {
  void it('T06: supports product edit, variant CRUD, primary photo replacement, image reordering, and idempotent SKU import', async () => {
    const harness = createTestApiHarness();
    const auth = { Authorization: 'Bearer test-admin-secret-token-1234' };
    try {
      // Edit existing product price and subtitle
      const editRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          priceCents: 135000,
          subtitle: 'Updated Quarter-Sawn White Oak',
        }),
      });
      assert.equal(editRes.status, 200);

      // Verify storefront sees updated price & subtitle
      const pubRes = await harness.app.request('/api/v1/products/soren-oak-bench');
      assert.equal(pubRes.status, 200);
      const pubBody = (await pubRes.json()) as {
        item: { priceCents: number; subtitle: string; images: Array<{ id: string; role: string }> };
      };
      assert.equal(pubBody.item.priceCents, 135000);
      assert.equal(pubBody.item.subtitle, 'Updated Quarter-Sawn White Oak');

      // Add a new variant, set it as default, then delete an unused non-default variant
      const addVarRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench/variants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          sku: 'AN-ST-104-SOAP',
          name: 'Soaped Ash',
          material: 'Solid Ash',
          finish: 'White Soap',
          colorHex: '#E5DDD0',
          priceCents: 131000,
          currency: 'USD',
        }),
      });
      assert.equal(addVarRes.status, 201);
      const { variant: newVar } = (await addVarRes.json()) as { variant: { id: string } };

      const delVarRes = await harness.app.request(
        `/api/v1/admin/products/prod-soren-bench/variants/${newVar.id}`,
        { method: 'DELETE', headers: auth },
      );
      assert.equal(delVarRes.status, 200);

      // Upload new primary image -> demotes existing primary image cleanly
      const imgForm = new FormData();
      imgForm.append('role', 'primary');
      imgForm.append('alt', 'New Primary Bench Shot');
      imgForm.append('file', new File([Buffer.from(await makeTestPng(1000, 750))], 'new-primary.png', { type: 'image/png' }));
      const uploadImgRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench/images', {
        method: 'POST',
        headers: auth,
        body: imgForm,
      });
      assert.equal(uploadImgRes.status, 201);
      const { image: newImg } = (await uploadImgRes.json()) as { image: { id: string; role: string } };
      assert.equal(newImg.role, 'primary');

      // Reorder images so newImg is first
      const afterUploadRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench', {
        headers: auth,
      });
      const afterUpload = (await afterUploadRes.json()) as {
        item: { images: Array<{ id: string; role: string }> };
      };
      const primaries = afterUpload.item.images.filter((i) => i.role === 'primary');
      assert.equal(primaries.length, 1);
      assert.equal(primaries[0]?.id, newImg.id);

      const reorderedIds = [
        newImg.id,
        ...afterUpload.item.images.filter((i) => i.id !== newImg.id).map((i) => i.id),
      ];
      const reorderRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench/images/order', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({ orderedImageIds: reorderedIds }),
      });
      assert.equal(reorderRes.status, 200);
      const reorderBody = (await reorderRes.json()) as { images: Array<{ id: string; sortOrder: number }> };
      assert.equal(reorderBody.images[0]?.id, newImg.id);
      assert.equal(reorderBody.images[0]?.sortOrder, 1);

      // Idempotent SKU import
      const importPayload = {
        items: [
          {
            sku: 'AN-IMP-001',
            slug: 'imported-oak-stool',
            name: 'Imported Oak Stool',
            subtitle: 'Hand-Turned Counter Stool',
            description: 'Imported via idempotent SKU pipeline for staging review.',
            categoryId: 'cat-seating',
            priceCents: 54000,
            currency: 'USD',
            dimensions: { width: 38, depth: 38, height: 65, unit: 'cm' },
            metadata: { materials: ['Solid Oak'], arScaleLocked: true },
            initialVariant: {
              sku: 'AN-IMP-001-01',
              name: 'Natural Oak',
              material: 'Solid Oak',
              finish: 'Matte Oil',
              colorHex: '#C7A984',
              priceCents: 54000,
              currency: 'USD',
            },
          },
        ],
      };

      const firstImport = await harness.app.request('/api/v1/admin/products/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify(importPayload),
      });
      assert.equal(firstImport.status, 200);
      const firstBody = (await firstImport.json()) as {
        createdSkus: string[];
        updatedSkus: string[];
      };
      assert.deepEqual(firstBody.createdSkus, ['AN-IMP-001']);

      const secondImport = await harness.app.request('/api/v1/admin/products/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify(importPayload),
      });
      assert.equal(secondImport.status, 200);
      const secondBody = (await secondImport.json()) as {
        createdSkus: string[];
        updatedSkus: string[];
      };
      assert.deepEqual(secondBody.createdSkus, []);
      assert.deepEqual(secondBody.updatedSkus, ['AN-IMP-001']);
    } finally {
      harness.cleanup();
    }
  });

  void it('T07: paginates 25 products cleanly (12/12/1) without tie-break duplicates and searches materials', async () => {
    const harness = createTestApiHarness();
    const auth = { Authorization: 'Bearer test-admin-secret-token-1234' };
    try {
      // Seed starts with 4 active products; add 21 active products (with primary images) = 25 total
      for (let i = 1; i <= 21; i++) {
        const createRes = await harness.app.request('/api/v1/admin/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...auth },
          body: JSON.stringify({
            sku: `AN-PG-${100 + i}`,
            slug: `paginated-piece-${i}`,
            name: `Paginated Piece ${i}`,
            subtitle: 'Tied Price Edition',
            description: 'A test furniture item created to verify 12/12/1 pagination.',
            categoryId: 'cat-seating',
            priceCents: 100000,
            currency: 'USD',
            status: 'draft',
            dimensions: { width: 50, depth: 50, height: 50, unit: 'cm' },
            metadata: { materials: ['Smoked Walnut'], arScaleLocked: true },
            initialVariant: {
              sku: `AN-PG-${100 + i}-01`,
              name: 'Smoked Walnut',
              material: 'Smoked Walnut',
              finish: 'Oil',
              colorHex: '#5A4738',
              priceCents: 100000,
              currency: 'USD',
            },
          }),
        });
        assert.equal(createRes.status, 201);
        const { item } = (await createRes.json()) as { item: { id: string } };

        const imgForm = new FormData();
        imgForm.append('role', 'primary');
        imgForm.append('file', new File([Buffer.from(await makeTestPng(400, 300))], 'p.png', { type: 'image/png' }));
        const imgRes = await harness.app.request(`/api/v1/admin/products/${item.id}/images`, {
          method: 'POST',
          headers: auth,
          body: imgForm,
        });
        assert.equal(imgRes.status, 201);

        const pubRes = await harness.app.request(`/api/v1/admin/products/${item.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...auth },
          body: JSON.stringify({ status: 'active' }),
        });
        assert.equal(pubRes.status, 200);
      }

      const p1 = (await (await harness.app.request('/api/v1/products?page=1&pageSize=12&sortBy=price_asc')).json()) as {
        items: Array<{ id: string }>;
        total: number;
        totalPages: number;
      };
      const p2 = (await (await harness.app.request('/api/v1/products?page=2&pageSize=12&sortBy=price_asc')).json()) as {
        items: Array<{ id: string }>;
      };
      const p3 = (await (await harness.app.request('/api/v1/products?page=3&pageSize=12&sortBy=price_asc')).json()) as {
        items: Array<{ id: string }>;
      };

      assert.equal(p1.total, 25);
      assert.equal(p1.totalPages, 3);
      assert.equal(p1.items.length, 12);
      assert.equal(p2.items.length, 12);
      assert.equal(p3.items.length, 1);

      const allIds = [...p1.items, ...p2.items, ...p3.items].map((i) => i.id);
      assert.equal(new Set(allIds).size, 25);

      // Material-only search finds Smoked Walnut items
      const searchRes = await harness.app.request('/api/v1/products?search=Smoked%20Walnut');
      const searchBody = (await searchRes.json()) as { total: number };
      assert.equal(searchBody.total, 21);

      // Direct by-id endpoint works (T14)
      const byIdRes = await harness.app.request('/api/v1/products/by-id/prod-soren-bench');
      assert.equal(byIdRes.status, 200);
    } finally {
      harness.cleanup();
    }
  });

  void it('T10 & T16: preserves variant in an ordinary product URL, guards malformed routes, and serves health readiness', async () => {
    const parsedProduct = parseRouteFromLocation(
      '/products/soren-oak-bench',
      '?variant=var-soren-smoked',
    );
    assert.deepEqual(parsedProduct, {
      kind: 'product',
      slug: 'soren-oak-bench',
      variantId: 'var-soren-smoked',
    });

    const parsedCatalogue = parseRouteFromLocation(
      '/',
      '?category=seating&q=oak&ar=1&sort=price_asc&page=3',
    );
    assert.deepEqual(parsedCatalogue, {
      kind: 'catalogue',
      filter: {
        categorySlug: 'seating',
        search: 'oak',
        arOnly: true,
        sortBy: 'price_asc',
      },
      page: 3,
    });

    assert.equal(catalogueReturnUrl('//other.example'), '/');
    assert.equal(catalogueReturnUrl('/?q=oak&page=2'), '/?q=oak&page=2');
    assert.equal(
      buildProductUrl('soren-oak-bench', 'var-soren-smoked', '/?q=oak&page=2'),
      '/products/soren-oak-bench?variant=var-soren-smoked&from=%2F%3Fq%3Doak%26page%3D2',
    );

    // Malformed percent encoding never throws URIError
    const malformed = parseRouteFromLocation('/products/%E0%A4%A', '');
    assert.equal(malformed.kind, 'catalogue');

    const harness = createTestApiHarness();
    try {
      const liveRes = await harness.app.request('/health/live');
      assert.equal(liveRes.status, 200);
      const readyRes = await harness.app.request('/health/ready');
      assert.equal(readyRes.status, 200);
      const missing = createTestApiHarness({ STORAGE_READINESS_KEY: 'images/not-present.png' });
      try {
        assert.equal((await missing.app.request('/health/ready')).status, 503);
      } finally {
        missing.cleanup();
      }
    } finally {
      harness.cleanup();
    }
  });

  void it('T14, T15 & T17: builds Next routes, Studio SPA and API artifacts', () => {
    const webDist = path.resolve(import.meta.dirname, '../apps/web/.next');
    const webStatic = path.join(webDist, 'static');
    const studioDist = path.resolve(import.meta.dirname, '../apps/admin/dist');
    const apiBuiltServer = path.resolve(import.meta.dirname, '../apps/api/dist/server.mjs');

    assert.ok(existsSync(path.join(webDist, 'BUILD_ID')), 'Missing Next storefront build');
    const appPaths = JSON.parse(readFileSync(path.join(webDist, 'server/app-paths-manifest.json'), 'utf8')) as Record<string, string>;
    for (const route of ['/page', '/products/[slug]/page']) {
      assert.ok(appPaths[route], `Missing Next route ${route}`);
      assert.ok(existsSync(path.join(webDist, 'server', appPaths[route])));
    }

    for (const directory of [webStatic, path.join(studioDist, 'assets')]) {
      const css = readdirSync(directory, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.css'))
        .map(file => readFileSync(path.join(directory, file), 'utf8')).join('');
      assert.match(css, /animate-spin/);
    }

    assert.ok(existsSync(path.join(studioDist, 'index.html')));
    const studioConfig = JSON.parse(readFileSync(path.resolve(studioDist, '../vercel.json'), 'utf8')) as {
      rewrites: { source: string; destination: string }[];
    };
    assert.ok(studioConfig.rewrites.some(rewrite =>
      rewrite.destination === '/index.html' && new RegExp(`^${rewrite.source}$`).test('/studio'),
    ));

    assert.ok(!readdirSync(webStatic, { recursive: true, encoding: 'utf8' }).some(file => /qrcode|ArQrModal/i.test(file)));
    assert.ok(existsSync(apiBuiltServer), 'Missing API server build');
    assert.match(readFileSync(apiBuiltServer, 'utf8'), /createApiApp/);
  });
});
