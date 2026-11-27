# Make Highlights videos full-card to top edge with centered top heading, clickable slot links, non-looping playback, and Slot 3 copy update

> Date: 2026-11-27
> Status: verified
> Change type: ui-update
> Scope: Highlights full-card video overlay, navigation links, non-looping autoplay playback, and Slot 3 copy (`src/components/HighlightsCarousel.tsx`, `src/data/content.ts`, `src/app/globals.css`)

## Curated intent

Extend every Highlights card video all the way to the top edge of the `28px`-radius card with the bold headline centered at the top over the video across all three slots, make each card box clickable to navigate directly to its destination (Slot 1 to Borong Charms, Slot 2 to Manik & DIY, Slot 3 to Hubungi Studio), disable video looping on autoplay, and update Slot 3's headline to "Dapatkan di Bylianiesa." / "Get it at Bylianiesa.".

## Acceptance criteria

- All three Highlights cards render the MP4 video full-bleed across the entire `28px`-radius container (`absolute inset-0 h-full w-full object-cover`) from top edge to bottom edge across mobile (`aspect-square`), tablet (`sm:aspect-[16/11]`), and desktop (`lg:aspect-[2/1]`).
- Bold `type-feature-heading` sits centered at the top (`text-center`) over a luminous translucent white top scrim (`rgba(255,255,255,0.74)` to `rgba(255,255,255,0.58)` to transparent) that keeps worst-case text contrast >= `5.55:1` (WCAG AA) even over dark frames while letting the video run visibly to the top corners.
- Each card surface is a native `<Link>` that navigates without conflicting with horizontal swipe drags:
  - Slot 1 (`hl-charms`): `/products?category=charms`
  - Slot 2 (`hl-clasps`): `/products?category=diy-hardware`
  - Slot 3 (`hl-custom`): `/contact`
- `<video>` elements omit `loop` and play once per section entry or slide transition without auto-restarting after reaching `ended` (explicit manual Play from an ended state replays on demand).
- Slot 3 headline reads `"Dapatkan di Bylianiesa."` (`ms`) / `"Get it at Bylianiesa."` (`en`).

## Outcome

- `src/data/content.ts`:
  - Added `href` and bilingual `linkLabel` to all three `SITE_COPY.highlights.cards` entries (`/products?category=charms`, `/products?category=diy-hardware`, `/contact`).
  - Updated Slot 3 (`hl-custom`) title to `"Dapatkan di Bylianiesa."` (`ms`) and `"Get it at Bylianiesa."` (`en`).
  - Tuned per-slide autoplay `durationMs` (`4000ms` for Slot 1's `3.29s` clip, `8200ms` for Slots 2 and 3's `7.83s` clips) so each non-looping clip finishes cleanly with a brief resting hold before advancing.
- `src/components/HighlightsCarousel.tsx`:
  - Replaced the split top-header + media card layout with a unified clickable `<Link className="highlights-card-link ...">` full-bleed video card across all three slots, keeping `tabIndex={-1}` on clone/inactive slides and preserving horizontal swipe-vs-tap click suppression (`suppressClickRef`).
  - Overlaid the centered bold heading at the top inside an auto-sizing gradient scrim wrapper so contrast holds across 1, 2, or 3 lines and 200% text zoom.
  - Removed the `loop` attribute from `<video>` and guarded `onCanPlay`, `handlePointerDown`, `useEffect` resume, and clone-to-real snap with `!video.ended` so finished clips hold on their final frame without looping; pressing Play explicitly on an ended clip restarts from `0s`.
- `src/app/globals.css`:
  - Added `.highlights-card-link` inset `:focus-visible` ring (`3px solid var(--color-apple-blue)`, `outline-offset: -3px`, `border-radius: 28px`) so focus remains visible inside `clip-path: inset(0 round 28px)`, plus restrained pointer-hover (`scale(1.02)`) and active (`scale(0.992)`) media feedback disabled under `prefers-reduced-motion: reduce`.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash (`U+2014`) scan across `src/` and prerendered HTML: 0 matches.
- WCAG contrast checks via `antislop-human/contrast-check.py` for `#1d1d1f` over white scrim against worst-case `#000000` video pixel: top `0.74` (`#bdbdbd`) = `8.96:1` PASS, bottom-of-text `0.58` (`#949494`) = `5.55:1` PASS, over `#ffffff` = `16.83:1` PASS.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in scratch mirror): compiled cleanly (`66s`), passed TypeScript (`17.4s`), prerendered `5/5` static routes (`/`, `/_not-found`, `/contact`, `/products`); verified prerendered `/` Highlights HTML contains `/products?category=charms`, `/products?category=diy-hardware`, `href="/contact"`, `"Get it at Bylianiesa."`, `highlights-card-link`, `text-center`, `aspect-square`, `sm:aspect-[16/11]`, `lg:aspect-[2/1]`, `rgba(255,255,255,0.74)`, `7` `<video>` elements with `0` `loop` attributes, and compiled CSS includes `highlights-card-link`, `clip-path:inset(0 round 28px)`, and `scale(1.02)`.

## Limitations

- No headless browser or physical mobile device runtime is attached to this terminal environment, so tap-vs-swipe navigation discrimination, visual appearance of the top scrim over live video motion, and non-looping end-frame hold on iOS Safari / Android Chrome were verified via code inspection, contrast calculation, and compiled HTML/CSS output rather than automated browser interaction.

## Related documentation

- [2026-11-27: Replace Highlights card images with scroll-autoplaying full-bleed MP4 videos and add heading spacing](2026-11-27-highlights-scroll-autoplay-fullbleed-videos.md)
- [2026-11-27: Fix Highlights loading bar on Apple/Safari and cross-device swipe resets, plus smooth start-blur text motion](2026-11-27-fix-ios-loading-bar-and-blur-text-motion.md)
- [DESIGN.md](../../../DESIGN.md)
