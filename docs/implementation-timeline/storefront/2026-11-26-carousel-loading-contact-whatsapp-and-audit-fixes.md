# Fix Highlights animated loading pill, update Contact WhatsApp & Postage, and apply full-site antislop + DESIGN.md audit fixes

> Date: 2026-11-26
> Status: verified
> Change type: ui-update
> Scope: Highlights compositor-animated loading pill (`src/components/HighlightsCarousel.tsx`, `src/app/globals.css`), real WhatsApp contact & Postage updates (`src/data/content.ts`, `src/components/ContactClient.tsx`, `src/components/SiteFooter.tsx`), semantic backdrop & scroll-lock hardening (`src/components/SiteHeader.tsx`, `src/components/ProductsClient.tsx`), and motion/copy polish (`src/components/MaterialFocusTabs.tsx`, `src/components/HeroVideoSequence.tsx`)

## Curated intent

Fix the Highlights carousel active pill so it renders a smooth, visible Apple-style animated loading fill (`@Edit/Bar fill.jpg`), update the Contact page and footer with the real WhatsApp number (`+60 11-5444 4138`), remove the placeholder Studio Email card, rename Postage & Packing to Postage with Semenanjung (Malaysia) and TikTok Shop details, and resolve all findings uncovered in a full-site `antislop` + `DESIGN.md` audit.

## Acceptance criteria

- Active indicator bar in `HighlightsCarousel` animates smoothly from 0% to 100% over `5000ms` with rounded endcaps via pure CSS `@keyframes highlight-pill-loading` (`transform: translate3d(-100%, 0, 0)` to `translate3d(0%, 0, 0)`) without Tailwind v4 `translate`/`transform` collision, pauses cleanly mid-fill via `animation-play-state: paused`, does not freeze when clicking Play, and preserves the 10-second idle auto-resume after user slide gestures.
- Contact page displays real WhatsApp `+60 11-5444 4138` with a clickable `https://wa.me/601154444138` button, wires the post-submit inquiry brief directly to WhatsApp (`https://wa.me/601154444138?text=...`) alongside Copy, removes Studio Email completely, and updates Postage to `Postage` / `Postage from RM1.50 Semenanjung (Malaysia)` / `Postage via TikTok Shop.` (MS: `Postage menggunakan TikTok Shop.`).
- Zero remaining placeholder strings, zero em dashes, zero clickable `<div>` backdrop overlays (`SiteHeader`, `ProductsClient`), and cleaned non-cliché hero stage copy across `src/`.

## Outcome

- `src/app/globals.css`, `src/components/HighlightsCarousel.tsx`: Root-caused invisible progress fill to Tailwind v4 `-translate-x-full` (`translate: -100%`) composing additively with inline `style.transform = translate3d(...)`, pushing the bar to `-200%..-100%`. Replaced with compositor-driven `.highlight-pill-fill` (`@keyframes highlight-pill-loading`, `data-mode="animating" | "paused" | "resting"`), `onAnimationEnd` slide advancement, and excluded the Play/Pause button (`data-carousel-toggle="true"`) from triggering keyboard-focus pause.
- `src/data/content.ts`, `src/components/ContactClient.tsx`, `src/components/SiteFooter.tsx`: Added `WHATSAPP_DISPLAY` (`+60 11-5444 4138`) and `WHATSAPP_URL` (`https://wa.me/601154444138`); removed Studio Email; updated Postage heading and copy consistently across Contact, Products, Home MaterialFocusTabs, and Footer; added direct WhatsApp submission button on the inquiry summary card and timeout cleanup on unmount; replaced generic hero scroll/stage copy (`"discover the magic"`, `"Crafted to Perfection"`) with concrete craft copy; improved `:active` contrast on footer language buttons (`active:text-ink`).
- `src/components/SiteHeader.tsx`, `src/components/ProductsClient.tsx`, `src/components/MaterialFocusTabs.tsx`, `src/components/HeroVideoSequence.tsx`: Replaced clickable `<div>` overlays on the mobile menu backdrop and product modal backdrop with semantic `<button type="button">` elements; added body scroll lock while mobile menu is open; added `active:opacity-85` and subtle `.material-panel-enter` tab transition in `MaterialFocusTabs`; added smooth opacity reveal on hero `<canvas>` once frame 0 decodes.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Static scans across `src/`: 0 em dashes (`U+2014`), 0 remaining placeholders or `Studio Email` occurrences.
- WCAG contrast checks via `antislop-human/contrast-check.py`: `#707070` on `#f5f5f7` (`4.55:1`), `#0066cc` on `#f5f5f7` (`5.11:1`), `#b64400` on `#f5f5f7` (`5.05:1`), `#626266` on `#dedee2` (`4.53:1`), `#76767b` on `#dedee2` (`3.37:1`), `#1d1d1f` on `#76767b` (`3.72:1`) and `#dedee2` (`12.54:1`): all PASS.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in scratch mirror): compiled cleanly (`38.8s`), passed TypeScript (`17.7s`), prerendered `5/5` routes (`/`, `/_not-found`, `/contact`, `/products`); verified compiled CSS contains `highlight-pill-loading` and `.highlight-pill-fill` without `-translate-x-full` collision, and verified prerendered `/`, `/products`, and `/contact` HTML reflect all WhatsApp, Postage, and Studio Email removal updates with 0 em dashes.

## Limitations

- No headless browser binary is installed in this environment, so live visual inspection of the 5-second loading animation, WhatsApp handoff links, mobile drawer scroll-lock, and modal interactions were verified through compiled CSS/HTML checks and source inspection rather than automated browser clicks.

## Related documentation

- [2026-11-26: Upgrade Highlights carousel to full-card swipe track, Apple loading fill, and 10s idle auto-resume](2026-11-26-highlights-fullcard-swipe-carousel.md)
- [DESIGN.md](../../../DESIGN.md)
