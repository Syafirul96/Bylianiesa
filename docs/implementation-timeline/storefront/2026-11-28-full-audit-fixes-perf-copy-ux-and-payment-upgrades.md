# 2026-11-28: Full-project audit fixes, performance optimization, copy parity, and UX upgrades

> Domain: `storefront`
> Status: Verified locally (build, typecheck, static/WCAG audit, live route probes; not yet pushed)
> Scope: `/`, `/products`, `/payment`, `/contact`, brand icon assets, design tokens, and repository hygiene

## Summary

Executed all 13 findings from the full-project UI, UX, copy, motion, and performance audit plus 5 applicable improvement ideas aligned with `DESIGN.md` and `antislop`. Idea 3 (TikTok Live operating hours) was intentionally deferred pending verified schedule hours from the store owner.

## Implemented Changes

### Performance & Assets
- Compressed all 6 product images in `public/images/products/*.jpg` to progressive JPEG (quality 83, 4:2:0) at original dimensions (`1200x896` / `1376x768`), reducing total weight from `3.71 MB` to `610.9 KB` (`83.9%` reduction).
- Replaced `<filter><feDropShadow /></filter>` in `public/icon.svg` with pure vector offset shadow paths (`14` `<path>` elements total, `0` filters) for uniform sharp rendering across browser favicon engines.
- Added viewport proximity lazy preloading (`IntersectionObserver`, `rootMargin: "320px 0px"`) to `src/components/HighlightsCarousel.tsx` so carousel MP4 videos use `preload="none"` until near the viewport.

### Layout, Breakpoints, Motion & Visual Tokens
- Centralized hardcoded palette hex values into Tailwind `@theme` tokens in `src/app/globals.css` (`--color-hero-stage`, `--color-disabled-ink`, `--color-carousel-pill`, `--color-carousel-track`, `--color-carousel-dot`) and added the `.no-scrollbar` utility inside `@layer base`.
- Shifted `src/components/SiteHeader.tsx` desktop nav/CTA breakpoint from `md` (`768px`) to `lg` (`1024px`) with `shrink-0 whitespace-nowrap` to prevent wrapping on 768px-900px tablets after adding the 4th nav item (`Pembayaran`).
- Refined `src/components/BylianiesaLogo.tsx` lockup proportions (`gap-1.5`, compact `38x27`, default `48x34`, `translate-y-[0.5px]`, `whitespace-nowrap`).
- Tuned `src/components/HeroVideoSequence.tsx` portrait canvas zoom (`1.26` down to `1.16` instead of `1.48` down to `1.28`) and matched the SSR hero poster and fallback video scale (`origin-[50%_58%] scale-[1.24] lg:origin-center lg:scale-100`) to eliminate portrait framing jumps.
- Standardized subtle hairline borders in `src/components/HomeClient.tsx` and `src/components/HighlightsCarousel.tsx` onto `ring-hairline-silver`.
- Added the centered rose-gold emblem (`bylianiesa-mark.svg`) above the closing band kicker on the homepage (`src/components/HomeClient.tsx`).
- Added Lenis smooth in-page anchor delegation in `src/components/SmoothScrollProvider.tsx` with `-72px` header offset and `prefers-reduced-motion` fallback.

### Copy, Bilingual Parity & Terminology
- Standardized BM/EN terminology across `src/data/content.ts`, `src/data/products.ts`, `src/data/payment.ts`, `src/app/products/page.tsx`, and `src/components/ContactClient.tsx`:
  - Unified secondary gallery CTA to `Lihat Galeri Produk` / `Browse Product Gallery`.
  - Normalized BM singular noun `charm` (removing English plural `-s` in BM copy) and added consistent unit spacing (`50 pcs`, `100 pcs`, `200 pcs`, `min. 10 pcs`).
  - Renamed BM resin product to `Charm Kartun Resin (Pek Pilihan)`, renamed `Keychain Comel & Keychain Premium` to `Keychain Comel Siap Pasang` / `Ready-Made Cute Keychains` (removing generic "Premium" label), fixed stage tag `03 / Pilih dalam TikTok Live`, and removed unverified `50-sheet` EN spec so BM and EN match.
  - Standardized receipt WhatsApp CTAs to `Hantar Resit ke WhatsApp` / `Send Receipt on WhatsApp`.

### Products, Payment & Contact UX
- `src/components/ProductsClient.tsx`: Enabled horizontal snap-scroll for mobile category pills (`sm+` keeps wrapping) and added a `Tanya tentang produk ini` / `Ask about this item` link inside the product detail modal footer that prefills `/contact?product=...&topic=...`.
- `src/data/payment.ts` & `src/components/PaymentClient.tsx`:
  - Added single-phone scan guidance (`mobileScanTip`: download QR then import from Gallery in MAE / Touch 'n Go eWallet).
  - Added symmetric `Saluran: DuitNow QR (eWallet)` metadata row on the Touch 'n Go card so both QR cards match vertically on desktop.
  - Added optional RM amount input (`inputMode="decimal"`) in the receipt builder, appending `Jumlah: RM...` / `Amount: RM...` to the WhatsApp note.
  - Added clipboard error feedback (`role="alert"`), `aria-live="polite"` copy confirmation, and 3.5s auto-reset timers for account and receipt note copy actions.
  - Added a `/contact` cross-link in the receipt confirmation section and tightened scope notice CTA spacing.
- `src/components/ContactClient.tsx`: Added `/payment` cross-link next to the product gallery link, switched disabled submit text to `disabled:text-disabled-ink`, and added polite screen-reader announcement with auto-reset on brief copy.

### Repository Hygiene
- Removed stale untracked timeline draft `2026-11-27-fix-all-404s-add-error-boundary-and-refocus-tiktok-follow-vouchers.md`.
- Added `Edit/` to `.gitignore` so local source assets stay untracked.

## Verification

- `npm run typecheck`: Passed (0 errors).
- Static audit: Passed (0 em dashes, 0 raw Tailwind hex classes in `src/components/`, 0 off-token `rounded-[12px]`, valid XML on both SVGs with 0 `<filter>` elements, all `<img>` tags carry `width` and `height`, all 6 product images under 130 KB).
- WCAG AA contrast check (`contrast-check.py`): Passed on all 13 palette pairs (lowest normal-text ratio `4.66:1` for `#bf4800` on `#f5f5f7`).
- Production build (`next build --webpack` in `/data` cache mirror): Compiled cleanly with 8/8 static routes generated.
- Live `next start` HTTP/SSR verification: HTTP `200` on `/`, `/products`, `/payment`, `/contact`, `/sitemap.xml`, `/icon.svg`, `/images/brand/bylianiesa-mark.svg`, `/images/payment/maybank-qr.jpg`, `/images/payment/tng-qr.jpg`, `/images/hero-poster.jpg`, with all expected copy/token/markup assertions passing and 0 server errors.
- Not verified: Interactive headless browser rendering, real-device scroll/swipe feel, and field Core Web Vitals (no headless browser installed in this Android terminal environment).

## Maintenance Notes

- If the store owner supplies confirmed TikTok Live operating hours later, add them cleanly to `src/data/content.ts` (avoid placeholder hours).
- Keep any future color additions centralized in `src/app/globals.css` under `@theme inline`.
