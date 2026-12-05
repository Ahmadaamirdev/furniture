# Atelier Nord — Furniture Catalogue & Spatial AR Platform

A modular monorepo foundation for a branded furniture catalogue and e-commerce platform with interactive 3D inspection and mobile Augmented Reality ("View in Your Room").

---

## 1. Project Purpose

Customers browsing high-consideration furniture need more than static photography: they need verified real-world dimensions, material clarity, interactive 3D inspection, and 1:1 scale AR placement in their own room before purchasing.

This codebase establishes the **architectural foundation** for that platform—cleanly separating UI, domain contracts, validation boundaries, asset resolution, 3D/AR rendering, and data persistence so the project can evolve from a fast local prototype into a production platform without rewriting core application code.

---

## 2. Architectural Principles & Reasoning

1. **Monorepo with Clear Package Boundaries**: Uses npm workspaces so frontend apps and future backend/worker services share exact domain types, validation schemas, and configuration without copy-pasting definitions.
2. **No Premature Microservices**: Keeps the initial runtime simple (one React web app + modular internal layers) while preserving clean seams to extract `apps/api`, `apps/admin`, and `apps/worker` later.
3. **Database-Agnostic Domain Layer**: UI components and hooks never import database drivers or query logic directly. They depend on `ProductRepository` and `CategoryRepository` interfaces (`@furniture/types`). Today these are backed by validated seed data; tomorrow a PostgreSQL/Prisma repository drops in behind the same interface.
4. **Provider-Independent Asset & Storage Layer**: UI components never hardcode Cloudflare R2, AWS S3, Cloudinary, or CDN URLs. They request resolved URLs through `AssetStorageAdapter` and `assetSelector` helpers.
5. **Strict Public vs. Private 3D Asset Boundary**: Internal Blender source files (`.blend`) are modeled in `ProductAsset` (`format: 'blender_source'`, `isPublic: false`) and stripped out at the repository/validation boundary (`StorefrontProduct` / `publicProductAssetSchema`) so customer-facing clients can never access private source geometry.
6. **Isolated 3D/AR Viewer**: `@google/model-viewer` is imported in a single wrapper (`apps/web/src/components/viewer/ProductViewer.tsx`). The rest of the app passes technology-agnostic `ProductViewerSources` (`glbUrl`, `usdzUrl`, `posterUrl`, `arScale`), allowing the underlying rendering engine to be swapped later without touching product pages.

---

## 3. Monorepo Folder Structure

