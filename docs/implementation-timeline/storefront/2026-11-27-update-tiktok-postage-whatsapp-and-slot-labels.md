# Wire TikTok Studio link, update Postage and Official WhatsApp Shop labels, and rename Highlights slot pills

> Date: 2026-11-27
> Status: verified
> Change type: ui-update
> Scope: Storefront channel links and copy (`src/data/content.ts`, `src/data/products.ts`, `src/components/SiteFooter.tsx`)

## Curated intent

Link TikTok directly to `https://www.tiktok.com/@ewanano_` while displaying only "TikTok Studio" (removing visible `@Ewanano` handles), standardize postage text to "Postage from Malaysia", rename the Contact WhatsApp channel label to "Official WhatsApp Shop", and rename Highlights video slot pills to "Charm Comel" (Slot 1) and "Barang DIY" (Slot 2).

## Outcome

- `src/data/content.ts`:
  - Exported `TIKTOK_URL = "https://www.tiktok.com/@ewanano_"`.
  - Updated Contact TikTok channel card to display `"TikTok Studio"` with a working external button to `TIKTOK_URL` (`"Open TikTok Studio"` / `"Buka TikTok Studio"`), removing visible `@Ewanano` handles across Contact, Footer, Products, and Material tabs.
  - Updated Contact WhatsApp channel label from `"Custom Order WhatsApp"` / `"WhatsApp Tempahan Custom"` to `"Official WhatsApp Shop"` (preserving `"WhatsApp"` display value and `WHATSAPP_URL`).
  - Standardized postage copy across Contact (`channels[2]`), Footer (`footer.postageNote`), Products (`productsPage.postageNote`), Story, and Material tabs to `"Postage from Malaysia"`.
  - Updated Highlights card pill labels (`SITE_COPY.highlights.cards`): Slot 1 (`hl-charms`) to `"Charm Comel"` and Slot 2 (`hl-clasps`) to `"Barang DIY"` across both `ms` and `en`.
- `src/data/products.ts`:
  - Aligned the Malay combined-postage bullet on `diy-beads-hardware-set` to remove the old `RM1.50` phrasing.
- `src/components/SiteFooter.tsx`:
  - Converted the footer `"TikTok Studio"` item into a `min-h-[44px]` accessible external link pointing to `TIKTOK_URL` above the `"WhatsApp"` link and `"Postage from Malaysia"` note.

## Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Static source scan and rendered multi-route HTML checks (`/`, `/contact`, `/products`) after `next build --webpack` (`5/5` static routes): verified `0` em dashes (`U+2014`), `0` visible leaks of `@Ewanano`, `RM1.50`, `Semenanjung`, `Custom Order WhatsApp`, or phone digits outside `href` attributes; confirmed `https://www.tiktok.com/@ewanano_`, `"TikTok Studio"`, `"Postage from Malaysia"`, `"Official WhatsApp Shop"`, `"Charm Comel"`, and `"Barang DIY"` are present in compiled output.

## Limitations

- No headless browser runtime is attached to this terminal environment, so clicking external TikTok/WhatsApp links on mobile Safari/Chrome was verified via compiled `href` attributes (`target="_blank" rel="noopener noreferrer"`) and code review rather than live browser execution.

## Related documentation

- [2026-11-27: Eliminate Slot 3 to Slot 1 video flicker with zero-teleport circular stage and hide visible phone number](2026-11-27-fix-slot3-to-slot1-flicker-and-hide-phone-number.md)
- [DESIGN.md](../../../DESIGN.md)
