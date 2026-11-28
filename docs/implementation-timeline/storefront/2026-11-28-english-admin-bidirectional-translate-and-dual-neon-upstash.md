# English Admin Panel, Bidirectional BM/EN Auto-Translation, and Combined Neon + Upstash Cloud Storage

> Date: 2026-11-28
> Domain: storefront
> Status: Verified (typecheck, webpack build, WCAG AA contrast audit, live Neon + Upstash dual-storage and bidirectional auto-translate E2E)

## Curated Intent

Switch the `/admin` workspace and admin API diagnostics to English while keeping single-field authoring that accepts either Bahasa Malaysia or English and automatically syncs both `en` and `ms` storefront versions on save. Activate Neon PostgreSQL and Upstash Redis together as a coordinated cloud storage pair with live health diagnostics and manual sync controls inside `/admin`.

## Outcome

1. **English Admin Panel & Admin APIs**
   - Converted all admin components (`src/components/admin/*`, `src/app/admin/page.tsx`), admin API route errors (`src/app/api/admin/*`, `src/lib/adminAuth.ts`), validation errors (`src/lib/cmsValidation.ts`), and storage error messages (`src/lib/neonDb.ts`, `src/lib/cmsStorage.ts`) to natural English.
   - Updated `src/context/LanguageContext.tsx` so `<html lang="en">` applies on `/admin` routes while public storefront routes continue using the visitor's selected locale (`ms` default or `en`).
   - Added a compact paired `BM:` preview line below `BilingualTextField` and `BilingualListField` inputs whenever stored Bahasa Malaysia text differs from English, so admins can verify synced bilingual pairs directly in the workspace.

2. **Bidirectional Auto-Detect & Auto-Translation (`src/lib/autoTranslate.ts`, `src/lib/cmsValidation.ts`)**
   - Upgraded `syncAndTranslateCmsBilingual` to detect whether an edited or newly added field was written in Bahasa Malaysia (`ms` / `id` detection) or English (`en`):
     - Bahasa Malaysia input preserves the exact Malay string in `ms` and translates into `en`.
     - English input preserves the exact English string in `en` and translates into `ms`.
     - Unchanged fields retain their curated `en` and `ms` copy; bilingual JSON backup imports with distinct `en` and `ms` entries preserve both sides.
   - Updated `readBilingual` and added `readBilingualStringArray` in `src/lib/cmsValidation.ts` so single-sided new items mirror their non-empty side instead of leaking seed defaults prior to translation.

3. **Combined Neon PostgreSQL + Upstash Redis Cloud Storage (`src/lib/cmsStorage.ts`, `src/lib/cmsTypes.ts`, `src/app/api/admin/storage/route.ts`)**
   - Added `backend: "neon+kv"` and per-provider health diagnostics (`neon` and `upstash` status, non-secret env source, hostname, measured latency, record timestamp, and `inSync` flag).
   - Storefront reads (`getCmsContent()`) check Upstash Redis first for low-latency REST hits and fall back to Neon PostgreSQL with cache backfill on miss. Admin reads (`getCmsContent({ preferPrimary: true })`) read authoritative Neon state first.
   - Saves (`saveCmsContent`), resets (`resetCmsContent`), and media uploads (`saveUploadedMedia`) persist durably to Neon PostgreSQL and mirror/sync to Upstash Redis (`bylianiesa:cms:content:v1` and `bylianiesa:cms:media:v1:*`), surfacing explicit `syncWarning` diagnostics if Upstash degrades while Neon succeeds.
   - Added protected `/api/admin/storage` (`GET` live dual health probe; `POST` actions `sync-neon-to-upstash`, `purge-upstash-cache`, `init-neon-schema`) wired to interactive controls in `AdminBackupSection.tsx` and summary visibility in `AdminOverviewSection.tsx`.

## Verification

- Static hygiene: `0` em dashes (`U+2014`) in `src/`; `0` stray Malay strings across `src/components/admin/`, `src/app/api/admin/`, `src/lib/neonDb.ts`, `src/lib/cmsStorage.ts`, `src/lib/cmsValidation.ts`, and `src/lib/adminAuth.ts`.
- WCAG AA contrast audit (`contrast-check.py`): 10/10 admin text/surface pairings passed both 4.5:1 (normal) and 3.0:1 (large).
- `npm run typecheck` (`tsc --noEmit`): passed (`0` errors).
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs node ./node_modules/next/dist/bin/next build --webpack`): passed (`10/10` routes including `/api/admin/storage`).
- Live E2E (`verify-admin-dual-and-translate.mjs`) against compiled `next start`, live Neon PostgreSQL (`29 ms`), and live Upstash Redis (`25 ms`):
  - Verified English login and authenticated `/admin` SSR HTML plus `GET /api/admin/storage` (`backend: "neon+kv"`, `inSync: true`, no secret/token leakage).
  - Verified bidirectional translation on save (`translatedCount: 3`, `toEnglishCount: 2`, `toMalayCount: 1`, `fallbackCount: 0`): Malay `"Pek Charm Akrilik Baharu"` -> `{ ms: "Pek Charm Akrilik Baharu", en: "New Acrylic Charm Pack" }`, Malay bullet `"Penghantaran pantas seluruh Malaysia"` -> `{ ms: "Penghantaran pantas seluruh Malaysia", en: "Fast delivery throughout Malaysia" }`, and English `"Pastel Bead Bracelet Kit"` -> `{ en: "Pastel Bead Bracelet Kit", ms: "Kit Gelang Manik Pastel" }`, with untouched items preserved.
  - Verified dual persistence across Neon `cms_documents` and Upstash `bylianiesa:cms:content:v1`, `purge-upstash-cache` -> storefront Neon fallback + Upstash backfill, `sync-neon-to-upstash`, `init-neon-schema`, dual PNG upload/serve (`cms_media` + Upstash mirror), and clean reset (`neon: { docs: 0, media: 0 }`, `upstashDbSize: 0`).
- Not verified locally: interactive browser click-through (no Chromium/Playwright binary in environment).

## Related Documentation

- [2026-11-28: Connect CMS and media storage to Neon PostgreSQL](2026-11-28-connect-cms-to-neon-postgresql.md)
- [2026-11-28: Connect Upstash Redis REST persistence and harden KV error handling](2026-11-28-connect-upstash-redis-and-harden-kv-storage.md)
- [2026-11-28: Audit storefront and admin, single-language BM admin UI, and auto-translation sync](2026-11-28-audit-fixes-and-single-language-admin-autotranslate.md)
