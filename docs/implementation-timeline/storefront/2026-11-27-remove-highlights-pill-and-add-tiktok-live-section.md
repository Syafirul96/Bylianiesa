# Remove Highlights bottom pill and rebuild editorial story section for TikTok Studio and TikTok Live

> Date: 2026-11-27
> Status: verified
> Change type: ui-update
> Scope: Highlights card cleanup (`src/components/HighlightsCarousel.tsx`, `src/app/globals.css`), Home TikTok Studio & Live showcase (`src/components/HomeClient.tsx`, `src/data/content.ts`), and generated studio photography (`public/images/products/tiktok-live-studio.jpg`)

## Curated intent

Remove the floating white destination pill and bottom shadow overlay from all Highlights video cards while keeping each card clickable, and replace the Home page's "Built for the Craft Bench" editorial section with a dedicated TikTok Studio & Live shopping invitation featuring a newly generated minimalist white studio photograph of a TikTok Live craft desk setup.

## Outcome

- `src/components/HighlightsCarousel.tsx` & `src/app/globals.css`:
  - Removed the bottom floating pill (`.highlights-card-pill`), chevron icon, and bottom shadow veil from every Highlights video card so the full-bleed `4:5` / `4:3` / `16:9` MP4 plays unobstructed to the bottom corners.
  - Preserved `<Link href={card.href}>` clickability and screen-reader destination cue (`sr-only`), and replaced pill hover rules with a clean outer hairline emphasis on desktop hover and subtle active press feedback (`opacity: 0.94`).
- `public/images/products/tiktok-live-studio.jpg`:
  - Generated a `1376x768` (`533 KB`) bright Apple-gallery editorial photograph of a white craft studio desk with a smartphone on a brushed-silver tabletop stand and white ring light showing a text-free live camera view above clear acrylic trays of pastel resin charms, 5-color matte pastel lobster clasps, pastel beads, fine silver chains, and two finished beaded keychains.
- `src/data/content.ts` & `src/components/HomeClient.tsx`:
  - Replaced `SITE_COPY.story` ("Built for the Craft Bench") with bilingual TikTok Studio & Live copy inviting visitors to visit TikTok Studio and join TikTok Live sessions to pick items live on camera at lower live prices (with zero fabricated percentages, schedules, or viewer counts).
  - Wired the primary Pricing Blue CTA button (`"Visit TikTok Studio"` / `"Lawat TikTok Studio"`) directly to `TIKTOK_URL` (`https://www.tiktok.com/@ewanano_`) alongside a secondary `"Browse product catalog"` / `"Lihat katalog produk"` link to `/products`, paired with `/images/products/tiktok-live-studio.jpg` inside the `28px`-radius hairline-framed editorial stage.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- WCAG contrast checks via `antislop-human/contrast-check.py`: `#ffffff` on `#0071e3` (`4.70:1` PASS), `#0066cc` on `#ffffff` (`5.57:1` PASS), `#1d1d1f` on `#ffffff` (`16.83:1` PASS), `#707070` on `#ffffff` (`4.95:1` PASS).
- Visual inspection of `public/images/products/tiktok-live-studio.jpg`: verified crisp 16:9 (`1376x768`) studio composition with zero garbled text, watermarks, or off-brand neon styling.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in scratch mirror): compiled cleanly (`46s`), passed TypeScript (`14.8s`), prerendered `5/5` static routes; verified `/` HTML and CSS have `0` em dashes, `0` remaining `.highlights-card-pill` / `.highlights-card-chevron` markup or rules, and include `"Join our TikTok Live for lower studio prices."`, `"Visit TikTok Studio"`, `https://www.tiktok.com/@ewanano_`, and `/images/products/tiktok-live-studio.jpg` (`width="1376"` `height="768"`).

## Limitations

- No headless browser runtime is attached to this terminal environment, so GSAP scroll reveal, card click affordance without the bottom pill, and opening the external TikTok Studio link on mobile Safari/Chrome were verified through production HTML/CSS inspection, visual image inspection, contrast checks, and source review rather than live browser testing.

## Related documentation

- [2026-11-27: Wire TikTok Studio link, update Postage and Official WhatsApp Shop labels, and rename Highlights slot pills](2026-11-27-update-tiktok-postage-whatsapp-and-slot-labels.md)
- [2026-11-27: Eliminate Slot 3 to Slot 1 video flicker with zero-teleport circular stage and hide visible phone number](2026-11-27-fix-slot3-to-slot1-flicker-and-hide-phone-number.md)
- [DESIGN.md](../../../DESIGN.md)
