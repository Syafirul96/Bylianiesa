# Fix UI geometry, monogram icon centering, SVG angles, carousel math, contrast, and icon/metadata wiring

> Date: 2026-11-27
> Status: verified
> Change type: bugfix
> Scope: Monogram & icons (`src/components/BylianiesaLogo.tsx`, `public/icon.svg`, `public/favicon.ico`, `public/apple-touch-icon.png`, `public/icon-192.png`, `public/icon-512.png`), carousel & hero geometry (`src/app/globals.css`, `src/components/HighlightsCarousel.tsx`, `src/components/HeroVideoSequence.tsx`, `src/data/content.ts`), header/catalog/contact layout & framing (`src/components/SiteHeader.tsx`, `src/components/ProductsClient.tsx`, `src/components/MaterialFocusTabs.tsx`, `src/components/ContactClient.tsx`, `src/data/products.ts`), and icon/manifest/404 wiring (`src/app/layout.tsx`, `next.config.mjs`, `src/app/not-found.tsx`)

## Curated intent

Audit and repair all measured UI, design-token, SVG/raster graphic, angle, centering, aspect-ratio, spacing-symmetry, and WCAG contrast defects across the Bylianiesa storefront, and wire all icon/manifest/404 assets cleanly into the active Next.js shell.

## Outcome

- **Precision monogram SVG & raster icon rebuild**:
  - Rebuilt the `B.` monogram using two closed G1-continuous bowl paths (`0°` horizontal crossbar, true `90°` `stroke-linejoin="round"` corners), a baseline-aligned dot (`+0px` vertical protrusion) with a positive `1.40`-unit air gap (`22px` at `512px`, resolving the `-0.20`-unit dot-to-stem collision), and exact `(0.00, 0.00)` geometric centering across `public/icon.svg`, `public/apple-touch-icon.png` (`180x180`, `L=R=41`, `T=B=30`), `public/icon-192.png` (`192x192`, `L=R=43`, `T=B=33`), `public/icon-512.png` (`512x512`, `L=R=116`, `T=B=88`), and `public/favicon.ico` (`16x16` + `32x32`).
  - Cropped `BylianiesaLogo.tsx` to `viewBox="7.2 5.4 17.6 21.2"` (`19x23` compact / `23x28` default) to eliminate the `5.2px`–`6.1px` empty left gutter in header and footer lockups, and aligned wordmark tracking to `DESIGN.md` (`0.012em`, `lineHeight: 1.21`).
- **Crisp 1:1 SVG controls & search input cleanup**:
  - Replaced `15x15` on `viewBox="0 0 14 14"` Play/Pause icons in `HighlightsCarousel.tsx` with `16x16` on `viewBox="0 0 16 16"`: a `60.0°` equilateral Play triangle with centroid `(8.00, 8.00)` and integer-grid symmetric Pause bars.
  - Replaced `&times;` text glyphs in `ProductsClient.tsx` search clear and modal close controls with centered `16x16` `±45°` SVG crosses, and added `.search-input-clean` in `globals.css` to suppress duplicate WebKit/Blink native cancel icons.
- **Exact product image dimensions & subject framing**:
  - Added `imageWidth`, `imageHeight`, and optional `imagePosition` to `ProductItem` in `src/data/products.ts` and wired all three `<img>` tags in `ProductsClient.tsx`. Set `keychain-comel-premium` (`craft-atelier.jpg`, natural `1376x768`, subjects in `x=598..1330`) to `1376x768` + `object-right` so zero right-edge items are clipped inside `aspect-[4/3]`.
- **Highlights carousel math, pagination symmetry & MP4 duration sync**:
  - Aligned `--hl-card-w` with section header edges (`0.0px` diff across `320px`–`1920px`), added scale-compensated `--hl-step: calc(98.6% + var(--hl-gap))` (and `measureSlideStep()` parity, with `100%` override under `prefers-reduced-motion`), guaranteeing exact visual gaps and `>= +6.0px` side peeks across all viewports.
  - Updated mobile/tablet stage proportions (`aspect-[4/3] min-h-[300px] sm:aspect-[16/10] sm:min-h-[400px] lg:aspect-[16/9] lg:min-h-[540px]`) to cut excessive 16:9 horizontal cropping, matched ghost slide veil height/stops to real slides, and synced `durationMs` in `src/data/content.ts` from `8400` to `7833` to match the `7.833s` MP4 tracks.
  - Balanced pagination pill buttons (`min-w-[84px]` active vs `min-w-[44px]` inactive, `gap-1`, `px-1.5`), producing symmetric `24px` outer margins and `40px` equal inner gaps on all 3 slides with `4px` touch separation.
