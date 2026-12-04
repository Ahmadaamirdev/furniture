# Furniture platform audit implementation

4 December 2026. The starting point was the working tree based on `2764b98`. The two-page [concept PDF](./furniture%20project%20concept.pdf) defines catalogue browsing, product specifications and prices, web 3D preview, and room placement through Android Scene Viewer and iPhone Quick Look. The owner removed QR and scoped the customer journey through placement.

## Audit findings and changes

| Finding | Changed files | Verification |
| --- | --- | --- |
| SKU import changed the card price while retaining a stale default finish price | `apps/api/src/routes/adminProducts.ts`, `packages/database/src/{prismaAdminRepository,seedRepository}.ts`, repository types | Seed and PostgreSQL regression fixtures started the bench at 128000, imported 135000, and confirmed fresh card and default finish reads at 135000. The other finish kept its price and GBP currency. A targeted import changed the second finish independently. Repeated import and invalid-category rollback checks passed. |
| A finish without its own photography could show another finish's image | `assetSelector.ts`, `ProductGallery.tsx`, variant delete implementations | The two-finish fixture returned an empty gallery for the unphotographed finish. Shared photos have a label. Deleting a finish retires its exports and detaches its photos from the public catalogue. |
| Lille and Kanso referenced Soren geometry | Existing `packages/database/src/repairLegacyAssets.ts` | Verified as written on a populated upgraded database. First run repaired two rows. Second repaired zero. Soren retained its ready public GLB. |
| Models could be staged in public storage or published before promotion | `apps/api/src/routes/{adminProducts,assetDelivery}.ts`, `packages/storage/src/upload.ts`, both admin repositories | Anonymous local staging read failed. Promotion verifies the staged checksum and geometry, writes a deterministic versioned object, verifies delivery, then switches database state. Injected copy and database failures preserved the previous release. Concurrent approval retries converged on the same object. R2 and hybrid require a separate staging bucket with provider privacy checks. Cloudinary-only accepts photos and disables model upload. Live provider checks are pending. |
| Format selection mixed revisions and scopes | `schema.prisma`, `20261204000000_asset_release/migration.sql`, asset mappers and selectors, Studio pipeline panel | Both base/finish mixing directions and GLB-first and USDZ-first replacement passed. A release ID can contain one export of each format per product and finish. Superseded exports retire after promotion. Existing legacy GLBs can provide web preview. Native AR requires an explicitly reviewed release ID. |
| Photo validation accepted truncated raster data | `adminProducts.ts`, API manifest and lockfile, raster fixtures | Added a bounded full pixel decode for JPEG, PNG and WebP before storing bytes. A PNG truncated to its valid header failed publication while the complete image passed. |
| Preview shared the native launch action and QR remained in scope | Storefront AR, gallery and viewer modules, web manifest and lockfile | Preview opens the interactive gallery without enabling native AR. Android preparation opens the gallery and exposes the native action when the model loads. Quick Look uses an accessible direct USDZ link with one image child. Fixed-scale products also pass the Quick Look scaling flag. QR UI, test data and runtime dependency were removed. Production artifact checks passed. |
| Catalogue and Studio list hydrated whole products | Both repositories, list routes and schemas, Studio list and editor loader, storefront cards | Verified compact DTOs, active-only visibility, search and category filtering, stable ID tie-breaks and page boundaries, and full editor fetch on selection. The Studio 3D viewer also waits for an explicit preview action. See measurements below. |
| Missing build output could silently pass CI | `.github/workflows/ci.yml`, `phase2-workflows-and-routing.test.ts`, `audit-regressions.test.ts` | CI builds first and runs required artifact assertions plus PostgreSQL cases on a clean migrated service. Verified locally with both repositories. |
| Legacy databases required a migration rehearsal | Baseline migration and incremental release migration | Clean install passed. A populated disposable pre-release schema created with `db push` matched the baseline model before `migrate resolve`. All record fingerprints matched before and after the upgrade when excluding the new nullable release field. |
| Readiness inferred storage health from its provider name | `health.ts`, `assetDelivery.ts`, configuration schemas | Local readiness fetched a byte through the public delivery route. Missing object returned degraded readiness. Cloud uses a bounded delivery request to a configured existing object. |
| Backup helper only performed a dump | `packages/database/scripts/verify-backup-restore.mjs` | Restored a custom-format dump into a separate empty PostgreSQL database. Row counts and per-table fingerprints matched, then eight public media references were read from the separate recovery directory through its delivery origin. |
| SPA and standalone API delivery needed verification | Existing Vercel configurations, build-contract tests | Production Vite output and rewrite rules checked locally, including product deep links. Built API used explicit disposable PostgreSQL, authenticated Studio and local delivery. A deployed Vercel pilot remains pending. |

R2 staging checks the provider's managed and custom public domains before writing. Configure `R2_PRIVACY_API_TOKEN` with permission to read staging-bucket settings. The private bucket also needs to stay outside any separate public Worker delivery configuration. [Cloudflare R2 domain settings](https://developers.cloudflare.com/api/resources/r2/)

