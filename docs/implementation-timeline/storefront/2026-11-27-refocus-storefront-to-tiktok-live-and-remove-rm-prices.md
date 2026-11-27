# Refocus entire storefront on TikTok Live purchases, remove RM prices, and default to Bahasa Malaysia

> Date: 2026-11-27
> Status: verified
> Change type: ui-update
> Scope: Site-wide conversion funnel, product pricing copy, default locale, and metadata (`src/data/products.ts`, `src/data/content.ts`, `src/components/SiteHeader.tsx`, `src/components/SiteFooter.tsx`, `src/components/HeroVideoSequence.tsx`, `src/components/HighlightsCarousel.tsx`, `src/components/HomeClient.tsx`, `src/components/MaterialFocusTabs.tsx`, `src/components/ProductsClient.tsx`, `src/components/ContactClient.tsx`, `src/app/not-found.tsx`, `src/context/LanguageContext.tsx`, `src/app/layout.tsx`, `src/app/products/page.tsx`, `src/app/contact/page.tsx`)

## Curated intent

Align every page and call to action across the Bylianiesa storefront to funnel shoppers directly into TikTok Live (`https://www.tiktok.com/@ewanano_`) for all purchases, remove all static RM prices and quote requests in favor of `"Harga di TikTok Live"` / `"Live Price on TikTok"`, retain `/contact` and WhatsApp strictly for customer inquiries rather than checkout or quotes, and switch the default site locale from English to Bahasa Malaysia.

## Outcome

- **Static RM price removal (`src/data/products.ts`, `src/data/content.ts`, `src/components/ProductsClient.tsx`)**:
  - Removed all static RM figures (`RM1.69`, `RM1.99`, `RM5.00`, `RM6.00`, `RM15.00`, `RM17.90`, `RM28.00`) and quote-request price strings across all six catalog items and Material Focus tab copy, retaining factual pack-size details (`50 / 100 / 200 pcs`, `min. 10pcs`) without prices.
  - Standardized every product `price` field to `"Harga di TikTok Live"` (`ms`) and `"Live Price on TikTok"` (`en`), and updated `ProductsClient` search indexing to index product units and suitability instead of the uniform price label.
- **Site-wide TikTok Live CTA funnel (`SiteHeader.tsx`, `HeroVideoSequence.tsx`, `HighlightsCarousel.tsx`, `HomeClient.tsx`, `MaterialFocusTabs.tsx`, `ProductsClient.tsx`, `SiteFooter.tsx`, `not-found.tsx`)**:
  - Wired primary conversion actions in the desktop header, mobile drawer, hero primary CTA, Highlights header link and Slot 3 card, TikTok Live editorial showcase, all three Material Focus tabs, closing CTA band, all product cards and quick-view modal, products error state, footer primary shop link, and 404 primary CTA directly to `TIKTOK_URL` (`https://www.tiktok.com/@ewanano_`) with `target="_blank" rel="noopener noreferrer"`.
  - Kept secondary preview links to `/products` on the Home page and Material Focus tabs so visitors can inspect examples before entering TikTok Live.
- **Customer-inquiry-only `/contact` and WhatsApp (`src/components/ContactClient.tsx`, `src/data/content.ts`, `src/components/SiteFooter.tsx`)**:
  - Kept `/contact` and `WHATSAPP_URL` (`https://wa.me/601154444138`) while removing `"Official WhatsApp Shop"` and `"Sebut Harga"` / quote-form positioning.
  - Elevated the TikTok Live channel card on `/contact` with the primary Pricing Blue CTA (`"Masuk TikTok Live"`), and reframed WhatsApp and the form strictly for customer questions about stock, colors, or Live sessions.
- **Bahasa Malaysia default locale & SEO metadata (`src/context/LanguageContext.tsx`, `src/app/layout.tsx`, `src/app/products/page.tsx`, `src/app/contact/page.tsx`)**:
  - Switched `LanguageProvider` default state to `"ms"` (with `STORAGE_KEY = "bylianiesa-locale-v3"`) and `<html lang="ms">`, keeping the footer Bahasa Malaysia / English toggle functional.
  - Updated root, products, and contact page `title` and `description` metadata to Bahasa Malaysia reflecting TikTok Live shopping and customer inquiries.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Case-sensitive source scan across `src/`: confirmed `0` remaining `RM` prices, `MYR`, `"sebut harga"`, `"Official WhatsApp Shop"`, `"Tempah Custom"`, `"Tanya / Tempah"`, `"Custom quote"`, or em dashes (`U+2014`).
- WCAG AA contrast verification via `antislop-human/contrast-check.py`: all 11 active foreground/background pairs passed normal (`>= 4.5:1`) and large (`>= 3.0:1`) thresholds (`#ffffff` on `#0071e3` `4.70:1`, `#ffffff` on `#1d1d1f` `16.83:1`, `#0066cc` on `#ffffff` `5.57:1`, `#0066cc` on `#f5f5f7` `5.11:1`, `#707070` on `#f5f5f7` `4.55:1`, `#b64400` on `#ffffff` `5.50:1`, `#b64400` on `#f5f5f7` `5.05:1`).
- Production build (`NEXT_TEST_WASM_DIR=.../@next/swc-wasm-nodejs next build --webpack` in `/data` scratch mirror so Android linker permits loading `lightningcss.android-arm64.node`): compiled cleanly in `46s`, TypeScript passed in `16.9s`, prerendered `5/5` static routes (`index.html` `42,884 B`, `products.html` `28,470 B`, `contact.html` `21,780 B`, `_not-found.html` `16,739 B`, CSS `46,742 B`).
- Automated HTML assertions across all 4 prerendered routes verified `lang="ms"`, `https://www.tiktok.com/@ewanano_`, `0` `RM` price matches, `0` em dashes, `"Masuk TikTok Live"`, `"Harga di TikTok Live"`, `"Beli di TikTok Live"`, `"Tanya di WhatsApp"`, `"Borang Pertanyaan Pelanggan"`, and absence of `"Official WhatsApp Shop"` and `"Sebut Harga"`.

## Limitations

- No headless browser runtime is installed in this Android terminal environment; interactive click-through (opening external TikTok/WhatsApp links, switching language back to English, filtering products, modal focus trap, and submitting the inquiry form) was verified via code inspection, static typecheck, and prerendered HTML inspection rather than live browser execution, and should be smoke-tested on a phone/desktop browser after deployment.

## Related documentation

- [2026-11-27: Full-project audit, runtime and accessibility fixes, and unused file purge](2026-11-27-full-project-audit-fixes-and-cleanup.md)
- [2026-11-27: Remove Highlights bottom pill and rebuild editorial story section for TikTok Studio and TikTok Live](2026-11-27-remove-highlights-pill-and-add-tiktok-live-section.md)
- [DESIGN.md](../../../DESIGN.md)
