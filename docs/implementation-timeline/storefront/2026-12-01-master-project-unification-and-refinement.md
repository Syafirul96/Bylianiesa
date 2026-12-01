# Master Project Unification, TikTok Username Privacy, Admin IA & Security Hardening

> Date: 2026-12-01
> Domain: `storefront`
> Scope: Full-stack unification and refinement across Bylianiesa storefront, Admin Panel, public/admin APIs, Bayarcash checkout, and Neon/Upstash persistence within the single `bylianiesa` Vercel project.
> Status: Verified locally on `main` and pushed to `origin/main`.

## Outcome Summary

1. **TikTok Username Privacy & Public Payload Sanitization**
   - Removed the hardcoded TikTok username (`@ewanano_`) from `src/data/content.ts` and replaced legacy TikTok Live description in `public/manifest.json`.
   - Added `src/lib/publicCmsSanitizer.ts` (`redactCmsForPublicPayload`, `isAllowedTikTokUrl`, `isAllowedWhatsAppUrl`) and wired `sanitizeCmsForPublicStorefront()` into `src/app/layout.tsx` so public HTML/RSC Flight payloads never expose TikTok handles, raw profile URLs, or archived manual QR personal bank records (`paymentQrSlots`).
   - Added `src/app/go/tiktok/route.ts` (server-side 302 redirect with `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`) so an admin-configured official TikTok link on `/contact` remains functional without exposing any username in public copy, metadata, or HTML source.
   - Extended `sanitizeNonContactTikTokContent()` in `src/lib/cmsValidation.ts` to scrub legacy TikTok Live / manual QR copy from stored Neon `paymentCopy` records on read.

2. **Global Design System & Responsive Layout Unification**
   - Preserved `DESIGN.md` with 0 diff and kept all design tokens in `src/app/globals.css`, updating only `.type-hero` minimum mobile size (`clamp(2rem, 5.4vw, 5rem)`) so `h1` stays strictly larger than `.type-section-heading` (`h2`) on 360px phones.
   - Unified `SiteHeader` container width from `1200px` to `1160px` to align with `SiteFooter` and storefront sections; tightened desktop nav padding at `1024px` to prevent crowding; fixed `SiteHeader`/`MobileBottomNav` z-index layering, `HeroVideoSequence` mobile bottom clearance, `CartDrawer` safe-area footer padding, and `SiteFooter` tablet (`768px`) grid layout.
   - Suppressed storefront chrome (`SiteHeader`, `SiteFooter`, `MobileBottomNav`) on `/maintenance` via `StorefrontShell.tsx`.

3. **Storefront Pages & Commerce Flow Refinements**
   - Auto-applied `?coupon=CODE` carried from `/cart` to `/checkout`, cleared stale coupons on cart mutation, added inline guidance near disabled Pay Now controls, replaced placeholder `"BYL10"`, and added pre-hydration loading states to Cart, Checkout, and Wishlist.
   - Added pagination to `/search`, localized order/payment status labels in `/track-order`, fixed `/account` password-reset heading and `try/catch` error handling, added focus trap and focus restoration to PDP zoom lightbox, aligned About image dimensions (`1376x768`), removed policy draft notices and internal backend jargon, and upgraded interactive tap targets to `min-h-[44px]`.

4. **Admin Panel Unification, Media Library & RBAC Enforcement**
   - Reorganized Admin navigation into 6 clear groups (`Overview`, `Commerce`, `Payments`, `Operations`, `Content`, `System`), added `src/app/api/admin/media/route.ts` and `src/components/admin/AdminMediaSection.tsx`, removed the duplicate Categories sub-tab inside `AdminProductsSection`, and separated `Settings & Backup` (`backup`) gated strictly on `storage:manage`.
   - Fixed SSR and client RBAC leaks in `src/app/admin/page.tsx`, `AdminOverviewSection`, `AdminOrdersSection` (`finance` read-only mode), `AdminProductsSection` (`content:write` gate), `AdminTransactionsSection`, and `AdminUsersSection` (self-action lockouts + `autoComplete="new-password"`).
   - Added mobile dirty-draft Discard/Save bar for 360px screens, `ConfirmDialog` prompts for destructive/sensitive actions (order status/cancel, Bayarcash API reconciliation, category removal, admin role/status changes), table `min-w` scroll wrappers, search debounce + `AbortController`, and loading/error handling.

5. **Security, Payment & Infrastructure Hardening**
   - Removed unverified guest-order auto-claiming on `/api/account/register` and restricted `listOrdersForCustomer` strictly to `customer_id = $1`, preventing guest PII takeover via email pre-registration.
   - Bound checkout `idempotencyKey` reuse in `POST /api/checkout/bayarcash` to matching `customerEmail` and server-computed `totalSen` (requiring >= 16-char keys), and added clean retry recovery when Bayarcash intent creation fails before storing `paymentUrl`.
   - Fixed `acquireShortLock` in `src/lib/catalogCache.ts` to fail open on Upstash transport outages (falling back to PostgreSQL `UNIQUE` idempotency instead of returning 409), unified inventory advisory lock key `72819408` across `orderStorage.ts`, `inventoryStorage.ts`, and `productStorage.ts`, revoked other customer sessions on password change, made password reset token consumption atomic, excluded archived products from `getCatalogProducts`, masked order PII for read-only finance roles, tightened `/admin` maintenance bypass matching, and added body size limits / rate limiting to remaining endpoints.

## Verification Evidence

- **TypeScript (`npm run typecheck`)**: Passed (0 errors).
- **Static lint (`npm run lint`)**: Passed across 164 source files (0 em dashes, 0 outline removals, 0 buzzwords, 0 credential leaks, 100% sized `<img>` tags).
- **Automated tests (`npm test`)**: Passed **72/72 tests** across 22 suites.
- **Production build (`next build --webpack`)**: Passed with 0 errors across all 66 routes + `Proxy (Middleware)`.
- **Live local production HTTP smoke test (`next start`)**: 22/22 public routes returned HTTP 200; 0 occurrences of `@ewanano_`, archived personal bank details, or legacy `TikTok Live` copy across all rendered public HTML/JSON; `/go/tiktok` returned 302 with `X-Robots-Tag: noindex, nofollow`; `/api/admin/health` and `/api/admin/media` returned 401 unauthenticated; unknown route returned 404; HSTS, `nosniff`, `SAMEORIGIN`, and `no-store` headers confirmed.
- **Not verified in this environment**: Headless browser screenshot rendering across 360px-1440px viewports (no Chromium/Playwright binary installed in container), live/sandbox Bayarcash gateway transaction execution (merchant credentials not provisioned), and live Resend email delivery.
