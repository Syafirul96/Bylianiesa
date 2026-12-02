# EasyParcel Malaysia Individual API v1.4.0.0 Integration

> Date: 2026-12-01
> Domain: `storefront`
> Scope: Full-stack EasyParcel Malaysia Individual API v1.4.0.0 live shipping integration across checkout quoting (Drop-off and Pickup fulfilment modes, origin `40200` Shah Alam, volumetric weight, Upstash Redis caching, 15-minute quotation expiry), server-side rate re-validation, post-Bayarcash shipment booking and recovery, Admin EasyParcel & Product parcel workspace, customer tracking, Neon PostgreSQL migrations 007 and 008, and mocked automated tests.
> Status: Verified locally (unpushed, awaiting owner approval and EasyParcel/Bayarcash credentials).

## Outcome Summary

1. **EasyParcel Malaysia Individual API v1.4.0.0 Client (`src/lib/easyparcel.ts`)**
   - Implemented all seven Individual API endpoints over `POST application/x-www-form-urlencoded` with PHP-compatible `bulk[i][field]` serialization targeting `http://demo.connect.easyparcel.my/` (`EASYPARCEL_ENV=demo`) and `https://connect.easyparcel.my/` (`EASYPARCEL_ENV=live`):
     - `EPRateCheckingBulk`, `EPSubmitOrderBulk`, `EPPayOrderBulk`, `EPOrderStatusBulk`, `EPParcelStatusBulk`, `EPTrackingBulk`, `EPCheckCreditBalance`.
   - Reused existing Malaysian postcode/state helpers from `src/lib/shippingEngine.ts` with exact Appendix III state mapping (including Sarawak `SWK -> srw`), credential scrubbing on errors, strict URL validation, and configurable fetch timeouts.

2. **Neon PostgreSQL Additive Migration (`db/migrations/007_easyparcel_shipping.sql`)**
   - Created `easyparcel_settings` (non-secret sender pickup address and default parcel dimensions/weight; never stores `EASYPARCEL_API_KEY`) and `easyparcel_shipments` (DB-level `UNIQUE` on `order_number` and `idempotency_key`, AWB, label PDF URL, tracking URL, courier/service IDs, integer sen price, normalized status, tracking events, booking/sync timestamps, error/retry metadata, and audit history).
   - Added 5 nullable/defaulted columns on `orders` (`shipping_provider`, `easyparcel_service_id`, `easyparcel_courier_id`, `parcel_weight_kg`, `parcel_dimensions_cm`).
   - Applied migration 007 safely against Neon with pre-migration backup snapshot (`db/backups/pre-007-easyparcel-shipping-2026-12-01T21-58-40-916Z.json`) and synchronized `db/schema.sql` and `src/lib/neonDb.ts`.

3. **Checkout Quoting & Anti-Tampering Server Validation**
   - Extended `POST /api/shipping/quote` to query `EPRateCheckingBulk` when `EASYPARCEL_API_KEY` and sender pickup postcode are configured, returning sorted courier options with exact MYR integer sen prices and estimated delivery timeframes while preserving existing Neon shipping zones as fallback.
   - Extended `POST /api/checkout/bayarcash` to re-query live `EPRateCheckingBulk` rates server-side, reject unavailable couriers (`422 COURIER_UNAVAILABLE`) or price drift (`409 SHIPPING_PRICE_CHANGED`), ignore any client-supplied shipping fee, and persist the verified courier selection on the pending order without pre-booking.
   - Updated `CheckoutClient.tsx` with accessible courier selection (`role="radiogroup"`, 44px+ tap targets, explicit logo dimensions, `DESIGN.md` tokens).

4. **Post-Bayarcash Server-Verified Booking & Idempotent Recovery**
   - Wired `maybeAutoBookEasyParcelForPaidOrder` strictly after server-side Bayarcash `PAID` transitions across `/api/payments/bayarcash/callback`, `/api/orders/[orderNumber]/status`, and `/api/admin/transactions/reconcile`.
   - Enforced `order.paymentStatus === "paid"`, Upstash + PostgreSQL advisory lock (`72819409`), and deterministic `ep_ship_<orderNumber>` idempotency in `src/lib/easyparcelBookingCore.ts` and `src/lib/easyparcelStorage.ts`.
   - Persisted `easyparcel_order_no` immediately after `EPSubmitOrderBulk` (Step A) so retrying after a failed `EPPayOrderBulk` (Step B) skips re-submission and pays the existing EasyParcel order directly without duplicate booking or duplicate stock deduction.

