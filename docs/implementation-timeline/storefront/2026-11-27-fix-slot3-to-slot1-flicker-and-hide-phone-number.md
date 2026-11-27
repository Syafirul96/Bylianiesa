# Eliminate Slot 3 to Slot 1 video flicker with zero-teleport circular stage and hide visible phone number

> Date: 2026-11-27
> Status: verified
> Change type: bugfix
> Scope: Highlights circular stage architecture (`src/components/HighlightsCarousel.tsx`, `src/app/globals.css`), exact Frame 0 posters (`public/images/highlights/highlight-charms-poster.jpg`, `public/images/highlights/highlight-clasps-poster.jpg`), and WhatsApp contact text cleanup (`src/data/content.ts`)

## Curated intent

Fix the video flicker occurring specifically when the Highlights carousel transitions from Slot 3 to Slot 1 while keeping the exact card concept smooth and clean, and hide the displayed phone number across the site while preserving working "WhatsApp" links.

## Root cause

- **Active-card DOM teleport on Slot 3 -> Slot 1 wrap:** The previous linear track slid from real Slot 3 (`trackPos = 4`) onto a poster-only tail clone of Slot 1 (`trackPos = 5`), then at `transitionend` (`640ms`) snapped the entire track `-3 * cardWidth` (`~1,100px`) back to real Slot 1 (`trackPos = 2`) with track-wide `data-instant="true"`. Because real Slot 1 had been multiple viewports offscreen, mobile browsers had evicted its GPU compositor tile and hardware video surface; teleporting it into center while simultaneously starting `<video>` playback and cutting off mid-blur `.highlight-word` transitions produced a visible 1-to-3 frame flick right at the end of the Slot 3 -> Slot 1 transition.
- **Poster offset & pre-paint reveal:** Posters for Slots 1 and 2 had been sampled at `0.1s` (frame 3) instead of frame `0`, and revealing `<video>` on `onPlaying` could occasionally precede the first presented video frame.

## Outcome

- `src/components/HighlightsCarousel.tsx` & `src/app/globals.css`:
  - Replaced the linear cloning track (`.highlights-track`) with a circular 3-card stage (`.highlights-stage`) positioning the 3 real `<video>` cards directly around center (`--slot-offset` in `{-1, 0, +1}`, briefly `-2`/`+2` while exiting off-screen) plus 2 lightweight poster-only far-edge peeks (`ghostLeft` / `ghostRight`) during glides and drags.
  - Because every card transition (`1->2`, `2->3`, `3->1`, and reverse) glides an adjacent GPU-resident real card (`+1 -> 0` or `-1 -> 0`) straight into center, **the active center card and its `<video>` never teleport DOM positions or lose their GPU layer**. Only the single offscreen card at `-2`/`+2` silently resets with per-card `data-instant="true"` after `640ms`, leaving the active center card's video and kinetic words completely undisturbed.
  - Used `requestVideoFrameCallback` (with `readyState >= 2` fallback) before fading `<video>` to `opacity-100` over its persistent poster `<img>`, tuned kinetic word timing (`620ms` transform, `28ms` stagger) to settle cleanly with the `640ms` glide, and softened inactive cards' destination pills (`opacity: 0`) so only the active card displays its bottom pill cleanly.
  - Updated `@media (prefers-reduced-motion: reduce)` to keep horizontal `--slot-offset` positioning intact via `--slot-scale: 1` instead of `transform: none`.
- `public/images/highlights/highlight-charms-poster.jpg` & `highlight-clasps-poster.jpg`:
  - Re-extracted exact frame `0` (`select=eq(n,0)`) from the optimized MP4s so the initial poster matches `<video>` frame `0` pixel-for-pixel.
- `src/data/content.ts`:
  - Removed `WHATSAPP_DISPLAY` (`+60 11-5444 4138`) from all visible copy in footer (`footer.whatsappNote` -> `"WhatsApp"`), Contact channel card (`channels[1].value` -> `"WhatsApp"`), and Contact inquiry success copy, while keeping `WHATSAPP_URL` (`https://wa.me/601154444138`) active in clickable `href` links.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Source & rendered HTML scans across `/`, `/contact`, and `/products`: `0` em dashes (`U+2014`) and `0` visible occurrences of `+60`, `11-5444`, `5444 4138`, or `601154444138` outside `https://wa.me/...` `href` attributes, with `"WhatsApp"` text and working WhatsApp links intact.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in scratch mirror): compiled cleanly (`72s`), passed TypeScript (`20.5s`), prerendered `5/5` static routes; verified `/` Highlights HTML uses `.highlights-stage`, contains strictly `3` non-looping `<video>` elements and all 3 slot routes/copy, and compiled CSS includes `--slot-offset` / `--slot-scale` with `.highlights-track` fully removed.

## Limitations

- No physical mobile device or headless browser is attached to this terminal environment, so Slot 3 -> Slot 1 frame smoothness and `requestVideoFrameCallback` reveal on real iOS Safari / Android Chrome GPUs require on-device verification after deployment.

## Related documentation

- [2026-11-27: Fix Highlights slide-switch video glitches and elevate card height with premium gallery finish](2026-11-27-fix-highlights-video-glitch-and-premium-frame.md)
- [2026-11-27: Make Highlights videos full-card to top edge with centered top heading, clickable slot links, non-looping playback, and Slot 3 copy update](2026-11-27-highlights-full-card-video-links-and-no-loop.md)
- [DESIGN.md](../../../DESIGN.md)
