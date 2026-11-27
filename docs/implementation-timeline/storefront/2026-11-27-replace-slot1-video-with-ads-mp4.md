# Replace Highlights Slot 1 video with Edit/ads.mp4

> Date: 2026-11-27
> Status: verified
> Change type: asset-update
> Scope: Highlights Slot 1 video, poster, and slide duration (`public/video/highlight-charms.mp4`, `public/images/highlights/highlight-charms-poster.jpg`, `src/data/content.ts`)

## Curated intent

Replace the Highlights Slot 1 (`hl-charms`) video with `Edit/ads.mp4`, optimize it for faststart web playback, refresh its matching poster frame, and extend Slot 1's autoplay duration to match the full `7.83s` clip length.

## Outcome

- `public/video/highlight-charms.mp4`: Transcoded `Edit/ads.mp4` (`7.1 MB`, `1920x1080`) into `1280x720` H.264 Main L4.0 `yuv420p` (`3.2 MB`, `7.83s`), stripped unused audio (`-an`), and moved `moov` atom to front (`['ftyp', 'moov', 'free', 'mdat']`).
- `public/images/highlights/highlight-charms-poster.jpg`: Extracted a crisp `2.0s` frame (`133 KB`) from the new clip showing the full sparkling pastel charms composition.
- `src/data/content.ts`: Added `?v=2` cache-busting query string on Slot 1 `video` and `poster` URLs and updated `durationMs` from `4500` to `8400` so the full non-looping clip finishes cleanly before advancing to Slot 2.

## Verification

- `ffprobe` & MP4 atom inspection: confirmed `1280x720`, H.264 Main `yuv420p`, `7.83s`, `0` audio tracks, `['ftyp', 'moov', 'free', 'mdat']`.
- `npm run typecheck`: passed with 0 errors.
- Production build (`next build --webpack`, `5/5` routes): compiled cleanly (`37.8s`), passed TypeScript (`10.8s`), and verified prerendered `/` HTML references `/video/highlight-charms.mp4?v=2` and `/images/highlights/highlight-charms-poster.jpg?v=2` with `0` em dashes.

## Limitations

- Live mobile playback of the updated `3.2 MB` Slot 1 clip requires on-device preview verification after deployment.

## Related documentation

- [2026-11-27: Remove Highlights bottom pill and rebuild editorial story section for TikTok Studio and TikTok Live](2026-11-27-remove-highlights-pill-and-add-tiktok-live-section.md)
- [2026-11-27: Eliminate Slot 3 to Slot 1 video flicker with zero-teleport circular stage and hide visible phone number](2026-11-27-fix-slot3-to-slot1-flicker-and-hide-phone-number.md)