```text
.
├── apps/
│   ├── admin/                        # Studio portal: product drafts, 3D inspection, GLB/USDZ/.blend uploads
│   ├── api/                          # Typed Hono REST API (catalogue, admin pipeline, local asset delivery)
│   └── web/                          # Main customer-facing React + TypeScript + Tailwind CSS app
│       ├── public/assets/            # Prototype local static images & sample GLB model
│       └── src/
│           ├── app/                  # App shell, layout, header, footer, route orchestration
│           ├── components/viewer/    # Isolated Google Model Viewer wrapper + loading/error states
│           ├── features/             # Feature-sliced UI & domain modules
│           │   ├── ar/               # Mobile AR capability detection & placement status panel
│           │   ├── categories/       # Category tabs, search, AR-only filter, sorting
│           │   ├── products/         # Catalogue grid, product cards, detail view, gallery, variants
│           │   └── viewer/           # Product-to-viewer source adapter section
│           ├── hooks/                # Data-fetching and client navigation hooks
│           ├── lib/
│           │   ├── assets/           # AssetStorageAdapter & GLB/USDZ/image selectors
│           │   ├── repositories/     # API client & seed fallback repositories
│           │   └── config.ts         # Browser-safe runtime config loader
│           ├── styles/               # Tailwind CSS v4 theme & base styles
│           └── types/                # Web-only UI types (routing)
│
├── packages/
│   ├── 3d/                           # Binary GLB/USDZ inspection, triangle/bounds metrics, AR scale validation
│   ├── config/                       # Centralized env parsing & defaults (`@furniture/config`)
│   ├── database/                     # PostgreSQL Prisma schema, mappers, Prisma & seed repositories
│   ├── storage/                      # Provider-independent storage adapters (`local`, `r2`, `s3`, `cloudinary`)
│   ├── types/                        # Shared TypeScript domain, repo, storage & viewer contracts
│   ├── ui/                           # Reusable brand design-system components (`@furniture/ui`)
│   └── validation/                   # Zod schemas & boundary validators (`@furniture/validation`)
```
│
├── .env.example                      # Documented environment variables (no secrets)
├── eslint.config.mjs                 # Strict TypeScript + React Hooks ESLint configuration
├── tsconfig.base.json                # Shared strict TypeScript compiler options
└── package.json                      # Workspace scripts (`dev`, `build`, `typecheck`, `lint`)
```

### Implemented Modules

- `apps/api/` — Hono REST API (`@furniture/api`) with constant-time admin bearer authentication, bounded streaming uploads, raster image decoding, GLB/USDZ validation & approval, `/health/live`, `/health/ready`, and compiled Node entrypoint (`dist/server.mjs`).
- `apps/admin/` — Internal Studio portal (`@furniture/admin`) for creating/editing products, managing variants, replacing/reordering photography, staging and approving GLB/USDZ releases, and archiving private `.blend` sources.
- `apps/web/` — Next.js App Router storefront (`@furniture/web`) with server-rendered catalogue and product pages, URL-synced filtering/pagination, variant deep linking, lazy-loaded Google Model Viewer, and iOS Quick Look / Android Scene Viewer AR launches.
- `packages/database/` — PostgreSQL Prisma schema, versioned migrations, mappers, integrity audit, and parity-aligned Prisma & Seed repositories.
- `packages/storage/` — Storage adapters for Local Disk, Cloudinary, Cloudflare R2 (requiring a dedicated `R2_PRIVATE_BUCKET_NAME` for private `.blend`/staging objects), and Hybrid delivery.
- `packages/3d/` — Scene/world-space GLB inspection, ZIP Central Directory USDZ validation, raster image header decoding, and 1:1 scale checks.

---

## 4. 3D & AR Asset Pipeline

The intended production content workflow is:

```text
Product images & physical specifications
  → 3D model generation (Tripo AI)
  → Blender (scale calibration to real-world cm/mm, mesh decimation, PBR cleanup)
  → Export public web/AR formats + archive private source
      ├── .glb            (Web 3D viewer, Android Scene Viewer & WebXR)
      ├── .usdz           (iOS AR Quick Look)
      └── .blend [private](Archived internally; never exposed to storefront)
  → Object/CDN Storage (metadata + URLs persisted in PostgreSQL)
  → Storefront <ProductViewer /> (Google Model Viewer)
