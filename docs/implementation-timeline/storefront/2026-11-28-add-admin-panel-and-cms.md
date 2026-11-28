# 2026-11-28: Add protected Admin Panel and CMS persistence layer

> Domain: `storefront`
> Status: Verified locally (typecheck, webpack WASM build, live `next start` SSR & API security/CRUD/upload checks, WCAG AA contrast check, static antislop audit)
> Scope: `/admin`, `/api/admin/**`, `/api/media/[filename]`, live CMS wiring across `/`, `/products`, `/payment`, `/contact`, and crawler rules

## Summary

Added a full bilingual (`ms`/`en`) Admin Panel at `/admin` backed by a zero-dependency CMS persistence, authentication, and media-upload layer so store administrators can manage storefront copy, hero stages, highlight cards, studio story, material tabs, product catalog items, Maybank and Touch 'n Go eWallet QR slots, contact channels, and SEO metadata without editing source code. All existing storefront design tokens (`DESIGN.md`), layouts, GSAP/Lenis animations, WebCodecs hero video scrubbing, and 3-slot Highlights carousel mechanics were preserved intact.

## Implemented Changes

### CMS Schema, Defaults & Persistence (`src/lib/cmsTypes.ts`, `src/data/defaultCms.ts`, `src/lib/cmsValidation.ts`, `src/lib/cmsStorage.ts`)
- Built canonical CMS defaults directly from existing `src/data/content.ts`, `src/data/products.ts`, and `src/data/payment.ts` so initial renders and resets match the original storefront verbatim.
- Implemented strict schema normalization and URL safety checks (`https:`, `http:`, or root-relative `/` paths; rejects `javascript:`, `data:`, `//` protocol-relative URLs, and invalid categories/bounds).
- Added pluggable server persistence supporting:
  1. **KV / Upstash Redis REST** (`KV_REST_API_URL` + `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) via native `fetch` for serverless production deployments.
  2. **Local JSON & Media Files** (`data/cms-content.json` and `data/uploads/`) with atomic temp-file writes and rename for local/Node servers.
  3. **Honest Read-Only Fallback** reporting write status cleanly without fake success states when running on an unconfigured read-only filesystem.

### Authentication, Security & API Routes (`src/lib/adminAuth.ts`, `src/app/api/**`)
- Implemented HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax` session cookies (`bylianiesa_admin_session`, 12h TTL) using Node `crypto` (`scryptSync` + `timingSafeEqual`), conditional `Secure` flag for HTTPS, sliding-window login rate limiting (`8` failures per `15` min -> `429` + `Retry-After`), and same-origin verification on state-changing routes.
- Added `/api/admin/auth/login`, `/api/admin/auth/logout`, `/api/admin/auth/session`, `/api/admin/content` (`GET`/`PUT` with `revalidatePath` across `/`, `/products`, `/payment`, `/contact`), `/api/admin/content/reset` (`POST`), `/api/admin/upload` (`POST` validating JPEG/PNG/WebP magic bytes up to 2.5 MB; rejects SVG/HTML), and `/api/media/[filename]` (`GET` with strict filename regex and `X-Content-Type-Options: nosniff`).
- Added `.env.example` documenting required `ADMIN_USERNAME`, `ADMIN_PASSWORD` / `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, and optional KV variables.

### Live Storefront Integration (`src/context/CmsContext.tsx`, `src/components/StorefrontShell.tsx`, `src/app/layout.tsx`, `src/app/robots.ts`)
- Wired `RootLayout` (`force-dynamic` + `generateMetadata`) to load live CMS data on the server and pass it into `CmsProvider`, updating `SiteHeader`, `SiteFooter`, `HeroVideoSequence`, `HighlightsCarousel`, `HomeClient`, `MaterialFocusTabs`, `ProductsClient`, `PaymentClient`, `ContactClient`, `NotFoundClient`, and `error.tsx` without altering existing markup, animations, or visual styling.
- Added `StorefrontShell` so `/admin` uses its own workspace chrome without mounting storefront Lenis smooth scroll or public header/footer.
- Updated `src/app/robots.ts` to disallow `/admin` and `/api/admin`.

### Admin Panel UI (`src/app/admin/page.tsx`, `src/components/admin/**`)
- Built `/admin` strictly in the `DESIGN.md` Apple Gallery light system (`#f5f5f7`, `#ffffff`, `#fafafc`, `#1d1d1f`, `#707070`, `#0066cc`, `#0071e3`, `#b64400`, zero gradients/shadows, `44px+` touch targets, mobile slide-over drawer with Escape & focus restoration).
- Implemented sections for Overview (real catalog/QR/storage counts), Home & SEO, Products & Gallery (full CRUD, ordering, spotlight toggle, image upload/presets), Payment & QR (Maybank & TnG slots, QR upload/clear, receipt copy), Contact & Channels, and Backup & Reset (JSON export/import + confirmed reset to defaults).

## Verification

- `npm run typecheck`: Passed (`0` errors).
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs node ./node_modules/next/dist/bin/next build --webpack`): Compiled cleanly (`44s`, TypeScript `17.5s`, `9/9` static/dynamic trace pages generated).
- Static audit: `0` em dashes (`U+2014`), `0` raw hex Tailwind classes in `src/components/`.
- WCAG AA contrast check (`contrast-check.py`): Verified `#1d1d1f`, `#707070`, `#525256`, `#0066cc`, and `#b64400` pass `>= 4.5:1` on `#ffffff`, `#f5f5f7`, and `#fafafc` (`#0071e3` used only as button background with `#ffffff` text at `4.70:1`).
- Live `next start` end-to-end verification (all passing):
  - HTTP `200` on `/`, `/products`, `/payment`, `/contact`, `/robots.txt`, `/sitemap.xml`, `/admin`.
  - Unauthenticated `/api/admin/**` routes returned `401`; cross-origin `POST` returned `403`; `8` bad logins triggered `429` with `Retry-After`.
  - Authenticated login set `bylianiesa_admin_session`, unlocked `/admin` SSR dashboard and `/api/admin/content`, rejected `javascript:` URLs (`400`), saved edited headline + product and reflected them immediately in `/` and `/products` SSR HTML, uploaded a PNG (while rejecting SVG `400`) and served it via `/api/media/[filename]` with `X-Content-Type-Options: nosniff`, blocked path traversal (`404`), reset back to defaults (`200`), and invalidated access after logout (`401`).
- Not verified: Interactive headless browser rendering/click-through (no Chromium/Playwright binary installed in this Android terminal environment) and remote Vercel KV persistence (no KV credentials configured locally).

## Maintenance Notes

- For Vercel production (`https://bylianiesa.vercel.app`), configure `ADMIN_USERNAME`, `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`), `ADMIN_SESSION_SECRET`, and `KV_REST_API_URL` + `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) in Vercel Project Environment Variables.
