# Phase 1: Structured Product Engine, Neon Relational Catalog, Admin Upgrades, and /products/[slug]

> Date: 2026-11-29
> Status: verified
> Change type: feature
> Scope: Structured product engine (`src/lib/productEngine.ts`), Neon PostgreSQL schema and repeatable migration (`db/schema.sql`, `db/migrations/001_structured_products.sql`, `db/migrations/001_structured_products_rollback.sql`, `src/lib/neonDb.ts`, `src/lib/productStorage.ts`, `scripts/migrate-products.mjs`, `scripts/init-neon.mjs`), CMS and product APIs (`src/lib/cmsStorage.ts`, `src/lib/cmsValidation.ts`, `src/lib/autoTranslate.ts`, `src/lib/adminAuthCore.ts`, `src/lib/adminAuth.ts`, `src/app/api/products/route.ts`, `src/app/api/products/[slug]/route.ts`, `src/app/api/admin/products/route.ts`, `src/app/api/admin/content/route.ts`), Admin CMS upgrade (`src/components/admin/AdminProductsSection.tsx`, `src/components/admin/AdminOverviewSection.tsx`), Product Detail Pages and catalog integration (`src/app/products/[slug]/page.tsx`, `src/components/ProductDetailClient.tsx`, `src/components/ProductsClient.tsx`, `src/app/sitemap.ts`), and automated tests/lint (`tests/product-engine.test.ts`, `scripts/lint.mjs`, `package.json`)

## Curated intent

Upgrade Bylianiesa from a TikTok Live showcase list into a structured, hybrid ecommerce product engine backed by relational Neon PostgreSQL tables while strictly preserving `DESIGN.md`, the installed Anti-Slop rules, bilingual BM/EN copy, and all working landing, payment, contact, admin, and TikTok Live functionality. Phase 1 intentionally stops before cart persistence, checkout, payment execution, and shipping calculation.

## Outcome

- **Structured product model and integer MYR pricing (`src/lib/productEngine.ts`, `src/data/products.ts`)**:
  - Added full structured product fields (`id`, `slug`, `sku`, `nameMs`, `nameEn`, `descriptionMs`, `descriptionEn`, `priceSen`, `compareAtPriceSen`, `stockQuantity`, `lowStockThreshold`, `purchaseMode`, `status`, `categoryId`, `images`, `variants`, `customOptions`, `featured`, `createdAt`, `updatedAt`) while preserving backward-compatible storefront aliases (`name`, `summary`, `category`, `image`, `imageAlt`, `details`, `specs`).
  - Implemented pure integer sen parsing, formatting, and variant price adjustment math (`RM 10.90 = 1090 sen`, zero floating-point money operations).
  - Migrated all 6 existing products with explicit safe mapping (`purchaseMode: "live_only"`, `priceSen: null`, `stockQuantity: 0`, `status: "active"`), inventing zero prices or inventory counts. Products without a valid MYR price remain non-purchasable on the website.
- **Neon PostgreSQL relational tables and safe migration (`db/schema.sql`, `db/migrations/001_structured_products.sql`, `src/lib/productStorage.ts`, `scripts/migrate-products.mjs`)**:
  - Added `products`, `product_variants`, and `product_custom_options` with primary keys, cascading foreign keys, case-insensitive unique slug/SKU indexes, non-negative stock checks, and integer price constraints while preserving `cms_documents` and `cms_media`.
  - Created a pre-migration JSON backup to `db/backups/` (gitignored), applied `001_structured_products.sql`, and migrated all 6 existing products into Neon PostgreSQL.
  - Made Neon relational tables authoritative for products with transactional writes and synchronized Upstash Redis read-through caching.
- **Product APIs and Admin CMS upgrade (`src/app/api/products/*`, `src/app/api/admin/products/route.ts`, `src/components/admin/AdminProductsSection.tsx`)**:
  - Added public `GET /api/products` and `GET /api/products/[slug]` (strictly filtering to `status = 'active'`) and admin-protected `GET` / `PUT /api/admin/products` with server-side auth and same-origin CSRF enforcement.
  - Extended `AdminProductsSection.tsx` with status filters (`active`/`draft`/`inactive`), purchase mode (`live_only`/`direct_buy`/`both`), unique slug/SKU inputs, integer MYR price and compare-at price inputs, base stock and low-stock threshold controls, optional multi-image gallery, optional variants manager, and optional custom options manager.
- **Product Detail Pages (`/products/[slug]`) and catalog updates (`src/app/products/[slug]/page.tsx`, `src/components/ProductDetailClient.tsx`, `src/components/ProductsClient.tsx`, `src/app/sitemap.ts`)**:
  - Implemented server-rendered `/products/[slug]` pages with canonical URLs, OpenGraph/Twitter metadata, truthful Schema.org `Product` JSON-LD (omitting `offers` price until a real MYR price is configured), variant switching, custom option validation with character counters, and hybrid purchase controls (upcoming Phase 2 disabled website action for `direct_buy`/`both`, live TikTok Live route for `live_only`/`both`, zero fake cart behavior).
  - Updated `/products` to hide `draft`/`inactive` products, display MYR prices when configured, link cards and modals to `/products/[slug]`, and preserve quick-view modal and filters. Updated `/sitemap.xml` to include active product routes dynamically.

## Verification

- `npm run db:migrate:products`: backed up live Neon CMS data to `db/backups/pre-001-products-2026-11-29T06-06-29-845Z.json`, applied `001_structured_products.sql`, verified 6 migrated structured products.
- `npm run db:init`: verified all 5 Neon PostgreSQL tables (`cms_documents`, `cms_media`, `products`, `product_variants`, `product_custom_options`).
- `npm run typecheck`: passed with 0 errors.
- `npm run lint`: passed across 65 source files (0 em dashes, 0 outline removals, 0 buzzwords, 0 credential leaks, 100% sized `<img>` tags).
- `npm run test`: 18/18 tests passed across 7 suites (`tests/product-engine.test.ts`).
- `antislop-human/contrast-check.py`: all 8 core UI foreground/background pairings passed WCAG AA (`4.55:1` to `16.83:1`).
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack`): compiled in `28.4s`, TypeScript passed in `23.9s`, generated `10/10` static pages, exited `0`.
- Live `next start` smoke & regression verification (`http://127.0.0.1:3499`): verified HTTP `200` on `/`, `/products`, `/products/custom-acrylic-keychain`, `/products/borong-charms-bundle`, `/payment`, `/contact`, `/admin`, `/robots.txt`, `/sitemap.xml`, `/api/products`, `/api/products/custom-acrylic-keychain`; HTTP `404` on unknown product slugs; HTTP `401` on unauthenticated `GET`/`PUT /api/admin/products`; HTTP `403` on cross-origin `PUT /api/admin/products`; `0` server stderr errors.

## Limitations

- No headless browser runtime is installed in this Android terminal environment; interactive client controls (variant switching, custom option typing, quick-view modal focus traps, and mobile viewport reflow) were verified through SSR HTML assertions, WCAG contrast computation, unit tests, static hygiene checks, and code inspection rather than automated browser click tests.

## Related documentation

- [DESIGN.md](../../../DESIGN.md)
- [db/migrations/001_structured_products.sql](../../../db/migrations/001_structured_products.sql)
- [db/migrations/001_structured_products_rollback.sql](../../../db/migrations/001_structured_products_rollback.sql)
