# Replace brand logo and icons from Edit/Logo.png and apply antislop + DESIGN.md refinements

> Date: 2026-11-28
> Status: verified
> Change type: ui-update
> Scope: Brand mark and app icons (`public/images/brand/bylianiesa-mark.png`, `public/favicon.ico`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`, removed obsolete `public/icon.svg`, `src/components/BylianiesaLogo.tsx`, `src/app/layout.tsx`, `public/manifest.json`), Hero LCP & gradient cleanup (`public/images/hero-poster.jpg`, `src/components/HeroVideoSequence.tsx`), accent restraint & image loading priority (`src/components/ProductsClient.tsx`, `src/components/ContactClient.tsx`), bilingual semantics & copy hygiene (`src/components/SiteHeader.tsx`, `src/data/products.ts`, `src/app/error.tsx`, `src/components/NotFoundClient.tsx`), and comment cleanup (`src/components/HomeClient.tsx`, `src/components/MaterialFocusTabs.tsx`)

## Curated intent

Replace the previous monochrome SVG monogram across the storefront header, footer, browser favicons, and mobile app icons with brand assets derived from `Edit/Logo.png`, and apply a full `antislop` (During mode) + `DESIGN.md` refinement pass covering hero visual discipline, SSR hero LCP loading, accent-color restraint, bilingual accessibility, copy consistency, and code comment hygiene.

## Outcome

- **Brand logo and icon suite from `Edit/Logo.png`**:
  - Extracted the rose-gold butterfly `B` emblem from the top of `Edit/Logo.png` into a transparent zero-halo PNG (`public/images/brand/bylianiesa-mark.png`, `256x192`, `46,424 B`) and wired it in `src/components/BylianiesaLogo.tsx` (`32x24` compact in header, `40x30` in footer) alongside the `DESIGN.md` `Bylianiesa` wordmark with `alt=""` and `aria-hidden="true"` so the home link announces `"Bylianiesa"` cleanly once.
  - Extracted the blush-pink gold-rimmed rounded-square app icon from the bottom of `Edit/Logo.png` into `public/icon-512.png` (`512x512`), `public/icon-192.png` (`192x192`), and multi-size `public/favicon.ico` (`16x16` + `32x32`), and built a full-bleed opaque blush `public/apple-touch-icon.png` (`180x180`) with the centered rose-gold `B` emblem and zero corner bevel artifacts.
  - Removed obsolete monochrome `public/icon.svg` and updated `src/app/layout.tsx` `metadata.icons.icon` to `/favicon.ico` and `/icon-192.png`.
- **Hero `DESIGN.md` & `antislop` R-01 / R-29 / R-40 fixes (`src/components/HeroVideoSequence.tsx`, `public/images/hero-poster.jpg`)**:
  - Removed the four-color blurred radial-orb light washes across all three hero stages and the desktop peripheral veil (violating `DESIGN.md` "Do not add gradients" and `antislop` R-01/R-29), keeping the matte `#121215` studio canvas matching `hero-showcase.mp4` and the functional WCAG AA readability scrims behind foreground text.
  - Extracted Frame 0 of `public/video/hero-showcase.mp4` into `public/images/hero-poster.jpg` (`1280x720`, `58,403 B`) and rendered it directly in the SSR HTML with `fetchPriority="high"` and explicit dimensions (`width={1280} height={720}`) behind the canvas/video layer (also serving as the exact product fallback when `renderMode === "error"`).
- **Accent restraint, above-the-fold priority, bilingual semantics, and copy hygiene**:
  - Reserved `#0071e3` (`bg-pricing-blue`) across `/products` error/empty states and `/contact` strictly for the primary TikTok Live conversion CTA, shifting secondary inquiry submission (`Sediakan Mesej Pertanyaan`), WhatsApp send, and local filter resets to `bg-ink` or outlined `border-steel`.
  - Enabled eager loading (`loading="eager"`, `fetchPriority="high"` on index `0`) for the top visible catalog cards in `src/components/ProductsClient.tsx` whenever filtered results render without the spotlight card.
  - Made `SiteHeader.tsx` `<nav aria-label>` bilingual (`Navigasi utama` / `Primary navigation`, `Navigasi mudah alih` / `Mobile navigation`) and removed redundant `aria-label="Bylianiesa"` on the logo link.
  - Stored validation error keys in `src/components/ContactClient.tsx` so switching between Bahasa Malaysia and English updates active form errors immediately.
  - Replaced vague `"Resin berkualiti dengan kemasan licin"` in `src/data/products.ts` with `"Resin acuan dengan kemasan licin"`, aligned `public/manifest.json`, `src/app/error.tsx`, and `src/components/NotFoundClient.tsx` to remove uncorroborated `"voucher Live"` claims, and removed obvious section-narration comments across edited components.

## Verification

- Visual inspection of generated `public/images/brand/bylianiesa-mark.png`, `public/apple-touch-icon.png`, `public/icon-512.png`, and `public/images/hero-poster.jpg` on `#ffffff` and `#f5f5f7` preview sheets: confirmed unbroken gold rim on the squircle icon, zero halo or specular hole on the transparent rose-gold `B`, clean blush gradient on `apple-touch-icon.png`, and exact Frame 0 framing on `hero-poster.jpg`.
- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Static checks across `src/` and `public/manifest.json`: `0` em dashes (`U+2014`), `0` `radial-gradient` layers, `0` stale `icon.svg` references, `0` stale `voucher` claims, `0` buzzwords, `100%` of `<img>` tags carry explicit `width` and `height`, and all 15 WCAG AA foreground/background text pairs pass `antislop-human/contrast-check.py`.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in `/data` scratch mirror): compiled in `53s`, TypeScript passed in `19.6s`, prerendered `7/7` static routes.
- Live `next start` HTTP & HTML verification (`http://127.0.0.1:3493`): confirmed HTTP `200` on all 14 tested routes/assets (`/`, `/products`, `/products?category=charms`, `/contact`, `/favicon.ico`, `/icon-192.png`, `/icon-512.png`, `/apple-touch-icon.png`, `/apple-touch-icon-precomposed.png`, `/images/brand/bylianiesa-mark.png`, `/images/hero-poster.jpg`, `/manifest.json`, `/robots.txt`, `/sitemap.xml`) and HTTP `404` on `/halaman-tiada-test` with `0` server errors; confirmed live HTML assertions for `lang="ms"`, `/images/brand/bylianiesa-mark.png`, `/images/hero-poster.jpg`, `fetchPriority="high"`, `/icon-192.png`, `Navigasi utama`, and zero `/icon.svg`, `radial-gradient`, or em dashes.

## Limitations

- No headless browser runtime is installed in this Android terminal environment; interactive element behavior (navigation, mobile drawer Escape/focus trap, carousel swipe/play-pause, product modal focus trap, inquiry form submission/copy, and BM/EN switching) was verified via production build prerendering, live `next start` HTTP/HTML assertions, WCAG contrast checks, and element-by-element code inspection rather than live browser click automation.

## Related documentation

- [2026-11-27: Fix UI geometry, monogram icon centering, SVG angles, carousel math, contrast, and icon/metadata wiring](2026-11-27-ui-geometry-icons-centering-contrast-and-metadata-fixes.md)
- [DESIGN.md](../../../DESIGN.md)