```

### Scale Accuracy for AR
Furniture AR requires `1:1` real-world proportions (`ar-scale="fixed"` in `<model-viewer>`). Blender dimension correction ensures a 150 cm bench appears 150 cm wide when placed on a customer's floor via iOS Quick Look or Android Scene Viewer.

### Demo camera placement

Open `/demo-models` and select a model. Serve the storefront over HTTPS for phone testing. In Chrome on an Android phone with ARCore and Google Play Services for AR, tap **View in your room** to open the camera with measurements in centimeters. On iPhone in Chrome or Safari, tap **View in your room** to open the USDZ in Apple Quick Look. Point the camera at a clear floor and follow the placement prompts. The demos use fixed scale so you can check the fit.

---

## 5. Future Database & Storage Integration

### PostgreSQL (Planned in `packages/database`)
- Store **relational domain entities and asset metadata only**: `Product`, `Category`, `ProductVariant`, `ProductImage`, `ProductAsset`, `ProductDimension`, plus future `Inventory`, `User`, and `Order`.
- **Never store** `.glb`, `.usdz`, `.blend`, or high-resolution images as binary blobs inside PostgreSQL.
- Implement `ProductRepository` and `CategoryRepository` using Prisma Client and swap them into the composition root (`apps/web/src/lib/repositories/index.ts` or `apps/api`).

### Object & Image Storage (Planned in `packages/storage`)
- Store binary 3D models and studio photography in object storage (Cloudflare R2, AWS S3, or Cloudinary).
- Persist only `storageKey`, `url`, `version`, `fileSizeBytes`, `status`, and `isPublic` in PostgreSQL.
- Implement `AssetStorageAdapter` for the chosen provider so image resizing, CDN domains, and versioned cache-busting remain decoupled from React components.

---

## 6. Local Development

### Prerequisites
- Node.js `>= 20.19.0`
- npm `>= 10`

### Setup

1. Install workspace dependencies from the repository root:
   ```bash
   npm ci --ignore-scripts
   ```
2. Copy `.env.example` to `.env` (or `.env.local`) and set `ADMIN_API_TOKEN`:
   ```bash
   cp .env.example .env
   ```
3. Generate the Prisma client:
   ```bash
   npm run db:generate
   ```
4. Start the storefront:
   ```bash
   npm run dev
   ```
   The app starts at `http://localhost:5173`. When the storefront URL points to the configured local API port, this command starts the Hono API if needed and waits for it before starting Next.js. Use `npm run dev:web` to start only the storefront.
5. Optional — Run the API separately (`http://localhost:4000`) or start Admin Studio (`http://localhost:5174`):
   ```bash
   npm run dev:api
   npm run dev:admin
   ```
   To connect the storefront to the API, set `STOREFRONT_API_URL="http://localhost:4000"` in `.env`. Studio reads `VITE_API_BASE_URL`.
   To back `apps/api` with PostgreSQL instead of the seed fallback, set `DATABASE_URL` and `DATABASE_URL_UNPOOLED`, then run:
   ```bash
   npm --workspace=@furniture/database run db:migrate:deploy
   npm run db:seed
   ```

### Verification Commands

- **Type-check all workspaces**:
  ```bash
  npm run typecheck
  ```
- **Lint all TypeScript / TSX files**:
  ```bash
  npm run lint
  ```
- **Run automated regression tests**:
  ```bash
  npm run build
  npm test
  ```
- **Production build (web, admin, and compiled API `apps/api/dist/server.mjs`)**:
  ```bash
  npm run build
  ```
- **Start compiled API in production**:
  ```bash
  npm --workspace=@furniture/api run start
  ```

---

The Next.js storefront keeps its development and preview port at 5173. For an API-free production preview, run:

```bash
STOREFRONT_API_URL= STOREFRONT_DEMO_MODE=true NEXT_PUBLIC_STORAGE_PROVIDER=local NEXT_PUBLIC_ASSET_BASE_URL= npm run build --workspace @furniture/web
STOREFRONT_API_URL= STOREFRONT_DEMO_MODE=true npm run preview
```

For Vercel, select the Next.js framework for `apps/web` and set the storefront environment variables below. The storefront reads the Hono API at request time so catalogue edits appear on the next load. Existing root `VITE_*` storefront settings are accepted as fallbacks during migration.

## 7. Environment Configuration