- **Header centering, Hero sticky math & WCAG contrast**:
  - Switched desktop `SiteHeader.tsx` to `md:grid md:grid-cols-[1fr_auto_1fr]` so `<nav>` sits at exact `50%` horizontal center, aligned backdrop/Hero sticky offsets to the true `57px` header height (`56px` bar + `1px` border), and measured real header + sticky stage heights in `HeroVideoSequence.tsx` `readTargetProgress()`.
  - Compacted mobile Hero spacing so all foreground copy, CTAs, progress hairline, and scroll cue fit within compact `375x667` viewports without clipping below the fold, and balanced portrait canvas zoom framing.
  - Raised contrast on Hero top scrim (`6.45:1` AA), Hero 3-chapter track (`3.84:1` >= 3:1), Highlights top veil at `74%` (`6.28:1` AA), and active nav underline (`4.47:1` >= 3:1).
- **Spacing symmetry, `DESIGN.md` tokens & asset wiring**:
  - Normalized Spotlight card padding (`p-5 sm:p-6 lg:p-8` + `gap-6 lg:gap-8`), concentric nested radii (`rounded-[10px]` inside `rounded-[28px]` cards and on `ContactClient.tsx` inputs/select/textarea with a centered custom chevron), optical bullet alignment (`mt-1.5`), symmetric Contact section padding (`py-10 sm:py-14 lg:py-16`), `h-[44px]` skeleton buttons, and `.type-hero` (`clamp(1.75rem, 5.4vw, 5rem)`, `-0.015em`).
  - Wired `icons`, `manifest`, conditional `metadataBase`, `openGraph`, and `twitter` metadata in `src/app/layout.tsx`, `/apple-touch-icon-precomposed.png` rewrite in `next.config.mjs`, and Server Component 404 metadata delegating to `NotFoundClient` in `src/app/not-found.tsx`.

## Verification

- Visual inspection of rebuilt `public/icon-512.png` and `public/apple-touch-icon.png`: confirmed flat G1 crossbar, clean dot gap, flush baseline, and crisp centering.
- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Automated geometry, centering, peek, pagination, WCAG contrast, and static checks: all passed (`0.00px` icon offset, `59.98°` Play apex with `(7.997, 8.000)` centroid, `0.0px` carousel header alignment and `>= +6.0px` peek across `320px`–`1920px`, `24px`/`40px` symmetric pagination pill, WCAG `>= 4.5:1` text and `>= 3.0:1` UI contrast, `0` em dashes, `0` off-token `rounded-[12px]`).
- Production build (`next build --webpack` in `/data` scratch mirror with WASM SWC): compiled in `41s`, TypeScript passed in `14.3s`, prerendered `7/7` routes.
- Live `next start` HTTP probe (`http://127.0.0.1:3491`): confirmed HTTP `200` and live HTML assertions across all 13 tested routes/assets (`/`, `/products`, `/products?category=charms`, `/contact`, `/favicon.ico`, `/icon.svg`, `/apple-touch-icon.png`, `/apple-touch-icon-precomposed.png`, `/icon-192.png`, `/icon-512.png`, `/manifest.json`, `/robots.txt`, `/sitemap.xml`) plus HTTP `404` with `404: Halaman Tidak Ditemui` on `/halaman-tiada-test`, with `0` server errors.

## Limitations

- No headless browser runtime is installed in this Android terminal environment; interactive touch drag, keyboard focus traps, and live browser layout rendering were verified via mathematical checks, rendered icon inspection, static analysis, and live `next start` HTTP/HTML assertions rather than browser automation.
- Local builds without `NEXT_PUBLIC_SITE_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, or `VERCEL_URL` fall back to `http://localhost:3000` for `metadataBase` and emit an empty `/sitemap.xml`; Vercel deployments inject `VERCEL_PROJECT_PRODUCTION_URL` automatically.

## Related documentation

- [2026-11-27: Refocus entire storefront on TikTok Live purchases, remove RM prices, and default to Bahasa Malaysia](2026-11-27-refocus-storefront-to-tiktok-live-and-remove-rm-prices.md)
- [DESIGN.md](../../../DESIGN.md)
