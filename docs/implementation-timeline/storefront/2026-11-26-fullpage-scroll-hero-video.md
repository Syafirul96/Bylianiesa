# Convert hero to full-page scroll-scrubbed background video without control bar

> Date: 2026-11-26
> Status: verified
> Change type: ui-update
> Scope: Home hero (`src/components/HeroVideoSequence.tsx`, `src/app/globals.css`, `src/data/content.ts`, `src/components/HomeClient.tsx`, `public/video/hero-showcase.mp4`)

## Curated intent

Replace the boxed hero video card and playback control bar on `/` with a pinned scroll-scrubbed hero driven by `Video/Hero/VID_20261126_170210.mp4` (`1280x720`, `4.644s`, copied to `public/video/hero-showcase.mp4`), sized so the entire 16:9 horizontal keychain disassembly sequence displays uncropped across mobile, tablet, and desktop viewports, stays pinned until the video finishes, and pairs with a refined centered editorial bottom caption.

## Acceptance criteria

- `/video/hero-showcase.mp4` (`4.644s`, `1280x720`) displays in full (`object-contain`, zero left/right cropping) so all five disassembled parts remain visible from edge to edge on both mobile and desktop.
- Hero scroll runway scales to video duration (`~68svh/s`, default `320svh`), mapping `0..90%` of scroll to `0..100%` of video duration and holding the finished frame during the final `10%` before releasing to the next section.
- Playback control bar (`Play/Pause`, scrubber controls, stage selector buttons) is removed; a centered editorial stage signature with a non-interactive 3-chapter hairline and fading initial scroll cue replaces the lower caption.
- `prefers-reduced-motion: reduce` collapses the scroll runway to a single viewport with a static hero frame.
- All foreground copy and CTA buttons meet WCAG AA contrast, maintain 44px minimum touch targets, respect `env(safe-area-inset-bottom)`, and preserve visible keyboard focus.

## Outcome

- `public/video/hero-showcase.mp4`: Replaced previous `hero-sequence.mp4` (`10.03s`, `4.3MB`) with `Video/Hero/VID_20261126_170210.mp4` (`4.644s`, `1280x720`, `2.9MB`).
- `src/components/HeroVideoSequence.tsx`: Rebuilt the single `<video>` hero stage with responsive framing: full-width uncropped `aspect-video` (`object-contain`) seamlessly feathered into `#141416` between top copy and bottom signature on mobile/tablet (`< lg`), and full-bleed `object-contain` background on desktop (`lg:`) with contrast-verified top/bottom scrims. Tuned scroll runway (`320svh`, `68svh/s`, `COMPLETION_SCROLL_RATIO = 0.90`) and `ScrollTrigger.config({ ignoreMobileResize: true })` for the `4.644s` video.
- `src/app/globals.css`: Adjusted `.type-hero` clamp to `clamp(1.9375rem, 5.6vw, 4.75rem)` so the full mobile composition (copy + full-width 16:9 video + bottom editorial caption) fits comfortably within a single phone viewport without clipping.
- `src/data/content.ts`: Removed unused `sequencePause` and `sequenceStageLabel` copy keys.
- `src/components/HomeClient.tsx`: Updated hero section comment to match the full-page video structure.

## Verification

- Contrast checks via `antislop-human/contrast-check.py`: on solid `#141416` (mobile) and worst-case desktop scrims (`#565658` top, `#515152` bottom): `#FFFFFF` `7.32:1`–`18.5:1` PASS, `#F5F5F7` `7.28:1`+ PASS, `#E6E6E8` `5.88:1`–`14.7:1` PASS, CTAs `#FFFFFF/#0071E3` `4.70:1` PASS and `#FFFFFF/#4F4F51` `8.17:1` PASS.
- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash scan across `src/` and updated doc: 0 matches.
- Production build (`NEXT_TEST_WASM_DIR=.../swc-wasm-nodejs next build --webpack` in scratch mirror): compiled and prerendered 5/5 static routes (`/`, `/_not-found`, `/contact`, `/products`) with 0 errors, verified prerendered `index.html` references `/video/hero-showcase.mp4` with `object-contain` and `320svh`.

## Limitations

- No headless browser binary is installed in this environment, so live visual framing and mobile touch scrubbing were verified via video frame inspection, viewport height math, production build output, and WCAG contrast checks rather than automated browser screenshots.

## Related documentation

- [2026-11-26: Build Bylianiesa bilingual storefront with MP4 hero scroll sequence](2026-11-26-build-bylianiesa-storefront.md)
- [DESIGN.md](../../../DESIGN.md)