5. **Admin EasyParcel Shipping Workspace & Customer Tracking**
   - Added 7 RBAC-protected (`shipping:write`), rate-limited, same-origin-verified endpoints under `/api/admin/easyparcel/{status,settings,shipments,rates,book,sync,cancel}` and surfaced EasyParcel diagnostics in `/api/admin/health`.
   - Built `AdminEasyParcelSection.tsx` with 4-state API credentials status (`Connected`, `Not configured`, `Authentication failed`, `API unavailable` without exposing tokens), `EPCheckCreditBalance` MYR balance, Admin-only Drop-off vs Pickup fulfilment mode toggle, Bylianiesa operational origin (`40200` Shah Alam, Selangor), editable Pickup address independent of `40200`, official EasyParcel Drop-off service & `dropoff_point[]` discovery probe (never fabricating drop-off locations), missing product parcel spec warnings, pending/failed/booked/in-transit/delivered queue, courier rate selector, booking confirmation, AWB & PDF label printing, status/tracking sync, honest cancellation handling, manual retry, and shipment history.
   - Added optional per-product Weight (kg) and Dimensions (L/W/H cm) inputs in `AdminProductsSection.tsx` without mutating existing product data.
   - Updated `/api/orders/track`, `/api/orders/[orderNumber]/status`, `TrackOrderClient.tsx`, and `CheckoutReturnClient.tsx` to display customer-safe courier, AWB/EasyTrack link, shipment status, and chronological tracking history while stripping all admin/internal fields (including fulfilment mode, drop-off point ID, quotation ref, and label URLs).

6. **Phase 8 Live Shipping Refinement & Migration 008 (`db/migrations/008_easyparcel_live_fulfilment.sql`)**
   - Applied additive migration `008` safely against Neon with pre-migration backup (`db/backups/pre-008-easyparcel-fulfilment-2026-12-01T22-40-51-971Z.json`) adding nullable product weight/dimension columns, fulfilment mode / operational origin `40200` / volumetric divisor / preferred drop-off points on `easyparcel_settings`, quotation snapshot & expiry columns on `orders`, and fulfilment/dropoff/volumetric columns on `easyparcel_shipments`.
   - Implemented actual vs volumetric (`L x W x H / 5000`) chargeable weight calculation, Upstash Redis 180-second caching for valid rate responses only (never caching API errors), 15-minute quotation expiry enforcement (`409 QUOTATION_EXPIRED`), and strict prohibition of silent fallback to unverified/fixed zone rates when EasyParcel is enabled and fails.

## Verification Evidence

- **TypeScript (`npm run typecheck`)**: Passed (0 errors).
- **Static lint (`npm run lint`)**: Passed across 175 source files (0 em dashes, 0 outline removals, 0 buzzwords, 0 credential leaks, 100% sized `<img>` tags).
- **Automated tests (`npm test`)**: Passed **89/89 tests** across 27 suites (including 17 EasyParcel unit/workflow tests covering `40200` Shah Alam to KL/Selangor/Johor/Sabah/Sarawak `srw`, Drop-off vs Pickup filtering, official `dropoff_point[]` and `pick_point`, changed pickup postcode `47500`, product weight/quantity & volumetric weight exceeding actual weight, missing spec fallback flagging, 15-minute quotation expiry, browser price tampering, no-courier routes, 4-state API classification, deterministic Redis cache keys, Bayarcash unpaid guard, credit payment failure, duplicate booking prevention, timeout, retry recovery, customer tracking redaction, and RBAC).
- **Database migrations (`npm run db:migrate:easyparcel` & `npm run db:migrate:easyparcel-fulfilment`)**: Applied Migration 007 (6 statements) and Migration 008 (4 statements) cleanly to Neon PostgreSQL with automated JSON backups and zero data loss.
- **Production build (`next build --webpack`)**: Passed with 0 errors across all 73 routes + `Proxy (Middleware)`.
- **Local runtime smoke test (`next start`)**: `/checkout`, `/track-order`, `/admin` returned HTTP `200`; unauthenticated `/api/admin/easyparcel/{status,shipments,settings,book}` returned HTTP `401`.
- **Protected file check**: `DESIGN.md` untouched (0 edits).
- **Not verified in this environment**: Live HTTP calls to `demo.connect.easyparcel.my` or `connect.easyparcel.my` (owner `EASYPARCEL_API_KEY` not yet provisioned in `.env.local`).
