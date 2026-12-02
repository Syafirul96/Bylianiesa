# EasyParcel Open API 2026-09 OAuth 2.0 Integration

> Date: 2026-12-02
> Domain: `storefront`
> Scope: Full OAuth 2.0 Authorization Code flow and EasyParcel Open API (`2026-09`) integration with AES-256-GCM encrypted token storage, automatic token refresh, Sandbox & Live account support, live checkout quoting, Bayarcash pre-payment verification, idempotent booking (`Idempotency-Key` + DB uniqueness), programmatic cancellation with instant wallet refund, tracking sync, and Admin Connect/Disconnect controls.
> Status: Verified locally (migration 009 applied; awaiting Admin click on Connect EasyParcel after registering the Redirect URI in EasyParcel Developer Hub).

## Verified Official EasyParcel Open API Specification (`https://easyparcel.github.io/OpenAPI/`)

- **Authorization Endpoint:** `GET https://api.easyparcel.com/oauth/login` (`client_id`, `redirect_uri`, `state`; no `scope` parameter required).
- **Token & Refresh Endpoint:** `POST https://api.easyparcel.com/oauth/token` with `Authorization: Basic base64(client_id:client_secret)` and `application/x-www-form-urlencoded` (`grant_type=authorization_code` or `grant_type=refresh_token`). Access tokens expire in `36000s` (10 hours); refresh tokens expire in `31557600s` (1 year).
- **Sandbox vs Live Environment:** Single OAuth application (`EASYPARCEL_CLIENT_ID` / `EASYPARCEL_CLIENT_SECRET`) and single base URL `https://api.easyparcel.com/open_api/2026-09/`. Environment is determined by whether the Admin authorizes a Sandbox or Live EasyParcel account during OAuth login.
- **Core Resource Paths:**
  - `GET /wallet` (credit wallet + free credit balance)
  - `GET /account/get_account_information` (account name, type, default addresses)
  - `POST /shipment/quotations` (ISO 3166-2 `MY-01`..`MY-16`, `is_dropoff`/`is_pickup` booleans)
  - `POST /courier/get_courier_dropoff_points` (official courier drop-off locations)
  - `POST /shipment/submit_orders` (single-step submit + wallet credit payment, `Idempotency-Key` header, `sender.point_code` for drop-off)
  - `POST /shipment/details` (async AWB resolution & status)
  - `POST /shipment/tracking_status` (numeric status codes `0,2,3,4,5,6,7,8,11` + `status_log`)
  - `POST /shipment/cancel` (programmatic cancellation with immediate credit wallet refund)

## Implementation Summary

- **Database Migration 009 (`db/migrations/009_easyparcel_oauth.sql`):** Created `easyparcel_oauth_tokens` storing only AES-256-GCM encrypted `access_token_encrypted` and `refresh_token_encrypted` plus non-secret connection metadata. Applied to Neon PostgreSQL with automated backup.
- **Core OAuth & Open API Client (`src/lib/easyparcelOpenApi.ts` & `src/lib/easyparcelOAuthStorage.ts`):** Implemented AES-256-GCM encryption (HKDF-SHA256 key derivation, random 96-bit IV; strictly requires dedicated `EASYPARCEL_TOKEN_ENCRYPTION_KEY` >= 32 chars in `NODE_ENV === "production"` with zero secret fallback while preserving development/test fallback), HMAC-SHA256 signed OAuth CSRF state (10-minute TTL), Redis-locked automatic token refresh (environment-scoped lock with peer-wait polling to prevent concurrent refresh-token races, 5-minute buffer + one retry on 401), strict Sandbox/Live environment isolation across rate cache keys, sync, cancel, and tracking, official nested `2026-09` quotation parsing (`raw.courier` + `raw.pricing` + JSON `delivery_duration` formatting), distinct API error classification (`EASYPARCEL_UNPARSABLE_RATES`, `NO_COURIER_FOR_FULFILMENT_MODE`, timeout/network/auth/rate-limit codes), and all 8 official `2026-09` endpoints.
- **Admin OAuth Endpoints & UI:** Added `/api/admin/easyparcel/oauth/{start,callback,disconnect}` (RBAC `shipping:write`, HttpOnly `SameSite=Lax` state cookie, constant-time CSRF state & actor comparison via `timingSafeStringEqual`, same-origin CSRF, rate limiting), updated `/api/admin/easyparcel/{status,rates,cancel}` and `/api/admin/health`, added explicit edge `noStoreHeaders` for `/api/admin/easyparcel/:path*` in `next.config.mjs`, added trusted canonical origin resolution (`resolveEasyParcelAppOrigin` never falling back to `localhost` or forged `x-forwarded-host` in production), updated `AdminSystemHealthSection.tsx` to report OAuth 2.0 connection states accurately, added safe non-secret Live Quotation Diagnostics (environment, connection status, last successful quote, last API error, route & courier count, last response timestamp) in `easyparcelStorage.ts`, `/api/admin/easyparcel/status`, and `AdminEasyParcelSection.tsx`, and added the Connect EasyParcel / Disconnect / Redirect URI copy / Official Drop-off Points loader controls in `AdminEasyParcelSection.tsx` and `?tab=easyparcel` deep-link handling in `AdminDashboardClient.tsx`.
- **Checkout & Fulfillment Continuity:** Wired OAuth 2.0 Open API cleanly as primary provider inside `easyparcelStorage.ts`, `/api/shipping/quote`, and `/api/checkout/bayarcash` while preserving all existing cart, Bayarcash, shipping zone, and legacy Individual API fallback behavior.

## Verification Evidence

- **Migration 009 (`npm run db:migrate:easyparcel-oauth`):** Applied cleanly (`1 statement`, backup saved).
- **TypeScript (`npm run typecheck`):** Passed (0 errors).
- **Static Lint (`npm run lint`):** Passed across 180 source files (0 em dashes, 0 `outline-none`, 0 buzzwords, 0 credential leaks, 100% sized `<img>`).
- **Automated Tests (`npm test`):** Passed **98/98 tests** across 29 suites (including 9 OAuth 2.0 + Open API `2026-09` + nested quotation schema + production origin/timing-safe + strict production encryption key tests in `tests/easyparcel-oauth.test.ts`).
- **Production Build (`next build --webpack`):** Passed with 0 errors across all 76 routes + `Proxy (Middleware)`.
- **Local Smoke Test (`next start`):** Verified storefront/admin pages (`200`) and unauthenticated OAuth/Admin endpoint blocks (`401` / safe error redirect).
