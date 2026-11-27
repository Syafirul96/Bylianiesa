# Replace Highlights card images with scroll-autoplaying full-bleed MP4 videos and add heading spacing

> Date: 2026-11-27
> Status: verified
> Change type: ui-update
> Scope: Highlights carousel cards (`src/components/HighlightsCarousel.tsx`, `src/data/content.ts`, `src/app/globals.css`), optimized faststart MP4 assets (`public/video/highlight-*.mp4`), and matching poster frames (`public/images/highlights/highlight-*-poster.jpg`)

## Curated intent

Increase vertical breathing room below the bold headline in every Highlights card, replace the three static Highlights card images with the three supplied MP4 showcase videos (matched slot-for-slot across all three cards), fill each card's media area edge-to-edge cleanly inside the rounded white card, and autoplay the active slot's video automatically when the user scrolls into the Highlights section.

## Acceptance criteria

- Additional bottom spacing below the bold `type-feature-heading` across mobile, tablet, and desktop (`pb-11`, `sm:pb-12`, `lg:pb-16`) before the media region begins.
- All three Highlights slots use web-optimized H.264 MP4 clips (`moov`-first `faststart`, `1280x720`, `yuv420p`, audio stripped) paired with matching poster frames:
  - Slot 1 (`hl-charms`): `/video/highlight-charms.mp4` (`Edit/1.mp4`)
  - Slot 2 (`hl-clasps`): `/video/highlight-clasps.mp4` (`Edit/2.mp4`)
  - Slot 3 (`hl-custom`): `/video/highlight-custom.mp4` (`Edit/3.mp4`)
- Media fills the white card's media area edge-to-edge (no inner `px-4 pb-4` / `lg:p-6` padding or nested `rounded-[20px]` box), clipped cleanly to the card's `28px` corners across browsers including Safari (`clip-path: inset(0 round 28px)` + `isolation: isolate`).
- Active slot video automatically plays when the Highlights section enters the viewport (`IntersectionObserver`), restarts cleanly on fresh section entry or real slide change, transfers `currentTime` seamlessly across infinite-loop clone snaps, pauses offscreen / when tab is hidden / when manually paused or under `prefers-reduced-motion: reduce`, and falls back to its poster `<img>` on video error.

## Outcome

- Transcoded `Edit/1.mp4`, `Edit/2.mp4`, and `Edit/3.mp4` into faststart silent 720p H.264 MP4s (`1.29 MB`, `1.80 MB`, `812 KB`, reducing total payload from `12.63 MB` to `3.90 MB`) and extracted matching poster JPG frames into `public/images/highlights/`.
- `src/data/content.ts`: Replaced static `image` / `imageAlt` fields on `SITE_COPY.highlights.cards` with `video`, `poster`, `durationMs` (`5000ms` for Slot 1, `8000ms` for Slots 2 and 3 to match the `7.83s` clip durations), and accurate bilingual `mediaAlt` labels; updated Play/Pause accessible labels to reference both video and automatic slides.
- `src/components/HighlightsCarousel.tsx`:
  - Changed each slide wrapper to `flex h-full flex-col lg:grid lg:grid-cols-12 lg:items-stretch` with increased heading spacing (`pb-11 pt-8`, `sm:pb-12 sm:pt-10`, `lg:pb-16 lg:pt-12`) and a full-bleed `highlights-media-frame` (`aspect-[4/3]` mobile, `sm:aspect-[16/10]` tablet, `lg:h-full lg:min-h-[430px]` desktop) using `grow` so shorter-title slides never leave a bottom white strip.
  - Added `<video>` playback orchestration tied to `IntersectionObserver` (`isInView`), tab visibility (`isTabHidden`), `pauseMode`, and `prefers-reduced-motion`, enforcing `muted`/`playsInline`/`webkit-playsinline` attributes in DOM, synchronous play/pause calls inside Play/Pause and tab-select user gestures (for mobile Low Power Mode resilience), `onCanPlay` autoplay catch-up, seamless clone-to-real `currentTime` transfer, `pointer-events-none` on media so horizontal touch swipes remain unobstructed, and per-card `onError` poster `<img>` fallback.
  - Updated the rAF loading-pill clock to read each active slide's `durationMs`.
- `src/app/globals.css`: Added `isolation: isolate; clip-path: inset(0 round 28px);` on `.highlights-slide` and `isolation: isolate;` on `.highlights-media-frame` to prevent Safari rounded-corner clipping leaks during accelerated video parallax transforms.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash (`U+2014`) scan across `src/` and prerendered HTML: 0 matches.
- WCAG contrast checks via `antislop-human/contrast-check.py`: bold heading `#1d1d1f` on `#ffffff` (`16.83:1` PASS), section link `#0066cc` on `#f5f5f7` (`5.11:1` PASS), section heading `#1d1d1f` on `#f5f5f7` (`15.46:1` PASS), active pill track `#76767b` on `#dedee2` (`3.37:1` non-text PASS), fill `#1d1d1f` on `#76767b` (`3.72:1` non-text PASS), fill/icon `#1d1d1f` on `#dedee2` (`12.54:1` PASS), inactive dot `#626266` on `#dedee2` (`4.53:1` PASS).
- Asset checks (`ffprobe` + MP4 box inspection): all three MP4s verified `1280x720`, H.264 Main `yuv420p`, zero audio streams, `['ftyp', 'moov', 'free', 'mdat']` faststart layout, with matching posters visually inspected.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in scratch mirror): compiled cleanly (`46s`), passed TypeScript (`12.1s`), prerendered `5/5` static routes (`/`, `/_not-found`, `/contact`, `/products`); verified prerendered `/` HTML and compiled CSS contain all three MP4/poster paths, `pb-11`, `sm:pb-12`, `lg:pb-16`, `highlights-media-frame`, `clip-path:inset(0 round 28px)`, `playsinline`, `width="1280"`, `height="720"`, `loop`, and `pointer-events-none`, with static `charms-pack.jpg` removed from the Highlights section.

## Limitations

- No headless browser or physical mobile device runtime is attached to this terminal environment, so live scroll-triggered autoplay, touch-swipe feel over full-bleed `<video>`, and iOS Safari corner clipping were verified through compiled HTML/CSS inspection, MP4 codec/faststart validation, contrast calculation, and code-level interaction review rather than automated browser click-through.

## Related documentation

- [2026-11-27: Fix Highlights loading bar on Apple/Safari and cross-device swipe resets, plus smooth start-blur text motion](2026-11-27-fix-ios-loading-bar-and-blur-text-motion.md)
- [2026-11-27: Layer hero MP4 behind foreground copy and simplify Highlights cards with kinetic bold text](2026-11-27-hero-background-layer-and-highlights-kinetic-cards.md)
- [DESIGN.md](../../../DESIGN.md)
