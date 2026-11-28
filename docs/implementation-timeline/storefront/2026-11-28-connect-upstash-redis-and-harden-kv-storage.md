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