Quick Look link structure follows Apple’s browser integration guidance. [Apple Developer](https://developer.apple.com/documentation/arkit/previewing-a-model-with-ar-quick-look)

## Performance

### API

The disposable PostgreSQL catalogue contained 516 products, 1,030 finishes, 1,543 images and 1,544 model/archive records. It used the four seed products plus 512 deterministic copies of the two-finish Soren bench and its related rows. The API ran in-process through Hono using the same Prisma major version and Node runtime against the disposable PostgreSQL 19 instance. Each route had one first request followed by 20 sequential repeat requests. First-hit timings include normal process/cache warm-up and only the first route opened a database connection. No server or database caches were flushed between routes. Query counts include transaction control statements. Bytes are uncompressed response body bytes.

| Flow | First hit ms before → after | Warm median ms before → after | Median change | Warm p95 ms before → after | SQL statements before → after | Response bytes before → after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Catalogue, page 1, 24 cards | 123.1 → 73.7 | 23.6 → 8.4 | -64.4% | 29.3 → 9.8 | 8 → 6 | 67,414 → 13,734 |
| Catalogue, oak filter, 24 cards | 44.5 → 15.3 | 35.7 → 13.6 | -61.9% | 74.9 → 15.3 | 8 → 6 | 67,414 → 13,734 |
| Catalogue, page 18, 24 cards | 21.3 → 8.6 | 20.4 → 8.6 | -57.8% | 25.3 → 9.9 | 8 → 6 | 67,517 → 13,759 |
| Studio list, endpoint default | 334.1 → 8.3 | 248.5 → 6.4 | -97.4% | 358.0 → 7.6 | 5 → 6 | 1,782,002 → 11,687 |
| Studio product edit API | 7.8 → 9.6 | 4.1 → 3.2 | -22.0% | 5.2 → 5.5 | 5 → 5 | 3,389 → 3,389 |
| Soren product detail API | 6.5 → 5.9 | 4.2 → 3.2 | -23.8% | 4.9 → 4.0 | 5 → 5 | 2,752 → 2,752 |

The catalogue body dropped 80%. The final isolated run showed 58–64% lower median catalogue latency. Studio now returns 24 rows per page. Its list response fell 99.3% and its warm median fell 97.4%. Detail response sizes stayed the same. In a separate run that overlapped browser work, updated catalogue medians ranged from 9.4 to 18.7 ms.

`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` on the generated statements showed an index-only scan for the unfiltered count, an ordered index scan on the first page, and sequential scans on the low-selectivity oak filter and small relation tables. The later page used a sort and hash join. The measured improvement came from removing full list hydration and reducing payloads. This dataset did not justify adding a search index.

### Browser

| Flow | Cold before → after | Warm before → after | Change |
| --- | ---: | ---: | --- |
| Catalogue first page | 145,313 → 117,344 B | 37,124 → 9,564 B | Cold -19.2%, warm -74.2% |
| Catalogue oak filter | 145,313 → 117,344 B | 37,124 → 9,564 B | Cold -19.2%, warm -74.2% |
| Catalogue page 18 | 145,416 → 117,369 B | 37,227 → 9,589 B | Cold -19.3%, warm -74.2% |
| Soren photography | 115,990 → 112,877 B | 5,264 → 5,262 B | Cold -2.7%, warm essentially flat |
| Lille 2D-only detail | 113,797 → 113,386 B | 4,549 → 4,547 B | Cold -0.4%, warm essentially flat |
| First 3D transfer after click | 308,143 → 308,153 B | 0 → 0 B | Cold essentially flat, warm essentially flat |
| Click to visible and interactive 3D | 5,632 → 5,723 ms | 5,480 → 6,013 ms | Cold +1.6%, warm +9.7% |
| Studio list transfer | 2,233,690 → 119,312 B | 1,829,972 → 16,525 B | Cold -94.7%, warm -99.1% |
| Studio sign-in to list ready | 896 → 139 ms | 911 → 95 ms | Cold -84.5%, warm -89.6% |
| Studio edit transfer after list ready | 0 → 2,151 B | 0 → 2,151 B | Cold +2,151 B, warm +2,151 B |
| Studio row click to editor ready | 1,409 → 215 ms | 1,590 → 237 ms | Cold -84.7%, warm -85.1% |

The browser test used production Vite builds, headless Chrome with software WebGL, the same PostgreSQL workload and local static asset delivery. The synthetic copies share thumbnail object keys. The browser transfer figures describe this fixture and will vary with a real catalogue. Three cold browser contexts each made one warm repeat navigation. Chrome DevTools Protocol measured encoded bytes across the page, JSON and media, including the application shells and request overhead. The public browser page size was 12. The Studio baseline loaded 516 rows and auto-opened a product. The updated list loads 24 rows and opens the selected product on demand. Browser timings are medians of three samples.

Catalogue, photo-only detail and the Studio list stayed free of viewer code and model binaries. The deliberate 3D click fetched the viewer and the 4.8 kB Soren GLB. The final storefront entry was 100.23 kB gzip, compared with 100.50 kB, and the QR chunk fell from 11.52 kB gzip to zero. The lazy viewer remained about 302.8 kB gzip. First-3D transfer stayed flat and the final software-rendered run measured a small slowdown. An earlier run with competing local checks measured 8.57 seconds cold and 8.49 seconds warm. An isolated two-sample rerun before the final Quick Look markup update measured 5.45 → 5.60 seconds cold and 5.40 → 5.70 seconds warm. The pilot still needs a GPU-backed profile with real customer exports.

## Commands and rehearsal evidence

- Baseline `npm run db:generate && npm run build && npm test` passed after the test runner received local IPC permission. The baseline suite had 10 passing tests.
- Final verification used a temporary checkout copy with workspace credentials excluded. Commands were `npm ci --ignore-scripts`, `npm run db:generate`, `VITE_API_BASE_URL=http://localhost:4000 npm run build`, `npm test`, `npm run lint`, and `npm run typecheck`. The final run had 11 passing tests. `node_modules/.bin/tsc --noEmit -p tests/tsconfig.json` passed. Running `npm exec --offline -- tsx --test tests/phase2-workflows-and-routing.test.ts` with the storefront assets directory temporarily moved failed on the required build-artifact assertion as expected.
- Clean PostgreSQL used `npm run db:migrate:deploy --workspace @furniture/database` and `npm run db:seed` with both database URLs pointing to the disposable PostgreSQL 18.6 database. `AUDIT_TEST_POSTGRES=true npm exec --offline -- tsx --test tests/audit-regressions.test.ts` passed.
- Legacy rehearsal used `node_modules/.bin/prisma db push --schema /tmp/furniture-legacy.prisma --skip-generate`, `node_modules/.bin/prisma migrate diff --from-url "$legacy" --to-schema-datamodel /tmp/furniture-legacy.prisma --exit-code`, `psql COPY` to load records, `node_modules/.bin/prisma migrate resolve --schema packages/database/prisma/schema.prisma --applied 20261203000000_init`, then `npm run db:migrate:deploy --workspace @furniture/database`. The before/after fingerprints matched for 4 categories, 4 products, 4 dimension rows, 6 variants, 7 images and 8 asset records. Two runs of `npm run db:repair --workspace @furniture/database` returned 2 and 0 repairs.
- Restore ran `BACKUP_SOURCE_DATABASE_URL="$source" ISOLATED_DATABASE_URL="$recovery" RECOVERY_MEDIA_BASE_URL=http://127.0.0.1:54561 node packages/database/scripts/verify-backup-restore.mjs --execute`. The script used `pg_dump --format=custom --no-owner --no-acl` and `pg_restore --exit-on-error --single-transaction --no-owner --no-acl`. Read-back from a distinct recovery media directory passed for eight public references.
- Dependency screening with `npm audit --omit=dev --json` found a raster-decoder advisory during implementation. The decoder was updated to Sharp 0.35.6. The install then reported six remaining findings across the prior dependency tree. Review Hono, Prisma CLI dependencies and Zod before public launch. [Sharp advisories](https://github.com/lovell/sharp/security/advisories)

The API workload ran with `DATABASE_URL="$benchmark_db" node --import tsx /tmp/furniture-bench.cjs`. The browser driver ran with `bash /tmp/furniture-run-browser.sh "$api_build" "$storefront_dist" "$studio_dist"`. Both pointed to the synthetic fixture. The temporary browser driver also ran the Studio and mobile acceptance flows against local storage.

## Pilot gates

| Gate | Evidence still needed | Effect |
| --- | --- | --- |
| Client catalogue and media | Reconciled SKU and finish list, measured dimensions, source photography, and reviewed GLB/USDZ exports for the same real SKU, finish and release. | Blocks validation of the real catalogue and room-placement pilot. |
| Provider and deployment | Authorized disposable R2 or hybrid namespace, a dedicated private staging bucket and privacy token, known delivery objects, HTTPS storefront/API origins, and anonymous staging and approved-delivery results. Verify Vercel rewrites and response headers on the deployed staging app. | Blocks hosted pilot and public launch. Local publication and delivery passed. |
| Physical device placement | For each Android and iPhone run, record device, OS, SKU, finish, release, launch result, floor contact, orientation and measured placement error. Exercise cold launch, retry and return to photos. | Blocks acceptance of native placement and scale claims. |
| Recovery and dependencies | Rehearse against the deployed recovery origin and verify archived private assets using authorized recovery credentials. Review the six existing advisories and verify the runtime configurations and dependency updates before launch. | Blocks production operational sign-off. |

The browser acceptance run created the draft and both finishes through Studio, uploaded two finish photographs, imported a price change, published in Studio, found the listing through storefront search and verified both finish links. The interrupted-publication test exercised the authenticated Studio API and local storage. It used a real GLB and a synthetic USDZ container fixture. Mobile Chromium emulation confirmed explicit Android launch gestures on cold and warm viewer paths, simulated native launch failure and preserved finish selection on return to photography. Browser capability emulation also verified the iPhone link structure and fixed-scale flag. Native iPhone rendering and real-world dimension checks require the actual pair on physical phones.
