# Rebuild Bylianiesa logo and icon suite as true vector SVGs and 4x HD supersampled icons

> Date: 2026-11-28
> Status: verified
> Change type: ui-update
> Scope: Vector brand mark & favicon (`public/images/brand/bylianiesa-mark.svg`, `public/icon.svg`, removed raster `public/images/brand/bylianiesa-mark.png`), 4x supersampled HD raster icons (`public/icon-512.png`, `public/icon-192.png`, `public/apple-touch-icon.png`, `public/favicon.ico`), and wiring (`src/components/BylianiesaLogo.tsx`, `src/app/layout.tsx`)

## Curated intent

Replace the raster cutout of `Edit/Logo.png` with a true infinite-resolution cubic Bezier vector SVG logo and vector SVG favicon, and regenerate all raster app icons (`icon-512.png`, `icon-192.png`, `apple-touch-icon.png`, `favicon.ico`) directly from the 4x supersampled (`2048x2048`) vector master for crisp HD clarity with zero halo, noise, or upscaling softness.

## Outcome

- **Pure cubic Bezier vector brand mark (`public/images/brand/bylianiesa-mark.svg`, `3,934 B`)**:
  - Hand-aligned all 7 calligraphic paths (upper `B` stem/bowl, lower `B` stem/bowl, diagonal sweeping ribbon, right arched flourish, hollow upper butterfly wing, lower butterfly winglet, and 4-point star) directly over a `600x440` coordinate grid of `Edit/Logo.png` with sub-pixel verification across three visual overlay passes (`v1` to `v3`).
  - Applied high-contrast burnished rose-gold SVG `<linearGradient>` fills (`#4F1C0A` to `#F6D4C3`) inside a tight `viewBox="22 18 558 390"`, preserving every crisp air-gap and sharp serif/wing tip without raster grain or cream halo.
  - Updated `src/components/BylianiesaLogo.tsx` to render `/images/brand/bylianiesa-mark.svg` at exact matching aspect dimensions (`36x25` compact in header, `46x32` in footer) and removed the superseded raster `public/images/brand/bylianiesa-mark.png`.
- **True vector SVG favicon & 4x supersampled HD icon suite**:
  - Created `public/icon.svg` (`5,046 B`, `512x512` viewBox) pairing the blush-pink gradient squircle (`#FCD7D1` -> `#EEADA6`), fine metallic gold rim (`stroke-width="8.5"`), luminous inner highlight bevel, and centered vector rose-gold butterfly `B`.
  - Rendered `public/icon-512.png` (`512x512`, `100,897 B`), `public/icon-192.png` (`192x192`, `25,008 B`), `public/favicon.ico` (`16x16` + `32x32` + `48x48`, `7,281 B`), and full-bleed opaque `public/apple-touch-icon.png` (`180x180`, `14,680 B`) directly from the `2048x2048` 4x vector master via Lanczos downsampling.
  - Wired `/icon.svg`, `/favicon.ico` (`16x16 32x32 48x48`), `/icon-192.png`, and `/apple-touch-icon.png` in `src/app/layout.tsx`.

## Verification

- Visual inspection of `v3` vector alignment overlay against `Edit/Logo.png` and HD multi-size preview sheets on `#ffffff` and `#f5f5f7`: confirmed sub-pixel curve alignment, clean air-gaps, razor-sharp serifs/star points, unbroken metallic gold rim, and crisp legibility at `32px` favicon and `36x25` header sizes.
- XML well-formedness validation of `public/images/brand/bylianiesa-mark.svg` and `public/icon.svg`, `npm run typecheck`, static checks (`0` em dashes, `0` stale `.png` mark references), production `next build --webpack` (`7/7` static routes), and live `next start` HTTP/HTML assertions across all routes and vector/HD icon assets (all HTTP `200`, `0` server errors).

## Limitations

- Live rendering in desktop/mobile Safari and Chrome after deployment should be spot-checked with a hard refresh so cached browser favicons update to the new `/icon.svg` and `favicon.ico`.

## Related documentation

- [2026-11-28: Replace brand logo and icons from Edit/Logo.png and apply antislop + DESIGN.md refinements](2026-11-28-replace-logo-from-edit-and-apply-antislop-design-refinements.md)
- [DESIGN.md](../../../DESIGN.md)
