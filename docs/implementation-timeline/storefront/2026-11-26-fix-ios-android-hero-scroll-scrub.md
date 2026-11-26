# Fix iOS Safari hero scroll/autoplay failure and Android scroll-scrub stutter

> Date: 2026-11-26
> Status: verified
> Change type: bugfix
> Scope: Hero media container and scroll-scrubbing pipeline (`public/video/hero-showcase.mp4`, `src/lib/mp4Demuxer.ts`, `src/components/HeroVideoSequence.tsx`, `src/components/SmoothScrollProvider.tsx`)

## Root cause

1. **Non-faststart MP4 and sparse keyframes**: `public/video/hero-showcase.mp4` placed `moov` at the end of the 1.9MB file (`ftyp -> mdat -> moov`) with only 3 keyframes across 72 frames (`[0, 24, 48]`, 1 keyframe per second). On iOS Safari fresh opens and refreshes, `<video>` deferred metadata and frame buffering; on Android, every `video.currentTime` seek between keyframes forced MediaCodec to re-decode up to 23 inter-frames synchronously, causing visible stutter.
2. **iOS `touchstart` play-priming triggered uncontrolled autoplay and stalled seeks**: `HeroVideoSequence.tsx` previously called `video.play()` on first `touchstart` without an active `play` guard, causing Safari to auto-play the video while the `renderLoop` let `smoothedVideoProgress` converge before `readyState >= 1`, skipping subsequent seeks.
3. **Mobile touch scroll contention and cached trigger offsets**: Running Lenis's JS ticker alongside mobile touch scroll and relying on cached GSAP `ScrollTrigger` geometry added main-thread overhead on Android and could desync after refresh or mobile URL-bar resizing.

## Repair

- `public/video/hero-showcase.mp4`: Relocated `moov` before `mdat` (`ftyp -> moov -> mdat`) and updated all 6 `co64` 64-bit chunk offsets by `+2157` bytes so headers load in the first packet.
- `src/lib/mp4Demuxer.ts`: Added a zero-dependency ISO BMFF demuxer supporting `avc1`/`avc3`, `avcC`, `stts`, optional `ctts`, `stss`, `stsz`, `stsc`, `stco`, and `co64`.
- `src/components/HeroVideoSequence.tsx`:
  - Replaced `<video>` scrubbing on WebCodecs-capable browsers (iOS Safari 16.4+, macOS Safari 16.4+, Android Chrome 94+, Desktop Chrome/Edge/Firefox) with `fetch("/video/hero-showcase.mp4?v=2")` -> `demuxMp4VideoTrack` -> hardware `VideoDecoder` -> bounded-resolution `ImageBitmap` frame cache drawn to `<canvas>` with `object-contain` centering.
  - Added immediate `frame.close()` and `decodeQueueSize >= 10` backpressure for Android MediaCodec stability, mobile target scaling (`720x405` / `640x360`), `pagehide` / unmount bitmap cleanup, `pageshow` bfcache reload recovery, and 1-frame decode under `prefers-reduced-motion: reduce`.
  - Replaced `ScrollTrigger` hero tracking with live `track.getBoundingClientRect()` inside `requestAnimationFrame` plus frame-rate-independent exponential smoothing (`1 - Math.exp(-16 * dt)`) and immediate initial snap for mid-page refresh restoration.
  - Retained a guarded `<video>` fallback (with an explicit `play` event guard preventing autoplay and `lastSeekedVideoTime` tracking) for browsers without `VideoDecoder`.
- `src/components/SmoothScrollProvider.tsx`: Disabled Lenis on coarse-pointer touch devices (`(pointer: coarse)`) so iOS and Android use pure native compositor touch momentum.

## Verification

- Faststart MP4 + demuxer test (`node` against `public/video/hero-showcase.mp4`): verified `ftyp,moov,mdat` layout, `avc1.4d001f`, `1280x720`, `3s`, `72` samples, keyframes `[0, 24, 48]`, and exact 4-byte AVCC NAL boundaries for all 72 samples.
- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash scan across `src/`: 0 matches.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in `/data` scratch mirror): compiled and prerendered 5/5 static routes (`/`, `/_not-found`, `/contact`, `/products`) with `<canvas>` and `260svh` verified in prerendered `index.html`.

## Limitations

- Live iOS Safari (iPhone/iPad) and Android hardware verification requires testing on physical devices after pushing and deploying; this environment has no headless or physical mobile browser harness.

## Related documentation

- [2026-11-26: Update hero video and copy, and fix full-site antislop + DESIGN.md audit findings](2026-11-26-hero-update-and-fullsite-audit.md)
- [2026-11-26: Convert hero to full-page scroll-scrubbed background video without control bar](2026-11-26-fullpage-scroll-hero-video.md)
