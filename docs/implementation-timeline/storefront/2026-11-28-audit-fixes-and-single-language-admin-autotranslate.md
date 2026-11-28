# Audit Storefront & Admin, Single-Language Admin UI, and Auto-Translation Sync

> Date: 2026-11-28
> Domain: storefront
> Status: Verified (typecheck, webpack build, live Next.js route/API verification, contrast audit; visual browser click-through not run)

## Context & Goal

After wiring Neon PostgreSQL persistence, a full codebase and runtime audit was performed across all public storefront routes (`/`, `/products`, `/payment`, `/contact`, 404/error handlers) and the `/admin` CMS workflow to eliminate functional bugs, URL/validation edge cases, responsive clipping, accessibility gaps, Malay/English copy mismatches, and dual-language authoring overhead in `/admin`.

## Root Causes & Fixes Implemented

1. **Single-language Bahasa Malaysia `/admin` with visitor auto-translation**
   - Simplified all components in `src/components/admin/` (`adminLabels.ts`, `AdminLoginClient.tsx`, `AdminDashboardClient.tsx`, `AdminOverviewSection.tsx`, `AdminLandingSection.tsx`, `AdminProductsSection.tsx`, `AdminPaymentSection.tsx`, `AdminContactSection.tsx`, `AdminBackupSection.tsx`, `AdminFieldPrimitives.tsx`) to render strictly in Bahasa Malaysia without `BM / EN` language switchers or dual `MS / EN` input tabs.
   - Added `src/lib/autoTranslate.ts` (`syncAndTranslateCmsBilingual`) invoked inside `src/app/api/admin/content/route.ts` on `PUT`. When an `ms` string or list item changes (or is newly added), English (`en`) is translated via Google Translate GTX (`sl=ms&tl=en&dt=t`, 4000ms timeout, concurrency 4, with clean `ms` fallback if offline), while unchanged items preserve existing curated English text.
   - Updated `src/context/LanguageContext.tsx` using `usePathname()` so `document.documentElement.lang` stays `"ms"` on `/admin` routes even when a visitor previously chose `"en"` in `localStorage`.
   - Fixed newly added items in `AdminProductsSection.tsx` (`addProduct`) and `AdminLandingSection.tsx` (`addMaterialTab`) to initialize `.en` with the starter Malay line so `normalizeCmsContent`'s `readStringArray` does not fall back to the seed product's English bullets before `collectStringList` translates them.

2. **Storefront & API Bug Fixes**
   - **`src/components/ProductsClient.tsx`**: Fixed Spotlight lookup using `filteredProducts.findIndex((item) => Boolean(item.featured))` instead of checking only `[0]`; expanded search haystack with `launchTag` and localized category labels; improved modal list `key`.
   - **`src/lib/urlHelpers.ts`, `src/components/PaymentClient.tsx`, `src/components/ContactClient.tsx`, `src/components/HighlightsCarousel.tsx`, `src/components/MaterialFocusTabs.tsx`**: Replaced naive `?text=` concatenation with `URL.searchParams.set("text", ...)` via `buildWhatsAppUrlWithText`, unified external link checks via `isExternalHttpUrl`, fixed external `secondaryHref` rendering from `<Link>` to `<a>`, and eliminated index-only React keys.
   - **`src/components/HeroVideoSequence.tsx`**: Added `heroVideoUrl` to fallback `<video>` effect dependencies, guarded `stages[activeStage] ?? stages[0]`, and preserved multi-slash subtitles via `split(" / ").slice(1).join(" / ")`.
   - **`src/context/CmsContext.tsx`**: Added `useEffect` syncing `initialContent` so `router.refresh()` immediately propagates CMS saves to client components.
   - **`src/lib/cmsValidation.ts` & `src/app/api/admin/content/route.ts`**: Replaced silent invalid-URL fallbacks with strict `validateRequiredUrl` / `validateOptionalUrl` checks returning HTTP `400`, enforced 1 MB request limits even when `Content-Length` is absent, derived QR download extension from `qrImage`, and fell back empty `en` text to `ms`.

3. **Mobile Layout, Accessibility, Typography, and Copy Fixes**
   - Added WAI-ARIA `role="tablist"` / `role="tab"` / `aria-selected` and ArrowLeft/ArrowRight/Home/End keyboard navigation to section sub-tabs in `AdminLandingSection.tsx` and `AdminProductsSection.tsx`.
   - Added unique `htmlFor` / `id` pairings in `AdminFieldPrimitives.tsx`, enlarged touch targets (`min-h-[44px]`), tightened mobile responsive metadata wrapping (`flex-wrap`, `min-w-0 break-words`) in `PaymentClient.tsx`, and added missing editable labels (`kicker`, `slotsHeading`, `slotsIntro`, `channelsHeading`) in payment/contact admin editors.
   - Corrected Malay spelling and EN label parity (`src/data/content.ts`: `"Cute Charms"`, `"DIY Supplies"`, `"Tulis"`; `src/data/payment.ts`: `"tangkapan skrin"`; admin copy: `"Kemas kini"`, `"Selaraskan"`, `"milisaat"`).

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed (`0` errors).
- `NEXT_TEST_WASM_DIR=... node ./node_modules/next/dist/bin/next build --webpack`: passed (9 static pages + dynamic/API routes built cleanly).
- Live `next start` end-to-end HTTP verification (`verify-all.mjs`): verified `200`/`404` across `/`, `/products`, `/payment`, `/contact`, `/robots.txt`, `/sitemap.xml`, `/halaman-tiada-langsung`, anonymous + authenticated `/admin` (`<html lang="ms">`, strictly Bahasa Malaysia), `400` rejection on invalid URLs, `PUT /api/admin/content` updating product `[1]` Spotlight + translating `ms -> en` (`translatedCount: 11`, `fallbackCount: 0`; `"Rantai Kunci Akrilik Custom"` -> `"Custom Acrylic Keychain"`; `"Penghantaran pantas seluruh Malaysia"` -> `"Fast delivery throughout Malaysia"`), preserved untouched English copy, and `POST /api/admin/content/reset`.
- Static checks: `0` em dashes (`U+2014`) in `src/`; `0` raw hex Tailwind utility classes in `src/`; all 10 checked WCAG contrast pairings passed `4.5:1` / `3.0:1` via `contrast-check.py`.
- Not verified here: interactive visual click-through in a real browser (`chromium` / `playwright` binary unavailable in environment) and live remote Neon PostgreSQL connection (`.env.local` has no active remote `DATABASE_URL`).
