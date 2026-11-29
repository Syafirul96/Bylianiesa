# Phase 2: Persistent Shopping Cart, Server Cart Validation, Shipping Engine & Admin Shipping CMS

> Date: 2026-11-29
> Domain: `storefront`
> Scope: Persistent client cart (`CartContext`, `CartDrawer`, header bag trigger, PDP add-to-bag), authoritative server validation (`POST /api/cart/validate`), Malaysian shipping zone/rate engine (`shipping_zones`, `shipping_rates`, `POST /api/shipping/quote`), Admin Shipping CMS (`GET`/`PUT /api/admin/shipping`), and distributed Upstash Redis rate limiting / login lockout.
> Status: Verified locally (not yet pushed or deployed to Production).

## Outcome Summary

Implemented Phase 2 of the Bylianiesa ecommerce architecture while preserving Phase 1, `DESIGN.md`, `src/app/globals.css`, existing bilingual BM/EN copy, and all TikTok Live storefront flows:

1. **Persistent Shopping Cart (Phase 2A)**
   - Added `src/lib/cartEngine.ts` and `src/context/CartContext.tsx` storing only `productId`, `variantId`, `customOptions`, and `quantity` in `localStorage` (`bylianiesa_cart_v1`) with cross-tab `storage` sync. Client-tampered prices, totals, or stock fields are stripped on parse and ignored by the server.
   - Added flat `DESIGN.md` shopping bag trigger with live item count to `src/components/SiteHeader.tsx` (desktop and mobile, `min-h-[44px] min-w-[44px]`).
   - Built `src/components/CartDrawer.tsx` (flat slide-over drawer with `border-l border-hairline-silver`, zero drop shadows, Escape/Tab focus trap, `data-lenis-prevent`, empty/loading/error states, stock-bounded quantity steppers, one-click adjust/remove recovery for unavailable or stock-reduced items, built-in Malaysian destination shipping estimator, and an honest disabled Phase 3 checkout button).
   - Wired `src/components/ProductDetailClient.tsx` to add `direct_buy` and `both` products (when priced and in stock) to the bag with quantity selection, variant selection, and custom option validation, while keeping `live_only` items TikTok-only and unpriced/OOS items disabled.

2. **Server-Side Cart Validation (Phase 2B)**
   - Added `POST /api/cart/validate` (`src/app/api/cart/validate/route.ts`) loading authoritative catalog rows from Neon PostgreSQL (`preferPrimary: true`), enforcing active status, rejecting `live_only` and unpriced (`priceSen = null`) items, validating variants/custom options, enforcing stock limits (including cumulative SKU stock across distinct custom-option lines), computing exact integer MYR sen totals, and applying Upstash Redis rate limiting (60 req/60s per client key) with safe non-leaking errors.

3. **Malaysian Shipping Engine & Neon Migration (Phase 2C)**
   - Added `db/migrations/002_shipping_engine.sql`, `db/migrations/002_shipping_engine_rollback.sql`, and `scripts/migrate-shipping.mjs` (`npm run db:migrate:shipping`).
   - Updated `db/schema.sql`, `src/lib/neonDb.ts`, `scripts/init-neon.mjs`, and `src/lib/cmsStorage.ts` to cover all 7 Neon tables (`cms_documents`, `cms_media`, `products`, `product_variants`, `product_custom_options`, `shipping_zones`, `shipping_rates`).
   - Ran pre-migration backup (`db/backups/pre-002-shipping-2026-11-29T06-43-51-153Z.json`, gitignored) and applied migration `002` to Neon PostgreSQL. Seeded 2 inactive zones (`semenanjung`, `sabah-sarawak`) with 0 invented courier prices (`configured: false` until an admin enters real rates).
   - Added `src/lib/shippingEngine.ts` (16 Malaysian states, 5-digit Malaysian postcode-to-state resolver, conflict/overlap validation, integer sen shipping quotes, free-shipping threshold math) and `src/lib/shippingStorage.ts` (transactional Neon PostgreSQL reads/writes + Upstash cache + local fallback).
   - Added `POST /api/shipping/quote` (`src/app/api/shipping/quote/route.ts`) which always revalidates cart items against Neon before resolving destination zone/rate and applying configured free-shipping thresholds.

4. **Admin Shipping Management & Distributed Upstash Rate Limiting (Phase 2D)**
   - Added `GET`/`PUT /api/admin/shipping` (`src/app/api/admin/shipping/route.ts`) protected by `requireAdminApiAuth()` and `verifySameOrigin()`.
   - Added `src/components/admin/AdminShippingSection.tsx` and wired the `Shipping Rates` section into `src/app/admin/page.tsx`, `src/components/admin/AdminDashboardClient.tsx`, and `src/components/admin/adminLabels.ts`.
   - Added `src/lib/rateLimit.ts` using Upstash Redis REST pipeline for distributed API rate limiting and distributed admin login lockout (with automatic in-memory fallback), and wired `src/app/api/admin/auth/login/route.ts` without breaking existing admin sessions or cookies.

## Verification Evidence

- **Database migration**: `npm run db:migrate:shipping` created backup `db/backups/pre-002-shipping-2026-11-29T06-43-51-153Z.json` and applied `002_shipping_engine.sql`; `npm run db:init` verified all 7 Neon tables.
- **TypeScript**: `npm run typecheck` (`tsc --noEmit`) passed with 0 errors.
- **Static lint**: `npm run lint` passed across 75 source files (0 em dashes, 0 outline removals, 0 AI buzzwords, 0 credential leaks, 100% sized `<img>` tags).
- **Automated tests**: `npm run test` passed 27/27 tests across 11 suites (`tests/cart-shipping.test.ts` and `tests/product-engine.test.ts`).
- **Production build**: `next build --webpack` (with local WASM SWC bindings) exited 0 with `/api/cart/validate`, `/api/shipping/quote`, and `/api/admin/shipping` compiled.
- **Live HTTP/API checks**: 30/30 assertions passed against local `next start` (all pages 200 with header bag button and 0 em dashes, cart validation empty/live_only/tampered/unknown/malformed, shipping quote empty/invalid cart, admin shipping 401/403 auth and CSRF checks, login CSRF check, clean server runtime).
- **Contrast checks**: All 9 foreground/background color pairs used in Phase 2 UI verified via `contrast-check.py` at `4.66:1` to `16.83:1` (WCAG AA PASS).

## Known Limitations & Boundaries

- Checkout, order creation, manual DuitNow QR order submission, and automated payment gateway execution are deferred to Phase 3.
- Real courier rates are intentionally unconfigured (`0` active rates) until an administrator configures actual Semenanjung Malaysia and Sabah/Sarawak rates in `/admin` -> Shipping Rates.
- No headless Chromium/Playwright runtime is installed in this Android ARM Linux shell; visual layout and interactive drawer/focus behavior were verified via static JSX/token inspection, `contrast-check.py`, SSR HTML assertions, and unit tests, and should be spot-checked in a desktop and mobile browser after deployment.
