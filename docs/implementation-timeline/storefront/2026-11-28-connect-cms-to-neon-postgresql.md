# Connect CMS and media storage to Neon PostgreSQL

> Date: 2026-11-28
> Status: verified (with local mock Neon HTTP endpoint; remote Neon DB pending `DATABASE_URL`)
> Change type: feature
> Scope: `db/schema.sql`, `scripts/init-neon.mjs`, `src/lib/neonDb.ts`, `src/lib/cmsStorage.ts`, `src/lib/cmsTypes.ts`, `/admin` storage status UI, `.env.example`, `package.json`

## Curated intent

Add durable Neon PostgreSQL persistence for Bylianiesa CMS content and uploaded admin media assets so the storefront and `/admin` dashboard can store updates and QR/product images in a managed serverless PostgreSQL database via `DATABASE_URL`, with schema definitions ready before credentials are supplied.

## Outcome

- Added `@neondatabase/serverless` (`^1.2.2`) as the serverless PostgreSQL driver using HTTP `fetch` with `cache: "no-store"` so Next.js App Router dynamic renders never serve stale cached query responses.
- Created two PostgreSQL tables (`cms_documents` for atomic `JSONB` CMS state and `cms_media` for `BYTEA` binary uploads) with schema-level `CHECK` constraints matching application validation rules (`doc_key` format, JSON object type, safe media filename regex, allowed `image/jpeg` / `image/png` / `image/webp` MIME types, and `2.5 MB` size cap).
- Integrated Neon PostgreSQL as the primary storage backend in `src/lib/cmsStorage.ts` (precedence: Neon via `DATABASE_URL` / `NEON_DATABASE_URL` / `POSTGRES_URL`, then KV/Upstash REST, then local JSON files, then read-only fallback).
- Updated `/admin` Overview and Backup sections to surface `"Neon PostgreSQL (Awan)"` / `"Neon PostgreSQL (Cloud)"` status and redact connection strings from any surfaced error messages.

## Implementation

- **Database schema & initializer** ([db/schema.sql](../../../db/schema.sql), [scripts/init-neon.mjs](../../../scripts/init-neon.mjs), `npm run db:init`): defines `cms_documents` and `cms_media` DDL and provides an explicit CLI script that reads `.env.local` / `.env` and verifies table creation in `information_schema.tables`.
- **Neon client & idempotent bootstrap** ([src/lib/neonDb.ts](../../../src/lib/neonDb.ts)): validates Postgres connection URLs safely without throwing raw credentials, caches clients per URL, checks `to_regclass` before executing DDL, serializes cold-start schema creation with `pg_advisory_xact_lock(72819403)`, redacts `postgres(ql)://...` strings in `formatSafeNeonError`, and parses `BYTEA` (`Buffer`, `Uint8Array`, `\x` hex) and `TIMESTAMPTZ` values cleanly.
- **CMS persistence & media endpoints** ([src/lib/cmsStorage.ts](../../../src/lib/cmsStorage.ts), [src/lib/cmsTypes.ts](../../../src/lib/cmsTypes.ts)): implements `getStorageStatus`, `getCmsContent`, `saveCmsContent`, `resetCmsContent`, `saveUploadedMedia`, and `readUploadedMedia` against Neon. Empty `cms_documents` rows return repository defaults directly without falling through to stale local files; unreachable Neon reads degrade gracefully to defaults for public routes while `/admin` reports `writable: false` with a sanitized `connectionError`.
- **Admin status & environment docs** ([src/components/admin/adminLabels.ts](../../../src/components/admin/adminLabels.ts), [src/components/admin/AdminOverviewSection.tsx](../../../src/components/admin/AdminOverviewSection.tsx), [src/components/admin/AdminBackupSection.tsx](../../../src/components/admin/AdminBackupSection.tsx), [.env.example](../../../.env.example)): displays Neon storage status, alerts when Neon connection fails, and documents `DATABASE_URL`.

## Decisions and tradeoffs

- **JSONB document + BYTEA media tables over normalized product/copy columns**: Keeps full compatibility with `normalizeCmsContent`, atomic saves/resets, and JSON backup import/export without risking schema drift across bilingual storefront fields. Can be normalized later if query-level filtering on individual products in SQL becomes required.
- **`@neondatabase/serverless` HTTP driver (`neon()`) over `pg` TCP pool**: Prevents serverless cold-start socket exhaustion on Vercel while supporting atomic non-interactive transactions (`sql.transaction`).

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed (`0` errors).
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs node ./node_modules/next/dist/bin/next build --webpack`): passed (`9/9` routes built cleanly).
- `node ./scripts/init-neon.mjs` negative check (missing `DATABASE_URL`): exited non-zero cleanly without leaking credentials.
- `npm run db:init` (`scripts/init-neon.mjs`) and compiled `next start` end-to-end verification against a local mock Neon HTTP `/sql` endpoint:
  - Verified `cms_documents` and `cms_media` creation, `PUT /api/admin/content` persistence reflected in `/` SSR HTML, `POST /api/admin/upload` + `GET /api/media/[filename]` PNG `BYTEA` round-trip (`image/png`, `X-Content-Type-Options: nosniff`), and `POST /api/admin/content/reset` revert.
  - Verified unreachable Neon `DATABASE_URL` degrades `/` gracefully (`HTTP 200`), marks storage `writable: false` in `/api/admin/content`, and never leaks credentials in HTTP responses or server logs.
- **Not verified**: Live connection against a real remote Neon PostgreSQL instance (pending `DATABASE_URL` configuration in `.env.local` / Vercel).

## Limitations and follow-up

- Add `DATABASE_URL` to `.env.local` (local development) and Vercel Project Environment Variables (production), then optionally run `npm run db:init` (or open `/admin` for automatic schema initialization).

## Maintenance notes

- Keep DDL statements in [db/schema.sql](../../../db/schema.sql) and [src/lib/neonDb.ts](../../../src/lib/neonDb.ts) synchronized when altering table constraints.
- Never pass unvalidated `DATABASE_URL` values directly into unhandled exceptions or client props; always route errors through `formatSafeNeonError`.

## Related documentation

- [2026-11-28: Add protected Admin Panel and CMS persistence layer](2026-11-28-add-admin-panel-and-cms.md)

## Live Provisioning & Verification (2026-11-28)

- Provisioned Neon PostgreSQL Free (`free_v3`, region `sin1` / `ap-southeast-1`, `auth=false`, resource `bylianiesa-neon`) via Vercel Marketplace CLI and connected `DATABASE_URL` / `POSTGRES_URL` across `Production`, `Preview`, and `Development` for `aa-collection/bylianiesa`.
- Pulled development env variables into `.env.development.local`, synced `DATABASE_URL` into gitignored `.env.local`, and initialized schema via `npm run db:init` (`Neon PostgreSQL schema ready. Verified tables: cms_documents, cms_media`).
- Executed live end-to-end verification (`verify-neon-live.mjs`) against `next start` and the live Singapore Neon database: verified `storage.backend === "neon"`, `writable: true`, PNG upload/read in `cms_media` (`BYTEA`), CMS upsert + `MS -> EN` auto-translation in `cms_documents` (`JSONB`), `/products` and `/admin` SSR rendering (`Neon PostgreSQL (Awan)`), and clean reset (`FINAL_NEON_ROW_COUNTS: { docs: 0, media: 0 }`).
