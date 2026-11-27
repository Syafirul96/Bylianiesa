# Layer hero MP4 behind foreground copy and simplify Highlights cards with kinetic bold text

> Date: 2026-11-27
> Status: verified
> Change type: ui-update
> Scope: Home hero background layering (`src/components/HeroVideoSequence.tsx`), Highlights card simplification and kinetic word motion (`src/components/HighlightsCarousel.tsx`, `src/app/globals.css`, `src/data/content.ts`)

## Curated intent

Move the Home hero MP4 sequence behind foreground copy as a full-stage background across all breakpoints with the bottom stage caption overlaid cleanly in front, simplify every Highlights carousel card to keep only its bold feature heading and product photograph (removing the brown launch-orange kicker, gray description paragraph, and filled blue pill button), and add kinetic word motion when the user scrolls into the Highlights section and slides between cards.

## Acceptance criteria

- Hero MP4 media container sits in the background (`absolute inset-0 z-[1] h-full w-full`) across mobile, tablet, and desktop viewports, with the top copy and bottom stage signature (`01 | The Finished Piece`, stage title, 3-segment progress bar, scroll cue) rendered in front (`z-10`) over WCAG AA contrast-verified linear scrims.
- Portrait hero canvas framing starts tighter on the assembled keychain and smoothly pulls back as parts disassemble so all five hardware pieces remain uncropped while the lower video backdrop extends visibly behind the foreground bottom caption with soft top/bottom edge feathering.
- Highlights carousel cards remove the launch-orange kicker, secondary description copy, and filled blue CTA button, keeping only the bold `type-feature-heading` statement and `20px`-radius product image inside each `28px`-radius white card (matching `DESIGN.md` Feature Media Card restraint).
- Highlights section header and active card bold words animate smoothly using compositor-only `transform` and `opacity` when the user scrolls into the section (`IntersectionObserver`, re-arming only when scrolled completely back above the section) and when switching slides (swipe, wheel, tab click, or 5s autoplay), with `.sr-only` intact heading text, zero-flicker `data-instant="true"` clone-snap suppression, and full `prefers-reduced-motion: reduce` support.

## Outcome

- `src/components/HeroVideoSequence.tsx`: Replaced mobile `relative aspect-video` media flow with a unified `absolute inset-0 z-[1] h-full w-full` background stage; added portrait camera pull-back (`1.78x` to `1.20x` clamped to `62%` viewport height, bottom-anchored behind the stage caption) and full-canvas `destination-in` vertical/horizontal edge feathering in `paintCanvasFrame`; extended contrast scrims (`rgba(18,18,21,0.84)` top, `rgba(18,18,21,0.92)` bottom) and central showcase spacer across all breakpoints; added subtle `.hero-stage-caption` settle transition on stage changes.
- `src/components/HighlightsCarousel.tsx`: Removed kicker, description paragraph, and card-level blue CTA button; preserved the section-level `View all products` link, full-card horizontal swipe/wheel physics, 5s rounded loading pill, Play/Pause toggle, and 10s idle auto-resume; added `entryPhase` (`ready` / `pending` / `entered`) scroll-entry observation and per-word masked spans (`.highlight-word-mask` + `.highlight-word`) paired with an intact `.sr-only` heading span for assistive tech.
- `src/app/globals.css`: Added `.highlights-header` entry transitions, `.highlight-word-mask` (descender-safe vertical padding/margin) and `.highlight-word` staggered directional glide (`580ms cubic-bezier(0.22, 1, 0.36, 1)`, `34ms` per word), `.hero-stage-in` keyframe, `data-instant="true"` clone-snap transition suppression, and `prefers-reduced-motion: reduce` overrides.
- `src/data/content.ts`: Removed now-unused `kicker`, `description`, `href`, and `cta` properties from `SITE_COPY.highlights.cards`.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Static scans across `src/`: 0 em dashes (`U+2014`) and 0 remaining occurrences of the removed Highlights card kicker, description, and CTA strings.
- WCAG contrast verification via `antislop-human/contrast-check.py`:
  - Hero bottom caption over worst-case white pixel under `0.72` scrim (`#545456`): `#ffffff` `7.56:1`, `#f5f5f7` `6.94:1`, `#e6e6e8` `6.06:1` (all PASS AA).
  - Hero top copy over worst-case white pixel under `0.68` scrim (`#5d5d5f`): `#ffffff` `6.57:1`, `#e6e6e8` `5.27:1` (all PASS AA).
  - Highlights bold heading (`#1d1d1f` on `#ffffff`): `16.83:1` (PASS AAA); section link (`#0066cc` on `#f5f5f7`): `5.11:1` (PASS AA).
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in scratch mirror): compiled cleanly (`40s`), passed TypeScript (`11.3s`), and prerendered `5/5` static routes (`/`, `/_not-found`, `/contact`, `/products`); verified prerendered `/` HTML and compiled CSS include the background hero layer, `hero-stage-caption`, `highlights-section`, `highlights-header`, `highlight-word-mask`, `highlight-word`, and `highlight-pill-loading`, and exclude all removed Highlights card copy and em dashes.

## Limitations

- No headless browser binary is installed in this environment, so live mobile touch scrubbing, visual word-stagger timing, and interactive click-through were verified through frame-projection previews, compiled HTML/CSS inspection, contrast checks, and source review rather than automated browser interaction.

## Related documentation

- [2026-11-26: Fix Highlights animated loading pill, update Contact WhatsApp & Postage, and apply full-site antislop + DESIGN.md audit fixes](2026-11-26-carousel-loading-contact-whatsapp-and-audit-fixes.md)
- [2026-11-26: Upgrade Highlights carousel to full-card swipe track, Apple loading fill, and 10s idle auto-resume](2026-11-26-highlights-fullcard-swipe-carousel.md)
- [DESIGN.md](../../../DESIGN.md)
