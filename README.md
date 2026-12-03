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

### Planned Expansion Path

When ready to move beyond the prototype stage, the monorepo expands cleanly without restructuring existing packages:

- `apps/api/` — HTTP/REST or tRPC backend consuming `@furniture/validation`, `@furniture/config`, and `packages/database`.
- `apps/admin/` — Internal studio dashboard for managing products, variants, and Blender-to-GLB/USDZ asset pipelines.
- `apps/worker/` — Asynchronous background jobs for 3D optimization, thumbnail rendering, and asset validation.
- `packages/database/` — PostgreSQL + Prisma schema and repository implementations fulfilling `ProductRepository` / `CategoryRepository`.
- `packages/storage/` — Concrete `AssetStorageAdapter` implementations for Cloudflare R2, AWS S3, or Cloudinary.
- `packages/3d/` — Shared 3D metadata inspection, LOD/polycount rules, and AR asset verification utilities.
- `packages/auth/` — Authentication & RBAC for customer accounts and studio admin access.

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
- Node.js `>= 20`
- npm `>= 10`

### Setup

1. Install workspace dependencies from the repository root:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (or `apps/web/.env.local`) and adjust if needed:
   ```bash
   cp .env.example .env
   ```
3. Generate the Prisma client:
   ```bash
   npm run db:generate
   ```
4. Start the web application (standalone seed mode):
   ```bash
   npm run dev
   ```
   The app starts at `http://localhost:5173`.
5. Optional — Start the backend API (`http://localhost:4000`) and Studio Admin (`http://localhost:5174`):
   ```bash
   npm run dev:api
   npm run dev:admin
   ```
   To connect `apps/web` to `apps/api`, set `VITE_API_BASE_URL="http://localhost:4000"` in `.env`.
   To back `apps/api` with PostgreSQL instead of the seed fallback, set `DATABASE_URL` and run:
   ```bash
   npm run db:push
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
- **Production build**:
  ```bash
  npm run build
  ```

---

## 7. Environment Configuration

See [`.env.example`](.env.example) for the complete list of supported variables:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `VITE_APP_NAME` | Browser | Brand display name |
| `VITE_APP_URL` | Browser | Public frontend origin |
| `VITE_API_BASE_URL` | Browser | Optional `apps/api` origin (falls back to seed data if empty) |
| `VITE_ASSET_BASE_URL` | Browser | Optional CDN/object-storage origin for `/assets/*` |
| `VITE_ENABLE_AR` | Browser | Enables or disables AR placement controls |
| `DATABASE_URL` | Server (`apps/api`, `packages/database`) | PostgreSQL connection string for Prisma |
| `API_PORT` | Server (`apps/api`) | Port for the Hono REST API (default `4000`) |
| `USE_SEED_DATA` | Server (`apps/api`) | Forces seed repository fallback even when `DATABASE_URL` is set |
| `NEXT_PUBLIC_APP_URL` | Server | Public web origin for CORS & link generation |
| `ASSET_BASE_URL` | Server | Storage/CDN origin for URL resolution |
| `STORAGE_PROVIDER` | Server | Active storage adapter (`local`, `r2`, `s3`, `cloudinary`, `hybrid`) |
| `CLOUDINARY_URL` | Server | Cloudinary connection URL (`cloudinary://...`) for `cloudinary` or `hybrid` |
| `CLOUDINARY_MAX_RAW_MB` | Server | Max raw file size in MB for Cloudinary uploads (default `10` for Free plan) |
| `R2_ACCOUNT_ID` | Server | Cloudflare Account ID for R2 S3 endpoint (`r2` / `hybrid`) |
| `R2_BUCKET_NAME` | Server | Cloudflare R2 bucket name for public 3D models (`r2` / `hybrid`) |
| `R2_PRIVATE_BUCKET_NAME` | Server | Optional dedicated private R2 bucket for `.blend` archives |
| `R2_ACCESS_KEY_ID` | Server | Cloudflare R2 S3 Access Key ID |
| `R2_SECRET_ACCESS_KEY` | Server | Cloudflare R2 S3 Secret Access Key |
| `R2_PUBLIC_BASE_URL` | Server | Public R2 delivery domain (`https://pub-...r2.dev` or custom CDN) |

**Security rule:** Never commit `.env` files or real credentials into version control.

---

## 8. Intentionally Deferred (Next Stages)

The following capabilities are **not** implemented yet:
- Authentication, user accounts, and RBAC (`packages/auth`)
- Shopping cart, checkout, and payment processing
- Inventory management and order fulfillment (`Inventory`, `User`, `Order` models)
- Admin dashboard (`apps/admin`), background worker (`apps/worker`), and 3D asset upload UI
- Signed S3/R2 upload credentials and live cloud object-storage provisioning (URL adapters are ready; live bucket credentials are deferred)
- Production USDZ binary exports (USDZ records are modeled with `status: 'processing'` until real USDZ exports are generated in Blender)