See [`.env.example`](.env.example) for the complete list of supported variables:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME` | Storefront | Brand display name |
| `STOREFRONT_API_URL` | Storefront server | Optional absolute Hono API origin override. Vercel Services production uses the project domain and its `/api/*` rewrite by default. |
| `STOREFRONT_SERVICE_API_URL` | Storefront server | URL injected by the Vercel service binding for preview and local Services deployments |
| `STOREFRONT_DEMO_MODE` | Storefront server | Enables the sample catalogue for a production preview when no API origin is set |
| `NEXT_PUBLIC_ASSET_BASE_URL` | Storefront | Optional CDN or object-storage origin |
| `NEXT_PUBLIC_STORAGE_PROVIDER` | Storefront | Media delivery adapter |
| `NEXT_PUBLIC_ENABLE_AR` | Storefront | Enables mobile AR controls |
| `VITE_API_BASE_URL` | Studio browser | Hono API origin |
| `DATABASE_URL` | Server (`apps/api`, `packages/database`) | PostgreSQL connection string for Prisma |
| `API_PORT` | Server (`apps/api`) | Port for the Hono REST API (default `4000`) |
| `USE_SEED_DATA` | Server (`apps/api`) | Forces seed repository fallback even when `DATABASE_URL` is set |
| `NEXT_PUBLIC_APP_URL` | Storefront and API | Public web origin for canonical links and CORS |
| `ASSET_BASE_URL` | Server | Storage/CDN origin for URL resolution |
| `STORAGE_PROVIDER` | Server | Active storage adapter (`local`, `r2`, `s3`, `cloudinary`, `hybrid`) |
| `CLOUDINARY_URL` | Server | Cloudinary connection URL (`cloudinary://...`) for `cloudinary` or `hybrid` |
| `CLOUDINARY_MAX_RAW_MB` | Server | Max raw file size in MB for Cloudinary uploads (default `10` for Free plan) |
| `R2_ACCOUNT_ID` | Server | Cloudflare Account ID for R2 S3 endpoint (`r2` / `hybrid`) |
| `R2_BUCKET_NAME` | Server | Cloudflare R2 bucket name for public 3D models (`r2` / `hybrid`) |
| `R2_PRIVATE_BUCKET_NAME` | Server | Separate private R2 bucket required for model and archive staging |
| `R2_PRIVACY_API_TOKEN` | Server | Cloudflare API token that can read private staging bucket domain settings |
| `STORAGE_READINESS_KEY` | Server | Known public object key for the delivery probe |
| `R2_ACCESS_KEY_ID` | Server | Cloudflare R2 S3 Access Key ID |
| `R2_SECRET_ACCESS_KEY` | Server | Cloudflare R2 S3 Secret Access Key |
| `R2_PUBLIC_BASE_URL` | Server | Public R2 delivery domain (`https://pub-...r2.dev` or custom CDN) |

**Security rule:** Never commit `.env` files or real credentials into version control.

---

## 8. Intentionally Deferred / External Dependencies

The following capabilities remain out of scope or depend on external client/infrastructure provisioning:
- Checkout, payment processing, inventory, and order fulfillment are outside the room-placement scope
- Real client SKU inventory, studio photography, and custom-modeled GLB/USDZ pairs (only sample Soren Bench GLB is bundled; client assets must be staged & approved in Studio)
- Live cloud provisioning & physical-device AR placement sign-off on iOS Safari Quick Look and Android Chrome Scene Viewer

### Model release and storage

Use the same new release ID for matching GLB and USDZ exports from the same product and finish. Approving the first format switches that scope to the new release. The other platform becomes available after its matching export is approved. A blank release ID publishes the file as a standalone release. Re-upload and review legacy exports to enable native AR for them.

Local model staging uses a directory outside the public root. For R2 and hybrid storage, provision a separate private R2 bucket with managed and custom public domains disabled, then configure the read-only settings token described above. Cloudinary-only storage supports photography. Configure `STORAGE_READINESS_KEY` to an existing, small asset on the public delivery origin.

### Database upgrade and recovery

For a clean installation, run `npm run db:migrate:deploy --workspace @furniture/database`. For a legacy database created with Prisma `db push`, compare its actual schema against the initial migration on a disposable copy and resolve the baseline only after confirming a match. Capture catalogue counts and verify prices, finish associations and media references after deploying incremental migrations.

Run `node packages/database/scripts/verify-backup-restore.mjs` for the restore options. The execution mode requires a populated source, an empty recovery database with a distinct name and a recovery media delivery origin.
