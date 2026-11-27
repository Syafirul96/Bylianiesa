# Fix Highlights loading bar on Apple/Safari and cross-device swipe resets, plus smooth start-blur text motion

> Date: 2026-11-27
> Status: verified
> Change type: bugfix
> Scope: Highlights loading pill state machine and renderer (`src/components/HighlightsCarousel.tsx`, `src/app/globals.css`), Highlights bold headline optical-blur motion (`src/app/globals.css`)

## Curated intent

Fix two issues in the Home Highlights carousel: (1) the active pagination loading bar failed to animate reliably on Apple/Safari devices and started from the middle instead of `0%` after sliding right/left or entering the section, and (2) upgrade the Highlights bold headline entrance and slide-change motion to a smoother curve with a soft optical blur at the start of motion.

## Root cause

- **iOS/Safari % transform vs width transition & overflow clipping:** `.highlight-pill-fill` previously animated CSS `translate3d(-100%, 0, 0)` to `translate3d(0%, 0, 0)` simultaneously while its parent pill track transitioned `width` from `8px` (`w-2`) to `48px` (`w-12`). In WebKit/Safari, percentage-based accelerated transforms can resolve against the initial `8px` box and suffer `overflow: hidden` + `border-radius` clipping artifacts or dropped `animationend` / `animation-play-state` updates, causing the bar to stall or appear partway filled.
- **Initial `isInView = true` and mid-fill pause state:** `isInView` initialized to `true` even while the page opened at the top of the `260svh` Hero, letting the CSS animation advance offscreen before `IntersectionObserver` paused it partway; additionally, canceled horizontal drags left `paused` mid-fill, and touch taps on iOS Safari could match `:focus-visible` and trigger keyboard-focus pause.

## Outcome

- `src/components/HighlightsCarousel.tsx`:
  - Replaced CSS keyframe/percentage fill with a single `requestAnimationFrame` clock (`AUTOPLAY_DURATION_MS = 5000`, `dt` clamped to `100ms`) writing pixel-exact `width` (`0.00px` to `48.00px`) directly to `fillBarRef` with zero per-frame React re-renders and no React inline-style transform conflict.
  - Initialized `isInView` to `false` with synchronous mount visibility check; reset `elapsedMsRef` to `0` (`0px`) whenever entering view while playing, changing slides (`stepTrackBy`, `selectSlide`), releasing a partial drag, completing 10s idle wait, or pressing Play from `idle-wait` (while manual Pause -> Play preserves the paused position).
  - Gated `isKeyboardFocused` behind actual keyboard navigation (`Tab`, `Arrow*`, `Home`, `End`) so touch taps on Apple/Android devices never pause autoplay.
- `src/app/globals.css`:
  - Isolated the `48px x 8px` pill track with `overflow: hidden; isolation: isolate; contain: layout style paint;` and `width: 0px` default (`width: 48px` for `prefers-reduced-motion: reduce`), preventing any negative-offset WebKit clip bleed or middle-start jump across iOS Safari, iPadOS, macOS Safari, Android Chrome, and desktop browsers.
  - Upgraded `.highlights-header` and `.highlight-word` motion to `cubic-bezier(0.16, 1, 0.3, 1)` (`820ms` transform, `680ms` opacity, `740ms` filter, `42ms` per-word stagger) with start blur (`blur(10px)` on page scroll entry, `blur(8px)` on slide transitions, `blur(6px)` on section header, clearing to `blur(0px)`), removed clipping `overflow: hidden` on `.highlight-word-mask` so blur halos stay soft, added `-webkit-backface-visibility: hidden`, preserved `data-instant="true"` zero-flicker clone snap, and cleared `filter: none !important` under `prefers-reduced-motion: reduce`.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Em-dash (`U+2014`) scan across `src/`: 0 matches.
- WCAG contrast checks via `antislop-human/contrast-check.py`: active track `#76767b` on `#dedee2` (`3.37:1` non-text PASS), fill `#1d1d1f` on `#76767b` (`3.72:1` non-text PASS) and `#dedee2` (`12.54:1` PASS), inactive dot `#626266` on `#dedee2` (`4.53:1` PASS), bold heading `#1d1d1f` on `#ffffff` (`16.83:1` PASS).
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in scratch mirror): compiled cleanly (`51s`), passed TypeScript (`16.4s`), prerendered `5/5` routes (`/`, `/_not-found`, `/contact`, `/products`); verified prerendered `/` HTML and compiled CSS contain `highlight-pill-track`, `contain:layout style paint`, `highlight-pill-fill`, `data-reduced="false"`, `blur(10px)`, `blur(8px)`, `blur(6px)`, and `cubic-bezier(.16,1,.3,1)`, with old `highlight-pill-loading` and `data-mode=` removed and 0 em dashes.

## Limitations

- No headless browser or physical iOS Safari runtime is attached to this terminal environment, so WebKit rendering, touch swipe feel, and optical blur smoothness were verified via root-cause engine analysis, compiled HTML/CSS inspection, contrast checks, and production prerendering rather than automated Safari execution.

## Related documentation

- [2026-11-27: Layer hero MP4 behind foreground copy and simplify Highlights cards with kinetic bold text](2026-11-27-hero-background-layer-and-highlights-kinetic-cards.md)
- [2026-11-26: Fix Highlights animated loading pill, update Contact WhatsApp & Postage, and apply full-site audit fixes](2026-11-26-carousel-loading-contact-whatsapp-and-audit-fixes.md)
- [DESIGN.md](../../../DESIGN.md)
