# Upgrade Highlights carousel to full-card swipe track, Apple loading fill, and 10s idle auto-resume

> Date: 2026-11-26
> Status: verified
> Change type: ui-update
> Scope: Full-card horizontal sliding Highlights track, pointer/touch swipe and trackpad wheel motion, Apple-style rounded loading progress pill, removal of left/right arrow buttons, and 10-second inactivity auto-resume (`src/components/HighlightsCarousel.tsx`, `src/app/globals.css`, `src/data/content.ts`)

## Curated intent

Upgrade the homepage Highlights carousel so the entire white 28px-radius card moves smoothly left and right across a continuous horizontal track, remove the previous/next arrow buttons from the bottom control bar, upgrade the active pagination indicator to a true rounded-cap Apple-style loading fill bar, and pause autoplay when the user slides horizontally while automatically resuming after 10 seconds with no motion detected.

## Acceptance criteria

- Left and right arrow buttons (`<` and `>`) are removed from the Highlights carousel control bar, leaving a centered, height-matched (`48px`) translucent pagination pill and Play/Pause toggle (`48x48px`).
- Every highlight card renders as a complete `rounded-[28px] bg-gallery-white` card inside an infinite-looping horizontal track (`CLONE_COUNT = 2`, 7 rendered slides with 3 real tabpanels and 6 `inert` non-active/clone slides) so the entire card border moves smoothly left and right on swipe, trackpad wheel, tab click, or 5-second auto-advance, with live 1:1 pointer tracking, card depth/opacity interpolation, and subtle inner media parallax.
- Active indicator expands smoothly (`8px` dot to `48px` capsule over `420ms`) and fills progressively left-to-right over `5000ms` via GPU-composited `translate3d` inside an `overflow-hidden rounded-full` track (`#76767b` track, `#1d1d1f` fill) so rounded leading and trailing caps remain undistorted.
- Swiping or horizontally sliding the card pauses autoplay (`pauseMode = "idle-wait"`, switching the Play/Pause button to Play) and schedules automatic resumption after `10000ms` (`IDLE_RESUME_MS`) without detected carousel motion; pressing Pause manually keeps autoplay paused until Play is pressed, and `prefers-reduced-motion: reduce` keeps autoplay paused without auto-resuming.

## Outcome

- `src/components/HighlightsCarousel.tsx`: Replaced single stationary card container with a full-bleed `highlights-viewport` and cloned-bookend horizontal `highlights-track`; implemented directional-lock Pointer Events drag (`touch-pan-y`, velocity flick detection, live card scale/opacity depth, click suppression after drag, and horizontal wheel handling); removed prev/next arrow buttons; centered height-matched (`h-12`) pagination pill and Play/Pause control; switched progress bar from `scaleX` to `translate3d` rounded-cap loading fill synchronized with `useIsomorphicLayoutEffect` and `requestAnimationFrame`; added `pauseMode` (`"playing" | "idle-wait" | "manual"`) with `10000ms` idle auto-resume.
- `src/app/globals.css`: Replaced `.highlight-panel-enter` with container-query-sized `.highlights-viewport` (`100cqi`), `.highlights-track` (`640ms cubic-bezier(0.22, 1, 0.36, 1)`), `.highlights-slide` active/adjacent scale and opacity states, `.highlights-media` proportional parallax (`±1.8%` with `scale(1.05)`), and reduced-motion overrides.
- `src/data/content.ts`: Removed unused `prevLabel` and `nextLabel` entries from `SITE_COPY.highlights`.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash (`U+2014`) scan across `src/` and prerendered HTML: 0 matches.
- WCAG contrast verification via `antislop-human/contrast-check.py`:
  - Inactive dot `#626266` on `#dedee2` pill: `4.53:1` (PASS).
  - Active capsule track `#76767b` on `#dedee2` pill: `3.37:1` (non-text >= 3.0:1 PASS).
  - Active loading fill `#1d1d1f` on `#76767b` track: `3.72:1` (non-text >= 3.0:1 PASS) and on `#dedee2` pill: `12.54:1` (AAA PASS).
  - Play/Pause icon `#1d1d1f` on `#dedee2` (`12.54:1`) and hover `#d2d2d7` (`11.17:1`), card kicker `#b64400` on `#ffffff` (`5.50:1`), card body `#707070` on `#ffffff` (`4.95:1`), CTA `#ffffff` on `#0071e3` (`4.70:1`): all PASS.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in scratch mirror): compiled cleanly (`41s`), passed TypeScript (`13.0s`), and statically prerendered `5/5` routes (`/`, `/_not-found`, `/contact`, `/products`) with 0 errors; prerendered `/` HTML verified `highlights-viewport`, `highlights-track`, 7 rendered slides (3 real `role="tabpanel"` slides, 6 `inert` slides), prev/next buttons absent, Pause control present, `#76767b` / `#626266` pill styling, and explicit `1200x896` image dimensions.

## Limitations

- No headless browser binary is installed in this environment, so live touch swipe physics, trackpad wheel inertia, 10-second idle auto-resume timing, and visual animation smoothness were verified through production build prerendering, contrast calculations, and static code review rather than automated browser interaction.

## Related documentation

- [2026-11-26: Refine header bar, add 5s carousel autoplay progress, and add subtle hero studio color washes](2026-11-26-header-carousel-hero-atmosphere.md)
- [DESIGN.md](../../../DESIGN.md)
