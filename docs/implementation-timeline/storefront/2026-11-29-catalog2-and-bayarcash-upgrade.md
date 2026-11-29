# Catalog 2.0 & Bayarcash API v3 Payment Upgrade

> Date: 2026-11-29
> Domain: `storefront`
> Scope: Customer-friendly Catalog 2.0 (`/products`), smart search/filter/sort/pagination with shareable URL query params and Upstash Redis caching, PDP gallery + DB-driven size/colour selectors + Buy Now + Wishlist + Recently Viewed, Bayarcash API v3 checkout/callbacks/verification (merchant-approved channels 1, 5, 6 only), Admin Categories/Subcategories/Orders/Safe Archiving, SEO/Sitemap upgrades, and additive Neon PostgreSQL migration `003`.
> Status: Verified locally (committed on local `main`, not pushed or deployed to Production).

## Outcome Summary

1. **Neon PostgreSQL Schema Upgrade (`003_catalog2_bayarcash_orders.sql`)**
   - Created pre-migration backup `db/backups/pre-003-catalog2-2026-11-29T10-04-30-259Z.json` (gitignored).
   - Applied additive migration `003` preserving all 6 existing product records and IDs, CMS documents, media, and shipping configuration.
   - Added 4 tables (`catalog_categories`, `orders`, `order_items`, `payment_transactions`), bringing total verified Neon tables to 11.
   - Extended `products` with `subcategory_id`, `new_arrival`, `best_seller`, `popularity_score`, `archived_at` and extended `product_variants` with `size_label`, `color_label`, `color_hex`.
   - Seeded the 4 existing top-level categories (`charms`, `keychain`, `diy-hardware`, `custom`).

2. **Catalog 2.0, Smart Search, Filter, Wishlist & Recently Viewed**
   - Added `src/lib/categoryEngine.ts`, `src/lib/categoryStorage.ts`, `src/lib/catalogQuery.ts`, and `src/lib/catalogCache.ts` (Upstash Redis query caching with automatic version invalidation on admin edits).
   - Upgraded `GET /api/products` and added `GET /api/categories`.
   - Upgraded `/products` (`src/app/products/page.tsx` + `src/components/ProductsClient.tsx`) with SSR initial categories, `CollectionPage` + `ItemList` JSON-LD, mobile-first flat product grid, discount percentage pills, New Arrival / Best Seller / Out of Stock indicators, instant search, category & subcategory pills, MYR min/max price filter, availability & badge filters, sorting (`featured`, `newest`, `price_asc`, `price_desc`, `popularity`), pagination, shareable URL query params, Quick View modal, Wishlist filter (`?saved=1`), and Recently Viewed strip.
   - Added `src/context/StorefrontPrefsContext.tsx` and upgraded `src/components/SiteHeader.tsx` with desktop/mobile search, wishlist indicator, quick category links, and shopping bag count.
   - Upgraded `/products/[slug]` (`src/app/products/[slug]/page.tsx` + `src/components/ProductDetailClient.tsx`) with multi-image gallery navigation, DB-driven Size and Colour selectors (displayed strictly when populated in DB), Buy Now -> `/checkout`, Wishlist toggle, Malaysian postage info, `BreadcrumbList` + `Product` JSON-LD, Related Products, and Recently Viewed products.

3. **Bayarcash API v3 Payment Integration**
   - Added `src/lib/bayarcashChannels.ts`, `src/lib/bayarcash.ts`, `src/lib/bayarcashChannelsServer.ts`, and `src/lib/orderStorage.ts`.
   - Strictly restricted payment channels to merchant-approved IDs: `1` (FPX Personal Banking), `5` (DuitNow Online Banking / Wallets), and `6` (DuitNow QR), filtered dynamically against enabled channels on the merchant Bayarcash portal.
   - Implemented HMAC-SHA256 payment-intent signing, signed webhook callback verification (`POST /api/payments/bayarcash/callback`), independent server-to-server transaction verification (`GET /v3/transactions/{id}`), and atomic order PAID transition + idempotent stock deduction strictly when Bayarcash status code === `3`.
   - Added `/checkout`, `/checkout/return`, `GET /api/payments/bayarcash/channels`, `POST /api/checkout/bayarcash`, `POST /api/payments/bayarcash/callback`, and `GET /api/orders/[orderNumber]/status`.
   - Replaced legacy `/payment` storefront page with Bayarcash online payment gateway overview and enabled channel display; enabled direct `/checkout` navigation from `CartDrawer`.

4. **Admin Catalog 2.0, Categories & Orders Management**
   - Added `GET`/`PUT /api/admin/categories` and `GET`/`PATCH /api/admin/orders` protected by `requireAdminApiAuth()` and `verifySameOrigin()`.
   - Added `src/components/admin/AdminCategoriesPanel.tsx` and `src/components/admin/AdminOrdersSection.tsx`.
   - Upgraded `AdminProductsSection.tsx` with Categories tab, subcategory selector, New Arrival / Best Seller toggles, Safe Archive / Restore, and variant Size / Colour / Hex fields.
   - Upgraded `AdminPaymentSection.tsx` with server-side Bayarcash configuration & channel status summary (zero secrets exposed).

## Verification Evidence

- **Database migration**: `npm run db:migrate:catalog2` + `npm run db:init` verified all 11 Neon tables and preserved all 6 existing products.
- **TypeScript**: `npm run typecheck` passed (0 errors).
- **Static lint**: `npm run lint` passed across 97 source files (0 em dashes, 0 outline removals, 0 buzzwords, 0 credential leaks, 100% sized `<img>` tags).
- **Automated tests**: `npm run test` passed 38/38 tests across 13 suites (`bayarcash-checkout.test.ts`, `catalog-search.test.ts`, `cart-shipping.test.ts`, `product-engine.test.ts`).
- **Production build**: `next build --webpack` exited 0 with all 15 static pages and all new dynamic pages/API routes compiled cleanly.
- **Live HTTP/API checks**: 34/34 checks passed against local `next start` covering all pages, JSON-LD structured data, search/category APIs, Bayarcash unconfigured/unapproved channel guards, callback security, order status token protection, and admin auth/CSRF checks.
- **Protected design files**: `DESIGN.md` and `src/app/globals.css` remained unmodified.

## Known Operational Prerequisites Before Live Payments

- Set server-side Bayarcash credentials in Vercel Production Environment Variables (`BAYARCASH_API_TOKEN`, `BAYARCASH_API_SECRET_KEY`, `BAYARCASH_PORTAL_KEY`, plus optional `BAYARCASH_SANDBOX=false` and `BAYARCASH_ENABLED_CHANNELS=1,5,6`) and register `https://bylianiesa.vercel.app/api/payments/bayarcash/callback` in the Bayarcash Merchant Console.
- Configure real Semenanjung Malaysia and Sabah/Sarawak shipping rates in `/admin` -> Shipping Rates, and set real MYR prices/stock and `direct_buy`/`both` mode for products intended for website checkout.
