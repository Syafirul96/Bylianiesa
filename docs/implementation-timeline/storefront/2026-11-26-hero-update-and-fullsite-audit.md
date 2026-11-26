# Update hero video and copy, and fix full-site antislop + DESIGN.md audit findings

> Date: 2026-11-26
> Status: verified
> Change type: ui-update
> Scope: Storefront hero media and copy (`public/video/hero-showcase.mp4`, `src/data/content.ts`, `src/components/HeroVideoSequence.tsx`) plus full-site accessibility, contrast, token, and interaction fixes across Home, Products, Contact, Header, Footer, and 404 (`src/components/SiteHeader.tsx`, `src/components/HighlightsCarousel.tsx`, `src/components/MaterialFocusTabs.tsx`, `src/components/HomeClient.tsx`, `src/components/ProductsClient.tsx`, `src/components/ContactClient.tsx`, `src/components/SiteFooter.tsx`, `src/app/not-found.tsx`, `src/app/globals.css`, `src/app/products/page.tsx`, `src/app/contact/page.tsx`, `anti-slop/audit-001-2026-11-26.md`)

## Curated intent

Replace the hero showcase video with `Video/Hero/VID_20261126_182441.mp4` (`1280x720`, `3.019s`), update the hero headline, 3-stage captions, scroll cue, and secondary CTA (`Wholesale Order`), then run a full-site audit of Home, Products, and Contact against `antislop` rules and `DESIGN.md` and resolve all findings.

## Acceptance criteria

- `public/video/hero-showcase.mp4` serves `Video/Hero/VID_20261126_182441.mp4` (`1280x720`, `3.019s`) with scroll runway recalibrated for its duration (`SVH_PER_SECOND = 86`, `DEFAULT_RUNWAY_SVH = 260`, `MIN_RUNWAY_SVH = 240`).
- Hero copy displays the requested English strings verbatim and synchronized Bahasa Malaysia equivalents:
  - Headline: `"Every charm, every piece, thoughtfully assembled."`
  - Stages: `01 / The Finished Creation` (`"A Little Charm, Made Uniquely Yours."`), `02 / Crafted to Perfection` (`"Small Details. Beautiful Memories."`), `03 / Endless Designs` (`"A World of Charming Designs."`)
  - Scroll cue: `"Scroll down to discover the magic."`
  - Secondary CTA: `"Wholesale Order"` linking to `/contact?topic=bulk` with matching topic pre-selection on `/contact`.
- All 13 findings recorded in `anti-slop/audit-001-2026-11-26.md` (tap target sizing >= 44px, WCAG AA text and >= 3:1 non-text contrast, neutral placeholders, full ARIA tablist + tabpanel semantics on `HighlightsCarousel`, `:active` feedback states, clipboard error recovery, mobile keyboard `scroll-margin-bottom`, `DESIGN.md` radii and single-accent restraint, clean metadata titles, and timer cleanup) are resolved and verified.

## Outcome

- `public/video/hero-showcase.mp4`: Replaced with `Video/Hero/VID_20261126_182441.mp4` (`1.9MB`, `1280x720`, `3.019s`).
- `src/data/content.ts`: Updated hero headline, 3 stage tags/titles, scroll hint, secondary CTA (`Wholesale Order` / `Tempahan Borong`), wholesale topic label, neutral contact placeholders (removed `"Contoh: Nurul Aina"` and `"01X-XXXXXXX"`), and clipboard copy error text.
- `src/components/HeroVideoSequence.tsx`: Recalibrated scroll runway (`260svh` default, `86svh/s`, `240svh` min), wired secondary CTA to `/contact?topic=bulk`, and aligned fallback `<img>` dimensions to `1376x768`.
- `src/components/SiteHeader.tsx`: Upgraded desktop/mobile BM/EN buttons and desktop CTA to `min-h-[44px]` (`min-w-[44px]` on toggles), replaced `border-steel/70` with `border-steel`, and added mobile `active:` pressed states.
- `src/components/HighlightsCarousel.tsx` & `src/components/MaterialFocusTabs.tsx`: Added full ARIA `tabpanel` linkage, roving `tabIndex`, and ArrowLeft/ArrowRight/Home/End keyboard handling; raised inactive dot indicator contrast to `bg-ink/65`; standardized nested media frame radius to `20px` and image dimensions to `1200x896`.
- `src/components/ProductsClient.tsx`: Enlarged clear-search button to `44x44px`, replaced `border-steel/70` with `border-steel`, tracked/cleaned category loading timeout via ref, reserved `#0071e3` (`bg-pricing-blue`) for Spotlight and Modal conversion CTAs while switching secondary grid cards to high-contrast Ink (`#1d1d1f`), standardized inner frames to `20px` and `1200x896`, and added `:active` states across controls.
- `src/components/ContactClient.tsx`: Added `?topic=` URL query pre-selection (`custom`, `bulk`, `diy`, `other`), fixed disabled submit text contrast (`#525256` on `#e6e6e8` = `6.24:1`), added `execCommand` fallback + visible `role="alert"` clipboard error feedback, standardized radii (`28px` cards, `20px` panels, `12px` fields), and added `:active` feedback on the back link.
- `src/components/HomeClient.tsx`, `src/components/SiteFooter.tsx`, `src/app/not-found.tsx`, `src/app/globals.css`, `src/app/products/page.tsx`, `src/app/contact/page.tsx`: Added `:active` states, aligned `craft-atelier.jpg` dimensions (`1376x768`), added `scroll-margin-bottom: 120px` for form inputs/selects/textareas, and removed redundant double-pipe page titles.
- `anti-slop/audit-001-2026-11-26.md`: Recorded all 13 numbered findings by priority and their resolution status.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Contrast checks via `antislop-human/contrast-check.py`: `#525256` on `#e6e6e8` = `6.24:1` (PASS), `#86868b` on `#ffffff` = `3.62:1` / on `#f5f5f7` = `3.33:1` (PASS non-text >= 3:1), `#69696c` on `#e2e2e6` = `4.24:1` (PASS non-text >= 3:1), plus all existing text pairs (`#1d1d1f`, `#707070`, `#0066cc`, `#0071e3`, `#b64400`, `#ffffff`, `#f5f5f7`, `#e6e6e8`) >= `4.55:1` PASS.
- Em-dash (U+2014), double-hyphen, and fake-placeholder scans across `src/` and `anti-slop/`: 0 matches.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in `/data` scratch mirror): compiled and prerendered 5/5 static routes (`/`, `/_not-found`, `/contact`, `/products`) with 0 errors; verified prerendered HTML includes `/video/hero-showcase.mp4`, `260svh`, `/contact?topic=bulk`, updated hero headline/CTA/stage 01 copy, `highlight-panel-hl-charms`, and clean page titles.

## Limitations

- No headless browser binary is installed in this environment, so live visual rendering, mobile touch scrubbing of the new `3.019s` clip, and interactive click-through were verified via production build prerendering, MP4 header inspection, WCAG contrast script checks, and full source inspection rather than live browser automation.

## Related documentation

- [2026-11-26: Convert hero to full-page scroll-scrubbed background video without control bar](2026-11-26-fullpage-scroll-hero-video.md)
- [2026-11-26: Build Bylianiesa bilingual storefront with MP4 hero scroll sequence](2026-11-26-build-bylianiesa-storefront.md)
- [Audit 001: Antislop + DESIGN.md Full-Site Audit](../../../anti-slop/audit-001-2026-11-26.md)
- [DESIGN.md](../../../DESIGN.md)
