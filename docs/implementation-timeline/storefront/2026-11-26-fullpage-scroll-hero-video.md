# Convert hero to full-page scroll-scrubbed background video without control bar

> Date: 2026-11-26
> Status: verified
> Change type: ui-update
> Scope: Home hero (`src/components/HeroVideoSequence.tsx`, `src/app/globals.css`, `src/data/content.ts`, `src/components/HomeClient.tsx`)

## Curated intent

Replace the boxed hero video card and playback control bar on `/` with a full-bleed, full-viewport (`100dvh - header`) scroll-scrubbed background video spanning the hero section, keeping the Bylianiesa headline, subheadline, and primary/secondary CTAs readable over contrast-verified monochrome scrims.

## Acceptance criteria

- `/video/hero-sequence.mp4` fills the full hero viewport edge-to-edge behind the hero copy and CTAs.
- Scrolling through the hero runway (`240svh` mobile / `275svh` desktop) smoothly scrubs the background video via GSAP ScrollTrigger + Lenis, with `prefers-reduced-motion: reduce` falling back to a single-viewport static hero frame.
- Playback control bar (`Play/Pause`, progress bar, `01 / 03` counter) and stage-selector control buttons are removed.
- All foreground copy and CTA buttons meet WCAG AA contrast across worst-case video highlights, maintain 44px minimum touch targets, and keep visible keyboard focus indicators on dark surfaces.

## Outcome

- `src/components/HeroVideoSequence.tsx`: Rebuilt the hero into a full-width sticky viewport (`sticky top-14 min-h-[calc(100dvh-3.5rem)]`) over a scroll runway (`min-h-[240svh] sm:min-h-[275svh]`). Placed `/video/hero-sequence.mp4` as an `aria-hidden="true"` `object-cover` full-bleed background with mobile seek throttling (`!video.seeking` guard + first-touch frame priming) and an error fallback image. Added contrast-verified top and bottom dark monochrome scrims (`>= 5.88:1` normal text, `>= 7.32:1` white text over worst-case white frames) while leaving an unobstructed central window for the keychain hardware sequence. Removed the dark playback control bar and stage selector button card, retaining only a quiet scroll-synced bottom caption.
- `src/app/globals.css`: Adjusted `.type-hero` mobile minimum clamp from `2.5rem` to `2.125rem` (keeping `5rem` desktop scale from `DESIGN.md`) so the hero headline fits cleanly on narrow phone viewports above the central video window.
- `src/data/content.ts`: Removed unused `sequencePause` and `sequenceStageLabel` copy keys.
- `src/components/HomeClient.tsx`: Updated hero section comment to match the full-page background video structure.

## Verification

- Contrast checks via `antislop-human/contrast-check.py`: `#FFFFFF` on worst-case 72% `#141416` scrim over `#FFFFFF` (`#565658`) = `7.32:1` PASS; `#E6E6E8` on `#565658` = `5.88:1` PASS; `#FFFFFF` on `#0071E3` CTA = `4.70:1` PASS; `#FFFFFF` on `#4F4F51` secondary CTA = `8.17:1` PASS.
- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash scan across `src/`: 0 matches.
- Production build (`NEXT_TEST_WASM_DIR=.../swc-wasm-nodejs next build --webpack` in scratch mirror): compiled and prerendered 5/5 static routes (`/`, `/_not-found`, `/contact`, `/products`) with 0 errors.

## Limitations

- No headless browser binary is installed in this environment, so visual framing, touch scroll scrubbing, and click-through were verified by static build output, WCAG contrast computation, and code inspection rather than automated browser screenshots.

## Related documentation

- [2026-11-26: Build Bylianiesa bilingual storefront with MP4 hero scroll sequence](2026-11-26-build-bylianiesa-storefront.md)
- [DESIGN.md](../../../DESIGN.md)
