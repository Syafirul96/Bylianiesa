# 2026-11-27: Full-project audit, runtime and accessibility fixes, and unused file purge

> Domain: `storefront`
> Status: Verified locally (awaiting user push instruction)
> Scope: All source files (`src/`), media assets (`public/`), root configuration files, and unused workspace artifacts (`Edit/`, `tsconfig.tsbuildinfo`).

## Intent & Outcome

The user requested a complete scan of every file in the project to identify, explain, and fix issues affecting smooth execution, and to delete and purge all unused files leaving only essential project files.

All 20 source files, 13 public assets, 4 MP4 faststart atom layouts, CSS rules, and package dependencies were audited. Eleven confirmed performance, navigation, accessibility, binary-parsing, and code-hygiene defects were fixed in place, and ~22.3 MB of unused files (`Edit/` and `tsconfig.tsbuildinfo`) were permanently deleted from the workspace.

## Confirmed Issues Fixed

1. **Demand-driven hero scroll loop** (`src/components/HeroVideoSequence.tsx`): Replaced the always-on 60/120Hz `requestAnimationFrame` loop with a demand-driven scheduler that wakes on `scroll`, `resize`, `visualViewport`, `visibilitychange`, and fallback `<video>` events, skips redundant DOM `transform` writes, and stops rAF once `smoothedProgress` converges or the browser tab is hidden. This removes idle CPU/layout overhead and eliminates contention during Highlights MP4 playback.
2. **Lenis route reset, dialog wheel scrolling, and live motion preference** (`src/components/SmoothScrollProvider.tsx`): Stored the Lenis instance in `lenisRef`, enabled `stopInertiaOnNavigate: true` and `respectReducedMotion: true`, prevented Lenis from hijacking mouse-wheel scrolling inside `[role="dialog"]`, called `lenisRef.current?.scrollTo(0, { immediate: true, force: true })` plus `resize()` on route transitions, and listened to live `prefers-reduced-motion` and `(pointer: coarse)` changes.
3. **Dynamic reduced-motion cleanup on Home story scrub** (`src/components/HomeClient.tsx`): Replaced one-time mount media query check with `gsap.matchMedia()` for `(prefers-reduced-motion: no-preference)`.
4. **Live URL query synchronization without breaking static prerendering** (`src/components/ProductsClient.tsx`, `src/components/ContactClient.tsx`): Added zero-DOM `<Suspense fallback={null}>` query observers (`ProductsCategoryUrlSync`, `ContactQuerySync`) using `useSearchParams()` so clicking `/products` while filtered, navigating via Back/Forward, or opening `/contact?topic=...` / `?product=...` stays synchronized while keeping full static SSR HTML. Added `window.history.replaceState` URL updates when switching categories or resetting filters in `ProductsClient`, plus `data-lenis-prevent` on the quick-view dialog.
5. **Mobile navigation drawer keyboard focus trap** (`src/components/SiteHeader.tsx`): Added `Tab` / `Shift+Tab` focus cycling across the mobile menu toggle button and focusable drawer links while `#mobile-nav-panel` is open.
6. **Binary bounds and division-by-zero guards in MP4 demuxer** (`src/lib/mp4Demuxer.ts`): Added bounds validation for `mdhd`, `stsz`, `stts`, `ctts`, `stss`, `stco`/`co64`, `stsc`, `timescale > 0`, and per-sample `byteOffset + size <= bytes.byteLength` so truncated or corrupted MP4 payloads throw cleanly and fall back gracefully.
7. **Timer and callback cleanup** (`src/components/HighlightsCarousel.tsx`): Tracked the 80ms post-drag click suppression timeout in `suppressClickTimerRef`, cleared it on unmount, and verified `videoRefs.current[realIdx] === video` inside `requestVideoFrameCallback`.
8. **Dead code, dev comment, and hydration hygiene** (`src/context/LanguageContext.tsx`, `src/components/BylianiesaLogo.tsx`, `src/components/SiteFooter.tsx`): Removed unused `toggleLang` from `LanguageContext`, removed the leftover `Option A:` design note comment in `BylianiesaLogo`, and wrapped `{new Date().getFullYear()}` in `<span suppressHydrationWarning>` in `SiteFooter`.

## Unused Files Deleted & Purged

- `Edit/` (8 untracked raw video and screenshot files totaling ~22 MB: `1.mp4`, `2.mp4`, `3.mp4`, `ads.mp4`, `IMG_20261127_223512.jpg`, `Top.jpg`, `space.jpg`, `ubah.jpg`).
- `tsconfig.tsbuildinfo` (163 KB incremental TypeScript cache).

All remaining files in `src/` (20/20), `public/` (13/13), root build configs (`package.json`, `package-lock.json`, `next.config.mjs`, `postcss.config.mjs`, `tsconfig.json`, `.gitignore`, `.npmrc`), `DESIGN.md`, and `docs/` were confirmed active or governing references.

## Verification

- `node ./node_modules/typescript/bin/tsc --noEmit --incremental false --noUnusedLocals --noUnusedParameters`: PASS (0 errors, 0 unused locals/params).
- Source hygiene scan across all 20 `src/` files: PASS (zero em dashes, zero dev leftovers, zero visible phone numbers or `@Ewanano` handles outside official URLs).
- `demuxMp4VideoTrack` unit smoke check on `public/video/hero-showcase.mp4` (`avc1.4d001f`, `1280x720`, `3s`, `72` samples) plus truncated 4 KB buffer guard test (`MP4 sample exceeds buffer bounds`): PASS.
- Production `next build --webpack` (executed inside `/data/.../scratch/next-build-check` to work around Android `/storage/emulated/0` native `.node` dlopen restrictions, then removed): PASS (`5/5` static routes compiled and prerendered: `/`, `/_not-found`, `/contact`, `/products`).
- Prerendered HTML & CSS integrity verification: `index.html` (41,029 B), `products.html` (27,953 B, confirmed full static catalog preserved), `contact.html` (21,320 B, confirmed full static form preserved), `_not-found.html` (16,507 B), CSS bundle (46,742 B).
- **Not verified in live browser:** No headless browser (`chromium`, `chrome`, `firefox`, `playwright`) is installed in this Android environment; runtime visual/scroll/keyboard interaction should be smoke-checked on a real phone/desktop browser after deployment.
