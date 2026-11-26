# Refine header bar, add 5s carousel autoplay progress, and add subtle hero studio color washes

> Date: 2026-11-26
> Status: verified
> Change type: ui-update
> Scope: Default English locale & header cleanup (`src/context/LanguageContext.tsx`, `src/app/layout.tsx`, `src/app/products/page.tsx`, `src/app/contact/page.tsx`, `src/components/SiteHeader.tsx`), Highlights 5-second autoplay & progress fill bar (`src/components/HighlightsCarousel.tsx`, `src/data/content.ts`), subtle craft-studio hero background washes (`src/components/HeroVideoSequence.tsx`), and motion/mask helpers (`src/app/globals.css`)

## Curated intent

Streamline the top navigation bar by removing the header BM/EN language switcher and making English the default storefront locale, add smooth open and close transitions to the mobile menu drawer, upgrade the Highlights carousel with 5-second automatic slide advancement and a synchronized 5-second active progress fill bar, and enrich the dark hero backdrop with subtle, brand-derived studio color washes aligned with `DESIGN.md` and `antislop`.

## Acceptance criteria

- Top navigation bar removes both desktop and mobile BM/EN toggle buttons while defaulting the storefront (`LanguageProvider`, `<html lang="en">`, and route metadata) to English; footer language switcher remains available.
- Mobile menu bar opens and closes smoothly via interruptible CSS grid-row expansion, translate/opacity transition, staggered nav-item entry, morphing two-line trigger icon, backdrop scrim, and `inert` + `Escape` focus management.
- Highlights carousel automatically advances every `5000ms` while the active tab pill fills progressively from 0% to 100% over the exact same `5000ms`, synchronized by a single `requestAnimationFrame` clock, with Play/Pause toggle (required by R-39 and `DESIGN.md`), mouse-hover/keyboard-focus/offscreen/tab-hidden pausing, and `prefers-reduced-motion: reduce` support.
- Hero background adds subtle, low-chroma studio light washes drawn from Bylianiesa's real product palette (blush rose, champagne gold, studio sky, soft mint) over `#121215` with transparent WebCodecs canvas framing, soft edge feather masking (`.hero-media-feather`), scroll-stage tonal shifts (no endless loops), and verified WCAG AA/AAA text contrast.

## Outcome

- `src/context/LanguageContext.tsx`, `src/app/layout.tsx`, `src/app/products/page.tsx`, `src/app/contact/page.tsx`: Changed default locale to `"en"`, bumped localStorage key to `bylianiesa-locale-v2` so returning devices start in English, and updated `<html lang="en">` plus page metadata titles and descriptions to English.
- `src/components/SiteHeader.tsx`: Removed desktop and mobile BM/EN toggle pill groups; kept mobile drawer mounted with smooth CSS `grid-rows-[0fr]` / `grid-rows-[1fr]` expansion (`360ms` open / `260ms` close), `cubic-bezier(0.22, 1, 0.36, 1)` translate/opacity and staggered item reveal, morphing two-line `Menu`/`Close` trigger icon, clickable `bg-ink/25` backdrop scrim, `inert={!menuOpen}`, desktop-breakpoint reset, and `Escape` focus return.
- `src/components/HighlightsCarousel.tsx`, `src/data/content.ts`, `src/app/globals.css`: Added `5000ms` single-rAF autoplay synchronized to `scaleX(0..1)` progress fill on the active indicator pill, circular translucent Play/Pause control (`44x44px`), mouse-only hover pause, keyboard `:focus-visible` pause, `IntersectionObserver` offscreen pause, `visibilitychange` pause, `prefers-reduced-motion` default pause, and `.highlight-panel-enter` slide transition.
- `src/components/HeroVideoSequence.tsx`, `src/app/globals.css`: Switched WebCodecs canvas to `{ alpha: true }` with `clearRect` so letterbox/pillarbox regions reveal ambient studio lighting; layered 3 scroll-stage crossfading brand-palette radial washes (`rgba(236,140,172,0.22)`, `rgba(234,178,104,0.19)`, `rgba(88,170,232,0.21)`, `rgba(112,206,180,0.17)`) over `#121215`; added vertical `.hero-media-feather` edge masking and a restrained desktop peripheral veil keeping the central keychain showcase sharp and uncolored.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash (`U+2014`) scan across `src/`: 0 matches.
- WCAG AA/AAA contrast verification via `antislop-human/contrast-check.py`:
  - Hero text on studio washes: `#ffffff` on `#422d36` (`12.65:1`), `#3b3025` (`12.84:1`), `#213241` (`13.15:1`), worst-case overlap `#4c3c44` (`10.31:1`); `#e6e6e8` on `#4c3c44` (`8.27:1`), all PASS.
  - Carousel controls: `#1d1d1f` fill on `#afafb3` track (`7.70:1`) and `#e0e0e4` pill (`12.78:1`); `#626265` inactive dots on `#e0e0e4` (`4.62:1`); `#ffffff` on `#1d1d1f` active menu button (`16.83:1`), all PASS.
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in `/data` scratch mirror): compiled cleanly (`44s`), passed Next.js TypeScript check (`15.1s`), and statically prerendered `5/5` routes (`/`, `/_not-found`, `/contact`, `/products`) with 0 errors; verified prerendered HTML has `lang="en"`, English titles, no header language toggle, `mobile-nav-panel` with `inert`, `aria-roledescription="carousel"`, `Pause automatic slides`, `rgba(236, 140, 172, 0.22)`, and `hero-media-feather`.

## Limitations

- No headless browser binary is installed in this environment, so live visual rendering, mobile drawer motion feel, 5-second progress bar timing, and interactive click-through were verified through production build prerendering, WCAG contrast scripts, and full source inspection rather than automated browser clicks.

## Related documentation

- [2026-11-26: Fix iOS Safari hero scroll/autoplay failure and Android scroll-scrub stutter](2026-11-26-fix-ios-android-hero-scroll-scrub.md)
- [2026-11-26: Update hero video and copy, and fix full-site antislop + DESIGN.md audit findings](2026-11-26-hero-update-and-fullsite-audit.md)
- [DESIGN.md](../../../DESIGN.md)
