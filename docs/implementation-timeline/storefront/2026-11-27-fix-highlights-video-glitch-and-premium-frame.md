# Fix Highlights slide-switch video glitches and elevate card height with premium gallery finish

> Date: 2026-11-27
> Status: verified
> Change type: bugfix
> Scope: Highlights carousel video decoder lifecycle, transition architecture, and visual framing (`src/components/HighlightsCarousel.tsx`, `src/app/globals.css`, `src/data/content.ts`)

## Curated intent

Eliminate intermittent video glitches and visual flashes when switching between Highlights slots, increase the card frame height for stronger visual presence across breakpoints, and refine the card's gallery aesthetics and clickable affordance while staying true to `DESIGN.md`.

## Root cause

Tracing `src/components/HighlightsCarousel.tsx` and `src/app/globals.css` exposed five interacting causes behind slide-switch video glitches on mobile and desktop browsers:

1. **Decoder pool contention and clone-wrap mid-video seek:** Rendering `<video>` on all 7 slides (3 real + 4 infinite-loop clones) competed for limited mobile hardware H.264 decoders (`MediaCodec` / `VideoToolbox`), and wrapping across a clone (`Slot 3 -> Slot 1` or `Slot 1 -> Slot 3`) copied `prevVideo.currentTime` into the real `<video>` mid-playback, forcing an asynchronous keyframe seek stutter at `transitionend`.
2. **Immediate rewind of outgoing slides mid-glide:** Resetting `video.currentTime = 0` at `t = 0ms` of a slide change snapped the outgoing slide visually back to frame 0 while it was still sliding across the viewport for `640ms`.
3. **Competing GPU layer compositing on `<video>`:** Combining `clip-path: inset(0 round 28px)` on `.highlights-slide` with animated slide `scale()`/`opacity` AND a separate `translate3d(±1.8%, 0, 0) scale(1.05)` transform directly on `<video>` caused GPU texture tearing and transient surface dropouts during slide glides.
4. **Duplicate play/seek race on tab clicks:** `selectSlide` invoked `playVideoSafely(..., true)` synchronously and was immediately followed by `useEffect` calling `playVideoSafely(..., true)` again on the next render.
5. **Unbacked video surface during seeks:** Without a persistent poster `<img>` layer beneath `<video>` controlled by frame-ready opacity, a 1-to-2 frame clear during seek could briefly expose an empty surface.

## Outcome

- `src/components/HighlightsCarousel.tsx`:
  - Reduced DOM `<video>` elements from `7` to strictly `3` (real slides only, indexed by `realIndex`); every slide (including all 4 clones) renders a persistent Frame 0 poster `<img>` base layer (`z-0`), while real `<video>` elements sit at `z-[1]` and crossfade cleanly via `visibleVideos` (`opacity-0` to `opacity-100` on `onPlaying` / `onSeeked`) so black or seek-flash frames cannot surface.
  - Replaced immediate outgoing `currentTime = 0` seeks with a post-transition timer (`SLIDE_TRANSITION_MS + 140ms`): outgoing slides pause cleanly on their visible frame while gliding off-screen, then fade back to their poster and silently rewind to `0s` off-center so the next entry starts instantly from Frame 0 with zero seek.
  - Added `pendingStartRealRef` so infinite-wrap transitions pause cleanly on the poster clone during the `640ms` glide and start playing smoothly from `0s` the instant `snapCloneToReal()` lands on the real slide (even after rapid back-and-forth swipes). Removed duplicate `playVideoSafely` from `selectSlide`.
  - Elevated card frame proportions to `aspect-[4/5] min-h-[440px]` (mobile), `sm:aspect-[4/3] sm:min-h-[500px]` (tablet), and `lg:aspect-[16/9] lg:min-h-[560px] lg:max-h-[620px]` (desktop).
  - Refined aesthetics with a silky 5-stop gallery top veil (`rgba(255,255,255,0.84)` -> `0.68` -> `0.56` -> `0.16` -> `0`), `text-balance` centered typography, optical outer + inner specular hairlines (`ring-1 ring-black/[0.08]` + `ring-inset ring-white/45`), subtle bottom atmospheric depth, and a centered frosted gallery destination pill (`Charms & Bulk`, `Beads & DIY`, `Contact Studio`) with a fine hairline chevron cue.
- `src/app/globals.css`:
  - Replaced `clip-path: inset(0 round 28px)` and animated `<video>` parallax transforms with hardware-friendly `border-radius: 28px; overflow: hidden; contain: paint;`, GPU-isolated `.highlights-media-frame`, smooth `240ms` `.highlights-video-layer` opacity transitions, gentler inactive card scale/opacity (`0.972` / `0.78`), and subtle desktop hover/active transitions on `.highlights-card-pill` and `.highlights-card-chevron` (suppressed under `prefers-reduced-motion: reduce`).
- `src/data/content.ts`:
  - Concise destination pill labels (`Charms & Borong` / `Charms & Bulk`, `Manik & DIY` / `Beads & DIY`, `Hubungi Studio` / `Contact Studio`) and wrap-safe slide durations (`4500ms`, `8400ms`, `8400ms`).

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash (`U+2014`) scan across `src/` and prerendered HTML: 0 matches.
- WCAG contrast checks via `antislop-human/contrast-check.py` (worst-case over `#000000`): frosted destination pill (`0.88` -> `#e0e0e0`) = `12.75:1` PASS, top veil (`0.82` -> `#d1d1d1`) = `11.02:1` PASS, bottom-of-text veil (`0.56` -> `#8f8f8f`) = `5.20:1` PASS.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in scratch mirror): compiled cleanly (`49s`), passed TypeScript (`17.1s`), prerendered `5/5` static routes (`/`, `/_not-found`, `/contact`, `/products`); verified prerendered `/` Highlights HTML contains strictly `3` `<video>` elements with `0` `loop` attributes, all 3 destination routes and pill labels, `aspect-[4/5]`, `min-h-[440px]`, `sm:aspect-[4/3]`, `lg:aspect-[16/9]`, `highlights-card-pill`, `highlights-video-layer`, `text-balance`, `ring-white/45`, and compiled CSS contains `contain:paint` with old `clip-path:inset(0 round 28px)` removed.

## Limitations

- No physical mobile device or headless browser is attached to this terminal environment; slide-switch glitch elimination, 4:5 mobile crop feel, and hover/tap affordance were verified via root-cause engine analysis, ffmpeg mobile crop inspection, contrast checks, and production HTML/CSS verification and require live phone verification after deployment.

## Related documentation

- [2026-11-27: Make Highlights videos full-card to top edge with centered top heading, clickable slot links, non-looping playback, and Slot 3 copy update](2026-11-27-highlights-full-card-video-links-and-no-loop.md)
- [2026-11-27: Replace Highlights card images with scroll-autoplaying full-bleed MP4 videos and add heading spacing](2026-11-27-highlights-scroll-autoplay-fullbleed-videos.md)
- [DESIGN.md](../../../DESIGN.md)
