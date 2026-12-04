import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { inspectGlbBytes, inspectRasterImageBytes, inspectUsdzBytes, validate3dAssetUpload } from '@furniture/3d';
import { createServerConfig } from '@furniture/config';
import { R2StorageUploadAdapter } from '@furniture/storage/server';
import type { PublicProductAsset } from '@furniture/types';
import { assertRuntimeConfigSafety } from '../apps/api/src/container';
import { buildProductViewerSources, hasInteractive3dModel, selectBestPublicAsset } from '../apps/web/src/lib/assets/assetSelector';
import { createTestApiHarness, makeTestGlb, makeTestJpeg, makeTestPng, makeTestUsdz } from './helpers/fixtures';

void describe('Phase 1 Security & Asset Integrity', () => {
  void it('T01: refuses anonymous/invalid Studio access and fails closed in production', async () => {
    const harness = createTestApiHarness();
    try {
      const noAuth = await harness.app.request('/api/v1/admin/products');
      assert.equal(noAuth.status, 401);

      const badAuth = await harness.app.request('/api/v1/admin/products', {
        headers: { Authorization: 'Bearer wrong-token' },
      });
      assert.equal(badAuth.status, 401);

      const okAuth = await harness.app.request('/api/v1/admin/products', {
        headers: { Authorization: 'Bearer test-admin-secret-token-1234' },
      });
      assert.equal(okAuth.status, 200);
    } finally {
      harness.cleanup();
    }

    const unconfiguredHarness = createTestApiHarness({
      ADMIN_API_TOKEN: '',
      ALLOW_INSECURE_DEMO_ADMIN: 'false',
    });
    try {
      const blocked = await unconfiguredHarness.app.request('/api/v1/admin/products');
      assert.equal(blocked.status, 503);
    } finally {
      unconfiguredHarness.cleanup();
    }

    assert.throws(() =>
      assertRuntimeConfigSafety(
        createServerConfig({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
          STORAGE_PROVIDER: 'r2',
          R2_ACCOUNT_ID: 'acc',
          R2_BUCKET_NAME: 'pub',
          R2_ACCESS_KEY_ID: 'k',
          R2_SECRET_ACCESS_KEY: 's',
        }),
      ),
    );
  });

  void it('T01: public catalogue never leaks drafts, archived items, or private/processing assets', async () => {
    const harness = createTestApiHarness();
    try {
      const createRes = await harness.app.request('/api/v1/admin/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-admin-secret-token-1234',
        },
        body: JSON.stringify({
          sku: 'AN-DR-900',
          slug: 'hidden-draft-stool',
          name: 'Hidden Draft Stool',
          subtitle: 'Unreleased Ash Prototype',
          description: 'An unreleased prototype that must stay private while in draft.',
          categoryId: 'cat-seating',
          priceCents: 65000,
          currency: 'USD',
          status: 'draft',
          dimensions: { width: 40, depth: 40, height: 45, unit: 'cm' },
          metadata: { materials: ['Solid Ash'], arScaleLocked: true },
          initialVariant: {
            sku: 'AN-DR-900-01',
            name: 'Natural Ash',
            material: 'Solid Ash',
            finish: 'Raw Soap',
            colorHex: '#DDD5C7',
            priceCents: 65000,
            currency: 'USD',
          },
        }),
      });
      assert.equal(createRes.status, 201);

      // Even if a caller passes ?status=draft, only active products are returned
      const pubListRes = await harness.app.request('/api/v1/products?status=draft');
      assert.equal(pubListRes.status, 200);
      const pubList = (await pubListRes.json()) as {
        items: Array<{
          slug: string;
          assets: Array<{ format: string; status: string; stage: string; isPublic: boolean }>;
        }>;
      };
      assert.equal(
        pubList.items.some((p) => p.slug === 'hidden-draft-stool'),
        false,
      );
      for (const item of pubList.items) {
        assert.equal('assets' in item, false);
      }

      const detailRes = await harness.app.request('/api/v1/products/hidden-draft-stool');
      assert.equal(detailRes.status, 404);
    } finally {
      harness.cleanup();
    }
  });

  void it('T02: enforces pre-read size limits, decodes raster images, blocks SVG uploads, and isolates private buckets', async () => {
    const harness = createTestApiHarness();
    try {
      // Disguised SVG uploaded as image/jpeg must be rejected
      const svgForm = new FormData();
      svgForm.append('role', 'primary');
      svgForm.append(
        'file',
        new File([new TextEncoder().encode('<svg><script>alert(1)</script></svg>')], 'evil.jpg', {
          type: 'image/jpeg',
        }),
      );
      const svgRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench/images', {
        method: 'POST',
        headers: { Authorization: 'Bearer test-admin-secret-token-1234' },
        body: svgForm,
      });
      assert.equal(svgRes.status, 400);

      // Valid PNG with mismatched .jpg filename is canonicalized to .png and decoded to 640x480
      const pngBytes = await makeTestPng(640, 480);
      const pngForm = new FormData();
      pngForm.append('role', 'gallery');
      pngForm.append('file', new File([Buffer.from(pngBytes)], 'mislabeled.jpg', { type: 'image/jpeg' }));
      const pngRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench/images', {
        method: 'POST',
        headers: { Authorization: 'Bearer test-admin-secret-token-1234' },
        body: pngForm,
      });
      assert.equal(pngRes.status, 201);
      const pngBody = (await pngRes.json()) as {
        image: { width: number; height: number; storageKey: string };
      };
      assert.equal(pngBody.image.width, 640);
      assert.equal(pngBody.image.height, 480);
      assert.ok(pngBody.image.storageKey.endsWith('.png'));

      // Oversized Content-Length rejected with 413 before buffering
      const bigRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench/images', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-admin-secret-token-1234',
          'Content-Length': String(100 * 1024 * 1024),
        },
        body: 'tiny',
      });
      assert.equal(bigRes.status, 413);

      // Private & staging keys return 403 anonymously on /assets/*
      const privRes = await harness.app.request('/assets/private/blender/secret.blend');
      assert.equal(privRes.status, 403);
      const stageRes = await harness.app.request('/assets/staging/soren-oak-bench/v2/test.glb');
      assert.equal(stageRes.status, 403);

      // Raster JPEG decode check
      const jpeg = inspectRasterImageBytes(makeTestJpeg(1024, 768));
      assert.equal(jpeg.width, 1024);
      assert.equal(jpeg.height, 768);
      assert.equal(jpeg.extension, '.jpg');
    } finally {
      harness.cleanup();
    }

    // R2 adapter refuses private uploads without distinct R2_PRIVATE_BUCKET_NAME
    const r2NoPrivate = new R2StorageUploadAdapter({
      accountId: 'acc',
      bucketName: 'public-bucket',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
    });
    await assert.rejects(() =>
      r2NoPrivate.putObject('private/blender/test.blend', new Uint8Array([1, 2, 3]), {
        isPublic: false,
        contentType: 'application/octet-stream',
      }),
    );
  });

  void it('T03: withdraws wrong bench model from Lille Chair and Kanso Credenza and fixes selector priority', async () => {
    const harness = createTestApiHarness();
    try {
      const chairRes = await harness.app.request('/api/v1/products/lille-boucle-lounge-chair');
      assert.equal(chairRes.status, 200);
      const chairBody = (await chairRes.json()) as { item: Parameters<typeof hasInteractive3dModel>[0] };
      assert.equal(hasInteractive3dModel(chairBody.item), false);
      assert.equal(buildProductViewerSources(chairBody.item).glbUrl, undefined);

      const credenzaRes = await harness.app.request('/api/v1/products/kanso-travertine-credenza');
      assert.equal(credenzaRes.status, 200);
      const credenzaBody = (await credenzaRes.json()) as { item: Parameters<typeof hasInteractive3dModel>[0] };
      assert.equal(hasInteractive3dModel(credenzaBody.item), false);

      const benchRes = await harness.app.request('/api/v1/products/soren-oak-bench');
      assert.equal(benchRes.status, 200);
      const benchBody = (await benchRes.json()) as { item: Parameters<typeof hasInteractive3dModel>[0] };
      assert.equal(hasInteractive3dModel(benchBody.item), true);
    } finally {
      harness.cleanup();
    }

    // Selector chooses highest version regardless of order and never leaks another variant's geometry
    const assets: PublicProductAsset[] = [
      {
        id: 'v1-varA',
        productId: 'p1',
        variantId: 'var-a',
        format: 'glb',
        storageKey: 'models/p1/var-a-v1.glb',
        url: '/assets/models/p1/var-a-v1.glb',
        version: 1,
        fileSizeBytes: 100,
        status: 'ready',
        stage: 'ar_ready',
        isPublic: true,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'v3-varA',
        productId: 'p1',
        variantId: 'var-a',
        format: 'glb',
        storageKey: 'models/p1/var-a-v3.glb',
        url: '/assets/models/p1/var-a-v3.glb',
        version: 3,
        fileSizeBytes: 100,
        status: 'ready',
        stage: 'ar_ready',
        isPublic: true,
        createdAt: '2026-12-02T00:00:00Z',
        updatedAt: '2026-12-02T00:00:00Z',
      },
    ];
    assert.equal(selectBestPublicAsset(assets, 'glb', 'var-a')?.id, 'v3-varA');
    assert.equal(selectBestPublicAsset(assets, 'glb', 'var-b'), undefined);
  });

  void it('T04 & T08: stages GLB/USDZ, enforces world-space dimensions, validates variant ownership, and cleans up safely', async () => {
    const harness = createTestApiHarness();
    try {
      // Foreign variantId rejected before storage write
      const glbBytes = makeTestGlb({
        min: [-0.75, 0, -0.21],
        max: [0.75, 0.45, 0.21],
      });
      const badVarForm = new FormData();
      badVarForm.append('format', 'glb');
      badVarForm.append('variantId', 'var-lille-chalk');
      badVarForm.append('file', new File([Buffer.from(glbBytes)], 'bench.glb'));
      const badVarRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench/assets', {
        method: 'POST',
        headers: { Authorization: 'Bearer test-admin-secret-token-1234' },
        body: badVarForm,
      });
      assert.equal(badVarRes.status, 422);

      // Valid GLB upload is staged privately first and hidden from storefront until approved
      const goodForm = new FormData();
      goodForm.append('format', 'glb');
      goodForm.append('file', new File([Buffer.from(glbBytes)], 'bench-v2.glb'));
      const uploadRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench/assets', {
        method: 'POST',
        headers: { Authorization: 'Bearer test-admin-secret-token-1234' },
        body: goodForm,
      });
      assert.equal(uploadRes.status, 201);
      const uploaded = (await uploadRes.json()) as {
        asset: { id: string; version: number; storageKey: string; stage: string; isPublic: boolean };
      };
      assert.equal(uploaded.asset.version, 2);
      assert.equal(uploaded.asset.stage, 'blender_optimized');
      assert.equal(uploaded.asset.isPublic, false);
      assert.ok(uploaded.asset.storageKey.startsWith('staging/'));

      // Duplicate identical upload returns existing revision idempotently
      const dupForm = new FormData();
      dupForm.append('format', 'glb');
      dupForm.append('file', new File([Buffer.from(glbBytes)], 'bench-v2.glb'));
      const dupRes = await harness.app.request('/api/v1/admin/products/prod-soren-bench/assets', {
        method: 'POST',
        headers: { Authorization: 'Bearer test-admin-secret-token-1234' },
        body: dupForm,
      });
      assert.equal(dupRes.status, 200);
      const dupBody = (await dupRes.json()) as { asset: { id: string }; deduplicated?: boolean };
      assert.equal(dupBody.deduplicated, true);
      assert.equal(dupBody.asset.id, uploaded.asset.id);

      // Authenticated preview works for staged GLB
      const previewRes = await harness.app.request(
        `/api/v1/admin/products/prod-soren-bench/assets/${uploaded.asset.id}/content`,
        { headers: { Authorization: 'Bearer test-admin-secret-token-1234' } },
      );
      assert.equal(previewRes.status, 200);

      // Approve promotes staged file to public models/ and sets stage = ar_ready
      const approveRes = await harness.app.request(
        `/api/v1/admin/products/prod-soren-bench/assets/${uploaded.asset.id}/approve`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer test-admin-secret-token-1234',
          },
          body: JSON.stringify({ approved: true, reviewedBy: 'qa-engineer' }),
        },
      );
      assert.equal(approveRes.status, 200);
      const approved = (await approveRes.json()) as {
        asset: { storageKey: string; stage: string; isPublic: boolean };
      };
      assert.equal(approved.asset.stage, 'ar_ready');
      assert.equal(approved.asset.isPublic, true);
      assert.ok(approved.asset.storageKey.startsWith('models/'));
      assert.equal(existsSync(path.join(harness.publicDir, approved.asset.storageKey)), true);

      // Deleting retires the record & cleans up unreferenced file; version is not reused
      const delRes = await harness.app.request(
        `/api/v1/admin/products/prod-soren-bench/assets/${uploaded.asset.id}`,
        {
          method: 'DELETE',
          headers: { Authorization: 'Bearer test-admin-secret-token-1234' },
        },
      );
      assert.equal(delRes.status, 200);
      assert.equal(existsSync(path.join(harness.publicDir, approved.asset.storageKey)), false);

      // Scene-space transform GLB bounds test (T08)
      const scaledGlb = makeTestGlb({
        min: [-75, 0, -21],
        max: [75, 45, 21],
        nodeScale: [0.01, 0.01, 0.01], // cm -> m node scale
      });
      const metrics = inspectGlbBytes(scaledGlb);
      assert.equal(metrics.boundsSpace, 'scene_world');
      assert.ok(Math.abs((metrics.boundingBox?.width ?? 0) - 1.5) < 0.001);
      assert.ok(Math.abs((metrics.boundingBox?.height ?? 0) - 0.45) < 0.001);

      // USDZ Central Directory + compression checks (T08)
      const usdzOk = inspectUsdzBytes(makeTestUsdz({ align64: true }));
      assert.equal(usdzOk.hasRootUsd, true);
      assert.equal(usdzOk.isAligned64Byte, true);

      const usdzBadReport = validate3dAssetUpload({
        format: 'usdz',
        bytes: makeTestUsdz({ compressionMethod: 8 }), // deflated -> invalid for Quick Look
      });
      assert.equal(usdzBadReport.valid, false);
    } finally {
      harness.cleanup();
    }
  });

  void it('T05: enforces publication readiness, allows 2D-only active listings, and protects active primary image', async () => {
    const harness = createTestApiHarness();
    try {
      const createRes = await harness.app.request('/api/v1/admin/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-admin-secret-token-1234',
        },
        body: JSON.stringify({
          sku: 'AN-2D-700',
          slug: 'nordic-oak-mirror',
          name: 'Nordic Oak Mirror',
          subtitle: 'Full-Length Architectural Timber Frame',
          description: 'A solid oak full-length mirror photographed for 2D catalogue release.',
          categoryId: 'cat-lighting',
          priceCents: 98000,
          currency: 'USD',
          status: 'draft',
          dimensions: { width: 65, depth: 4, height: 185, unit: 'cm' },
          metadata: { materials: ['Solid White Oak', 'Low-Iron Glass'], arScaleLocked: true },
          initialVariant: {
            sku: 'AN-2D-700-01',
            name: 'Natural Oak',
            material: 'Solid White Oak',
            finish: 'Matte Oil',
            colorHex: '#C7A984',
            priceCents: 98000,
            currency: 'USD',
          },
        }),
      });
      assert.equal(createRes.status, 201);
      const { item: created } = (await createRes.json()) as { item: { id: string } };

      // Publishing without a primary image must fail with 422
      const failPub = await harness.app.request(`/api/v1/admin/products/${created.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-admin-secret-token-1234',
        },
        body: JSON.stringify({ status: 'active' }),
      });
      assert.equal(failPub.status, 422);

      // Upload primary raster image
      const imgForm = new FormData();
      imgForm.append('role', 'primary');
      imgForm.append('file', new File([Buffer.from(await makeTestPng(800, 600))], 'mirror.png', { type: 'image/png' }));
      const imgRes = await harness.app.request(`/api/v1/admin/products/${created.id}/images`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test-admin-secret-token-1234' },
        body: imgForm,
      });
      assert.equal(imgRes.status, 201);
      const { image } = (await imgRes.json()) as { image: { id: string } };

      // Valid 2D-only product (0 3D models) publishes successfully
      const okPub = await harness.app.request(`/api/v1/admin/products/${created.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-admin-secret-token-1234',
        },
        body: JSON.stringify({ status: 'active' }),
      });
      assert.equal(okPub.status, 200);

      // Deleting sole primary image of an active product fails with 409 Conflict
      const delImg = await harness.app.request(
        `/api/v1/admin/products/${created.id}/images/${image.id}`,
        {
          method: 'DELETE',
          headers: { Authorization: 'Bearer test-admin-secret-token-1234' },
        },
      );
      assert.equal(delImg.status, 409);
    } finally {
      harness.cleanup();
    }
  });
});
