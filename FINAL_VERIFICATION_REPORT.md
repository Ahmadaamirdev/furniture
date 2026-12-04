# Final Verification Report

**Project:** Atelier Nord — Branded Furniture Catalogue & Spatial AR Platform  
**Base Revision:** `2764b98`  
**Verification Date:** 2026-12-03

---

## 1. Executive Summary

All actionable software engineering, security, 3D/AR pipeline, UI/UX, performance, build, and automated testing tasks in `IMPLEMENTATION_PLAN.md` (T01–T12, T14–T18) have been implemented and verified locally. T13 (Commercial Handoff) was intentionally kept at the catalogue-only boundary because no client-approved checkout or enquiry workflow was specified. T19 (Staging Rollout & Physical Device AR Sign-Off) is locally rehearsed and documented, while live cloud provisioning, real client merchandise photography/3D models, and physical iPhone/Android floor-tracking tests remain external dependencies.

---

## 2. Requirement-by-Requirement Verification (R01–R18)

| Req | Status | Verification Summary |
|---|---|---|
| R01 · Branded React + Tailwind website | **Implemented & Locally Verified** | Fixed broken Tailwind `@source` path (`../../../../packages/ui/src`), restored `.animate-spin` and `@furniture/ui` styles, removed prototype footer copy, verified desktop & `390×844` mobile layout in browser. |
| R02 · Complete client catalogue & browse | **Implemented & Locally Verified** | Full URL-synced pagination (`page`, `totalPages`, `pageSize`), category filter, AR-only toggle, sorting with `id` tie-breakers, material/variant search parity across Seed and Prisma, plus idempotent SKU import (`POST /api/v1/admin/products/import`). Client SKU spreadsheet remains an external input. |
| R03 · Collect images, specs & dimensions | **Implemented & Locally Verified** | Studio now supports product editing (`PATCH /api/v1/admin/products/:id`), variant CRUD, magic-byte raster image decoding (PNG/JPEG/WebP dimensions recorded automatically), primary replacement, image reordering, and removed fake pre-filled form defaults. |
| R04 · View product details & prices | **Implemented & Locally Verified** | Variant switching updates SKU, price, currency, dimensions override, photography, and URL `?variant=` parameter cleanly. |
| R05 · Tripo AI generation workflow | **Workflow Supported** | Studio labels the `Tripo AI → Blender → Staged Inspection → AR Release` pipeline and archives private `.blend` masters; Tripo AI itself is an external production step. |
| R06 · Blender preparation & scale checks | **Implemented & Locally Verified** | `inspectGlbBytes` now computes scene/world-space bounding boxes using full node TRS/matrix hierarchy, counts triangles per glTF primitive mode, verifies real primitive Draco extensions, and persists inspection reports on each release. |
| R07 · GLB export for web & Android | **Implemented & Locally Verified** | Removed wrong `soren-oak-bench.glb` association from Lille Lounge Chair and Kanso Low Credenza; Soren Bench GLB (`1.50 × 0.42 × 0.45 m`) renders in `<model-viewer>`; genuine GLBs for the remaining client pieces are external artist deliverables. |
| R08 · USDZ export for iPhone | **Infrastructure Implemented** | `inspectUsdzBytes` now validates ZIP Central Directory, root `.usd`/`.usda`/`.usdc` presence, uncompressed STORE method (0), and 64-byte alignment; staged approval gates `ar_ready`. Genuine `.usdz` binaries remain external artist deliverables. |
| R09 · Interactive 3D preview (`<model-viewer>`) | **Implemented & Locally Verified** | Lazy-loaded `ProductViewer` renders Soren Bench in Chrome, supports Dimensions overlay (`Catalogue Spec`), Warm Studio / Daylight lighting toggle, fixed `cameraOrbit` reset, and working error-retry listener reattachment. |
| R10 · View in Your Room CTA | **Implemented & Locally Verified** | `ArLaunchPanel` surfaces platform-appropriate mobile CTAs (`<a rel="ar">` on iOS Quick Look, Android Scene Viewer CTA, QR modal on desktop), gates on `VITE_ENABLE_AR` and approved assets, and listens to `ar-status` failures. |
| R11 · Scan QR to continue on phone | **Implemented & Locally Verified** | `ArQrModal` encodes canonical HTTPS origin + slug + `?variant=...`, supports `Escape`, focus trap, focus return, and `Copy Link` button. Verified in browser at `http://localhost:5173`. |
| R12 · Android Scene Viewer | **Implemented (Physical Device Pending)** | Prioritizes `ar-modes="scene-viewer quick-look webxr"` on `<model-viewer>` and checks Android Chrome/WebView capability alongside approved GLB availability. Physical Android ARCore device placement remains external. |
| R13 · iPhone Quick Look | **Implemented (Physical Device Pending)** | Supplies approved `ios-src` and direct `rel="ar"` link when an approved USDZ release exists. Physical iPhone Quick Look placement requires a real `.usdz` export and iOS device. |
| R14 · Floor placement & scale locking | **Implemented (Physical Device Pending)** | Enforces `ar-scale="fixed"` when `arScaleLocked` is true, validates world-space floor origin (`minYOffsetMeters` within `±0.02 m`) before AR approval, and surfaces floor-tracking recovery instructions on AR failure. |
| R15 · Backend & PostgreSQL | **Implemented & Locally Verified** | Hono API + Prisma/PostgreSQL with initial SQL migration baseline, `repairLegacyAssets.ts`, `/health/live`, `/health/ready`, and parity-aligned Prisma/Seed repositories. |
| R16 · Object & image storage | **Implemented & Locally Verified** | Local, Cloudinary, R2, and Hybrid adapters with strict `R2_PRIVATE_BUCKET_NAME` enforcement (no fallback to public bucket), Range-streaming `/assets/*` route, and unreferenced storage cleanup on asset/image deletion. |
| R17 · Hosting on Vercel + API | **Configured (Deployment Pending)** | Added `apps/web/vercel.json` and `apps/admin/vercel.json` SPA rewrites & security headers, compiled Node API artifact (`apps/api/dist/server.mjs`), and fail-closed production env checks. |
| R18 · Commercial objective | **Catalogue-Only Preserved** | Kept storefront focused on discovery, specifications, pricing, and AR evaluation without fabricating unapproved cart/payment flows. |

