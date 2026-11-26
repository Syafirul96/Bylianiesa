# Build Bylianiesa bilingual storefront with MP4 hero scroll sequence

> Date: 2026-11-26
> Status: verified
> Change type: feature
> Scope: Next.js App Router storefront (`/`, `/products`, `/contact`), Tailwind v4 tokens, GSAP + ScrollTrigger + Lenis motion, bilingual BM/EN switcher

## Curated intent

Deliver a light-gallery storefront for **Bylianiesa**, aimed at handmade crafters shopping for cute resin charms, custom name keychains, pastel beads, and DIY hardware. Adapt the visual tokens and gallery restraint from `DESIGN.md` to Bylianiesa's own identity, pair Logo Option A (continuous-thread `B` monogram), support Bahasa Malaysia and English, and drive the hero showcase with a scroll-scrubbed MP4 exploded-view sequence.

## Acceptance criteria

- Three working routes: Home (`/`), Products (`/products`), and Contact (`/contact`), plus a bilingual 404 page (`not-found`).
- Stack uses Next.js, Tailwind CSS v4, GSAP, ScrollTrigger, and Lenis with `prefers-reduced-motion` support.
- Hero scrubs `/video/hero-sequence.mp4` on scroll with manual play/pause and stage jump controls.
- Bilingual Bahasa Malaysia (`ms`) and English (`en`) switcher updates copy across all routes and persists in `localStorage`.
- Product pricing and copy stay grounded in verified shop listings (`RM17.90`, `RM1.69`, `RM15.00` / `RM28.00` bulk bundles, `RM1.50` postage reference) with honest placeholders for unprovided WhatsApp/email details.

## Scope and non-goals

- In scope: static-prerendered App Router storefront, client-side category/search filtering, accessible quick-view product modal, and a client-side inquiry brief builder with copy-to-clipboard output.
- Non-goals: backend checkout, live TikTok Shop API sync, and server-side email delivery (explicitly disclosed on `/contact`).

## Outcome

The workspace now contains a complete Next.js 16 + Tailwind v4 storefront with:
- `src/app/globals.css`: `DESIGN.md` `@theme` tokens, WCAG-verified palette, pointer-cursor base layer, visible focus outlines, and reduced-motion rules.
- `src/components/BylianiesaLogo.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx`, `SmoothScrollProvider.tsx`, `src/context/LanguageContext.tsx`: shared brand shell, Lenis + GSAP ticker sync, accessible labeled mobile menu, and BM/EN locale context.
- `src/components/HeroVideoSequence.tsx`, `HighlightsCarousel.tsx`, `MaterialFocusTabs.tsx`, `HomeClient.tsx`: Home page with scroll-scrubbed `/video/hero-sequence.mp4`, interactive highlights carousel, editorial craft story, and keyboard-operable ARIA tabs.
- `src/components/ProductsClient.tsx`: filterable/searchable catalog with featured spotlight card, responsive 1/2/3-column grid, Escape-closable focus-trapped quick-view modal, and empty/loading/error states.
- `src/components/ContactClient.tsx`: studio channels (with honest placeholders for WhatsApp/email) and validated inquiry form supporting `?product=...` prefill and copyable message summary.
- `public/video/hero-sequence.mp4` and `public/images/products/*.jpg`: copied hero MP4 and five studio product photographs matching Bylianiesa's catalog.

## Decisions and tradeoffs

- Used `next.config.mjs` instead of `next.config.ts` and pinned `typescript@5` + `@next/swc-wasm-nodejs` alongside `.npmrc` (`bin-links=false`) so dependencies install and compile cleanly on Android arm64 as well as standard desktop environments.
- Read query parameters (`?category=`, `?product=`) inside `useEffect` rather than `useSearchParams()` so `/products` and `/contact` prerender full semantic HTML (including `<h1>`) on the server without `<Suspense>` fallback bailout.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Full production build (`next build --webpack` with `@next/swc-wasm-nodejs` in `/data` scratch mirror due to Android `/storage/emulated/0` `noexec` linker restriction on `.node` addons): compiled and prerendered all 5 routes (`/`, `/products`, `/contact`, `/_not-found`) with 0 errors.
- Live `next start` HTTP/DOM verification confirmed HTTP 200 on `/`, `/products`, `/contact`, HTTP 404 on unknown paths, `h1=1` and full landmarks on all three pages, zero em dashes, compiled Tailwind v4 CSS with tokens and pointer cursor rules, and HTTP 200 for `/video/hero-sequence.mp4` and all five `/images/products/*.jpg` files.

## Limitations and follow-up

- No headless browser binary (`chromium`/`playwright`) is installed in this environment, so visual click-through and mobile viewport rendering were verified via live HTTP/DOM checks and code inspection rather than automated browser screenshots.
- On Android shared storage (`/storage/emulated/0`), Android's bionic linker blocks `dlopen()` on native `.node` addons (`lightningcss`, `@tailwindcss/oxide`); run `npm run dev` or `npm run build` from desktop or Termux `$HOME` (`/data/...`).
- Replace the placeholder WhatsApp number (`[Nombor WhatsApp Bylianiesa]`) and email (`[emel@bylianiesa.my]`) in `src/data/content.ts` once final business contact info is ready.

## Related documentation

- [DESIGN.md](../../../DESIGN.md)
