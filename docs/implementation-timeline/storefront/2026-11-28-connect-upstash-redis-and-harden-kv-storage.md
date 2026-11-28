# Connect Upstash Redis REST Persistence & Harden KV Error Handling

> Date: 2026-11-28
> Domain: storefront
> Status: Verified (live Upstash Redis PING, CMS read/write/reset, media upload/serve, and SSR checks)

## Summary

Connected live Upstash Redis REST credentials in gitignored local environment config (`.env.local`) as the active cloud backend when `DATABASE_URL` is unset, and hardened the KV/Upstash storage adapter in `src/lib/cmsStorage.ts` plus error status reporting in `src/components/admin/AdminBackupSection.tsx`.

## Key Changes

1. **KV / Upstash Configuration Validation & Timeout (`src/lib/cmsStorage.ts`)**
   - Replaced `getKvConfig` with `resolveKvConfig` to validate partial credentials (URL without token or vice versa) and enforce HTTPS (allowing HTTP only on `localhost` / `127.0.0.1`).
   - Added a `5000ms` timeout (`AbortSignal.timeout(5000)`) to `kvCommand` so stalled Upstash REST requests fail fast instead of blocking SSR responses.
   - Added `formatSafeKvError` to strip raw URLs and map auth/network/timeout errors into clear Bahasa Malaysia diagnostics.
   - Updated `getStorageStatus`, `getCmsContent`, `saveCmsContent`, `resetCmsContent`, `saveUploadedMedia`, and `readUploadedMedia` so KV/Upstash failures set `writable: false` with `connectionError` instead of silently reporting `writable: true`.

2. **Admin Storage Diagnostics (`src/components/admin/AdminBackupSection.tsx`)**
   - Displayed `"Ralat Sambungan"` for failed `kv` connections alongside `neon`.
   - Branched connection error guidance so `kv` errors reference `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` / `KV_REST_API_*` rather than Neon `DATABASE_URL`.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed (`0` errors).
- `NEXT_TEST_WASM_DIR=... node ./node_modules/next/dist/bin/next build --webpack`: passed.
- Live E2E (`verify-upstash.mjs` + `verify-all.mjs`) against Upstash Redis REST API:
  - Verified `storage.backend === "kv"`, `writable: true`, and `KV / Upstash Redis (Awan)` in `/admin`.
  - Verified `POST /api/admin/upload` stored image payload under `bylianiesa:cms:media:v1:*` in Upstash Redis and `GET /api/media/[filename]` served exact PNG bytes.
  - Verified `PUT /api/admin/content` persisted CMS payload directly to `bylianiesa:cms:content:v1` with `ms -> en` auto-translation (`translatedCount: 1` and `11` across runs) without writing `data/cms-content.json`, and `/products` SSR reflected the Upstash data.
  - Verified `POST /api/admin/content/reset` deleted `bylianiesa:cms:content:v1`, returning Upstash Redis cleanly to `DBSIZE: 0`.

## Follow-Up Repair (Vercel 401/403 Copy-Paste & Pair-Isolation Hardening)

- Observed `401/403` on production `/admin` despite the live Upstash token passing `PING` (`200 PONG`).
- Hardened `src/lib/cmsStorage.ts` (`cleanEnvValue`, `cleanKvUrl`, `cleanKvToken`, `validateKvPair`, `resolveKvConfig`, `kvCommand`) to:
  - Strip wrapping quotes (`"..."` / `'...'`), accidental `KEY=` prefixes, accidental `Bearer ` prefixes, and stray whitespace/newlines when copied from `.env` snippets into Vercel Project Settings.
  - Keep `UPSTASH_REDIS_REST_*` and `KV_REST_API_*` strictly paired (never mixing URL from one with token from the other), prioritize `UPSTASH_REDIS_REST_*`, and automatically fall back to `KV_REST_API_*` if both distinct pairs exist and the primary fails.
  - Distinguish read-only tokens (`NOPERM`) from invalid tokens (`WRONGPASS`) and include the non-secret env source tag (`[UPSTASH_REDIS_REST_*]` or `[KV_REST_API_*]`) in `connectionError`.
- Verified with `verify-kv-sanitization.mjs` (`quoted_url_and_token`, `key_prefix_bearer_and_stale_kv_shadow`, `fallback_from_bad_upstash_to_valid_kv`, `bad_token_reports_exact_source`) plus `verify-upstash.mjs`, `tsc --noEmit`, and `next build --webpack`.
- Added `BYLIANIESA_KV_REST_API_URL` + `BYLIANIESA_KV_REST_API_TOKEN` (created by Vercel Storage integration for `Preview` and `Production`) as a supported fallback pair in `src/lib/cmsStorage.ts` and kept `.vercel` in `.gitignore`; verified via `bylianiesa_prefixed_kv_fallback`, `tsc --noEmit`, and `next build --webpack`.
