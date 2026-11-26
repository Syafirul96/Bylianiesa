# Convert hero to full-page scroll-scrubbed background video without control bar

> Date: 2026-11-26
> Status: verified
> Change type: ui-update
> Scope: Home hero (`src/components/HeroVideoSequence.tsx`, `src/app/globals.css`, `src/data/content.ts`, `src/components/HomeClient.tsx`)

## Curated intent

Replace the boxed hero video card and playback control bar on `/` with a full-bleed, full-viewport (`100dvh - header`) scroll-scrubbed background video whose scroll runway scales to the video's full duration, keeps the hero pinned until the video reaches 100% completion, divides the sequence into three equal chapters, and pairs it with a refined centered editorial bottom caption.

## Acceptance criteria

- `/video/hero-sequence.mp4` (`10.027s`, `1280x720`) fills the full hero viewport edge-to-edge behind the hero copy and CTAs.
- Hero scroll runway scales dynamically to video duration (`~48svh/s`, `~480svh` for 10s), mapping `0..92%` of scroll to `0..100%` of the video and holding the completed frame during the final `8%` so the page never advances to the next section before the video finishes.
- Playback control bar (`Play/Pause`, scrubber controls, stage selector buttons) is removed; a centered editorial stage signature with a non-interactive 3-chapter hairline and fading initial scroll cue replaces the lower caption.
- `prefers-reduced-motion: reduce` collapses the scroll runway to a single viewport with a static hero frame.
- All foreground copy and CTA buttons meet WCAG AA contrast across worst-case video highlights, maintain 44px minimum touch targets, respect `env(safe-area-inset-bottom)`, and preserve visible keyboard focus.

## Outcome

- `src/components/HeroVideoSequence.tsx`: Implemented duration-scaled scroll runway (`48svh/s`, default `480svh`), `COMPLETION_SCROLL_RATIO = 0.92` completion hold, `ScrollTrigger.config({ ignoreMobileResize: true })`, responsive mobile seek throttling, and equal 3-chapter division (`1/3` each). Redesigned the bottom stage caption into a centered editorial signature (`01 | Label`, balanced `max-w-[32ch]` title, desktop body line, whisper-thin 3-segment GPU-composited hairline progress, safe-area bottom padding, and initial scroll cue that fades out once scrolling starts).
- `src/app/globals.css`: Adjusted `.type-hero` mobile minimum clamp from `2.5rem` to `2.125rem` (keeping `5rem` desktop scale from `DESIGN.md`).
- `src/data/content.ts`: Removed unused `sequencePause` and `sequenceStageLabel` copy keys.
- `src/components/HomeClient.tsx`: Updated hero section comment to match the full-page background video structure.

## Verification

- Contrast checks via `antislop-human/contrast-check.py`: top scrim worst-case (`#565658`) `#FFFFFF` = `7.32:1` PASS, `#E6E6E8` = `5.88:1` PASS; bottom scrim worst-case (`#515152`) `#FFFFFF` = `7.93:1` PASS, `#F5F5F7` = `7.28:1` PASS, `#E6E6E8` = `6.36:1` PASS; CTAs `#FFFFFF/#0071E3` = `4.70:1` PASS and `#FFFFFF/#4F4F51` = `8.17:1` PASS.
- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash scan across `src/` and updated doc: 0 matches.
- Production build (`NEXT_TEST_WASM_DIR=.../swc-wasm-nodejs next build --webpack` in scratch mirror): compiled and prerendered 5/5 static routes (`/`, `/_not-found`, `/contact`, `/products`) with 0 errors.

## Limitations

- No headless browser binary is installed in this environment, so visual framing and live touch-scroll feel were verified via build output, WCAG contrast checks, and code inspection rather than automated browser screenshots.

## Related documentation

- [2026-11-26: Build Bylianiesa bilingual storefront with MP4 hero scroll sequence](2026-11-26-build-bylianiesa-storefront.md)
- [DESIGN.md](../../../DESIGN.md)