---

## 3. Audit Findings Resolution (F01–F20)

- **F01 (Studio auth):** Resolved (`adminProducts.ts` enforces constant-time Bearer token comparison, returns `503` if unconfigured, and `assertRuntimeConfigSafety` refuses production startup without `ADMIN_API_TOKEN`).
- **F02 (Unpublished data leak):** Resolved (`status` removed from `ProductQueryFilter`; public queries hardcode `status: 'active'` and filter assets to `isPublic && format !== 'blender_source' && status === 'ready' && stage === 'ar_ready'`).
- **F03 (Private storage isolation):** Resolved (`R2StorageUploadAdapter` refuses private uploads without a distinct `R2_PRIVATE_BUCKET_NAME`; `staging/` added to `PRIVATE_KEY_PREFIXES`; `/assets/*` returns `403` for `private/` and `staging/`).
- **F04 & F17 (Upload resource limits & MIME/SVG trust):** Resolved (bounded pre-read stream + `413` Content-Length check + timeout + concurrency cap; magic-byte raster decoder `inspectRasterImageBytes` computes exact dimensions and rejects SVG/script payloads; Range streaming in `assets.ts` with `nosniff`).
- **F05 & F18 (Asset consistency & removal lifecycle):** Resolved (`@@unique([productId, format, version])`, variant ownership check before upload, checksum idempotency, transactional reservation, staging->promotion on approval, version retirement without reuse, `variant.imageIds` sync, and reference-checked storage cleanup).
- **F06 (Wrong/stale finish):** Resolved (`seedData.ts` wrong GLBs withdrawn, `selectBestPublicAsset` sorts by highest `version`, never leaks another variant's asset, and keeps GLB/USDZ finish-aligned; upload scale validation uses variant `dimensionsOverride` when present).
- **F07 (Incomplete publication):** Resolved (`evaluatePublicationReadiness` guards creation as active, status transitions to active, and prevents deleting the sole/primary image of an active product).
- **F08 (Mode drift & health):** Resolved (`/health/live` vs `/health/ready`, production refusal of `USE_SEED_DATA=true` / `STORAGE_PROVIDER=local` / missing `VITE_API_BASE_URL` without `VITE_DEMO_MODE=true`).
- **F09 (Query parity & scale):** Resolved (material/variant search aligned across Seed and Prisma, secondary `id` tie-breaker on all sorts, `/api/v1/products/by-id/:id` endpoint added).
- **F10 & F11 (Races & error recovery):** Resolved (`useCatalogue` search debounce + category caching + sequence guard; `useProductDetail` settles product/categories independently; `ResponsiveImage` error state keyed by `src`; `ProductViewer` & `StudioViewer` listener reattachment fixed across retries).
- **F12 (Studio form & errors):** Resolved (`CreateProductForm` continuous slug derivation until manual edit + non-fake placeholders; `DomainError` -> 400/404/409/422; `AdminApp` explicit Sign-In form, per-row loading/error states, persisted inspection state, file reset on product change).
- **F13 (Visual & a11y defects):** Resolved (`@source "../../../../packages/ui/src"`, `<a>` product cards, WAI-ARIA tabs/panels with Arrow keys, wrapped Studio header, `prefers-reduced-motion`, accessible `ArQrModal` with Escape/focus-trap/focus-return/Copy Link).
- **F14 (Initial load & image delivery):** Resolved (lazy-loaded 3D viewer and QR modal, responsive `srcSet` options for Cloudinary).
- **F15 & F16 (Delivery, ops & contracts):** Resolved (Node `>=20.19.0`, compiled `apps/api/dist/server.mjs`, explicit `zod` dependencies, Prisma initial migration SQL, Zod-validated `apps/admin` API client, shared base product mapper).
- **F19 & F20 (QR deep links & viewer controls):** Resolved (guarded `decodeURIComponent`, `?variant=` deep linking, canonical HTTPS QR URLs, `cameraOrbit` reset property fix, accurate `Catalogue Spec` overlay label).

---

## 4. Measured Performance & Bundle Evidence

| Artifact | Baseline (`2764b98`) | Final Build | Improvement |
|---|---|---|---|
| `@furniture/web` entry JS | `1,433.52 kB` (gzip `409.05 kB`) | **`341.44 kB`** (gzip `100.50 kB`) | **-76.2% raw** (-75.4% gzip) |
| `@furniture/web` lazy chunks | None | `ArQrModal` `29.16 kB`, `ProductViewerSection` `1,080.96 kB` | Loaded on demand only |
| `@furniture/web` CSS | `24.17 kB` (missing `@furniture/ui`) | `28.48 kB` (includes `.animate-spin` & UI tokens) | Complete UI CSS |
| `@furniture/admin` entry JS | `1,391.87 kB` (gzip `392.84 kB`) | **`343.22 kB`** (gzip `96.97 kB`) | **-75.3% raw** (-75.3% gzip) |
| `@furniture/api` build | Uncompiled (`tsx` at runtime) | Compiled `dist/server.mjs` | Zero devDependency runtime |

---

## 5. Automated & Local Verification Results

All automated checks passed after the final code changes against isolated in-memory/local-disk test environments (remote Neon DB and Cloudinary in `.env.local` were untouched):

- **Production Build (`npm run build`)**: Passed (`@furniture/admin`, `@furniture/api`, `@furniture/web`).
- **ESLint (`npm run lint`)**: Passed with 0 errors and 0 warnings across all `.ts`/`.tsx` files including `tests/`.
- **TypeScript (`npm run typecheck`)**: Passed across all 9 workspace packages/apps.
- **Automated Regression Tests (`npm test`)**: **10/10 tests passed** across `tests/phase1-security-and-pipeline.test.ts` and `tests/phase2-workflows-and-routing.test.ts`.
- **Compiled API Server Verification (`node apps/api/dist/server.mjs`)**: Verified live HTTP responses on isolated port `4199` (`GET /health/ready` -> `200`, `GET /api/v1/products` -> `200`, `GET /api/v1/admin/products` -> `401` unauthenticated / `200` authenticated, `GET /assets/models/soren-oak-bench.glb` with `Range` -> `206 model/gltf-binary`, `GET /assets/private/blender/x.blend` -> `403`).
- **Browser E2E Verification (Headless Chrome via browser subagent on `http://localhost:5173` & `http://localhost:5174`)**:
  - Verified 4 catalogue items, exclusive `3D / AR` badge on Soren Bench only, Lille Lounge Chair showing `3D Export Pending`, `?variant=var-soren-smoked` URL & QR modal SVG + `Copy Link` + `Escape` close, `<model-viewer>` rendering + `Dimensions` + `Reset View`, `390×844` mobile layout with zero horizontal overflow, and Studio `401` sign-in gate followed by authenticated table & variant editor load with zero console errors.
- **Backup/Restore Script (`node packages/database/scripts/verify-backup-restore.mjs`)**: Dry-run verified. (`npm audit --omit=dev` could not reach `registry.npmjs.org` due to offline DNS `EAI_AGAIN` during session; baseline advisories remain documented in `PROJECT_AUDIT.md`).

---

## 6. Remaining External Dependencies & Production Deployment Checklist

Before public launch, the release owner must complete the following external steps:

1. **Client Content & Genuine 3D Assets:** Supply real client SKU inventory, studio raster photography, and Blender-calibrated `.glb` + `.usdz` asset pairs for each AR-enabled SKU/variant, then stage and approve each release in Studio.
2. **Database Migration & Legacy Repair:**
   - Back up the target PostgreSQL database (`pg_dump --format=custom`).
   - If migrating an existing database originally initialized with `prisma db push`, baseline or apply `packages/database/prisma/migrations/20261203000000_init/migration.sql` using `prisma migrate resolve` / `npm --workspace=@furniture/database run db:migrate:deploy`.
   - Run `npm --workspace=@furniture/database run db:repair` to ensure legacy `soren-oak-bench.glb` associations on Lille Chair / Kanso Credenza are deprecated.
3. **Production Environment & Storage Isolation:**
   - Provision `ADMIN_API_TOKEN` (strong secret), `NODE_ENV=production`, `USE_SEED_DATA=false`, `ALLOW_INSECURE_DEMO_ADMIN=false`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, and `STORAGE_PROVIDER=r2` or `hybrid` (with a separate `R2_PRIVATE_BUCKET_NAME` for private `.blend` and staging objects).
   - Deploy `apps/web` and `apps/admin` to Vercel with `VITE_API_BASE_URL`, `VITE_APP_URL` (HTTPS), `VITE_ASSET_BASE_URL`, `VITE_STORAGE_PROVIDER`, and `VITE_DEMO_MODE=false`.
   - Deploy `apps/api` (`npm --workspace=@furniture/api run build && npm --workspace=@furniture/api run start`) to a Node `>=20.19.0` host.
4. **Physical Device AR Sign-Off:** Scan the canonical HTTPS QR code on at least one ARCore Android device (Scene Viewer) and one iOS Safari device (AR Quick Look), verifying 1:1 physical dimensions, floor placement, and camera-denial/unsupported fallback.
5. **Rollback Procedure:** Keep the previous Vercel deployment, previous API build, and immutable `models/<slug>/v<N>-<id>/...` storage keys intact; if a regression occurs, re-point Vercel/API to the previous release and use `pg_restore` from the pre-release backup if schema/data rollback is required.
