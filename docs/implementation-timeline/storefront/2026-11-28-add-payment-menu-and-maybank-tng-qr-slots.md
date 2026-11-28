# Add Payment menu and /payment page with Maybank and Touch 'n Go eWallet QR slots

> Date: 2026-11-28
> Status: verified
> Change type: feature
> Scope: Payment route, data, and QR images (`public/images/payment/maybank-qr.jpg`, `public/images/payment/tng-qr.jpg`, `src/data/payment.ts`, `src/app/payment/page.tsx`, `src/components/PaymentClient.tsx`) and navigation/sitemap wiring (`src/data/content.ts`, `src/components/SiteHeader.tsx`, `src/components/SiteFooter.tsx`, `src/app/sitemap.ts`)

## Curated intent

Add a bilingual `Pembayaran` / `Payment` menu item and `/payment` route with two live QR slots (Maybank QR from `Edit/Maybank.jpg` and Touch 'n Go eWallet QR from `Edit/Tng.jpg`), explicitly positioned not for website shopping or checkout, but strictly for customers paying a confirmed deposit, direct off-platform payment (`pay tepi`), or items already purchased during Bylianiesa TikTok Live.

## Outcome

- **Dedicated `/payment` route (`src/app/payment/page.tsx`, `src/components/PaymentClient.tsx`, `src/data/payment.ts`)**:
  - Added clear scope callout explaining that `/payment` is not for placing new website orders (with an inline link to `TIKTOK_URL` for new shoppers), paired with a three-item editorial breakdown covering `Deposit`, `Pay Tepi`, and `Bayaran Barang Live`.
  - Copied `Edit/Maybank.jpg` (`926x1080`, `100,674 B`) to `public/images/payment/maybank-qr.jpg` and `Edit/Tng.jpg` (`904x1280`, `109,453 B`) to `public/images/payment/tng-qr.jpg` byte-for-byte to preserve full QR scannability.
  - Built two flat `DESIGN.md` `28px` QR slot cards on `#f5f5f7` Studio Mist (`Maybank QR` and `Touch 'n Go eWallet QR`) with symmetric `aspect-[4/5]` `object-contain` framing, exact intrinsic image dimensions, verified recipient metadata (`Nur Al'ya Anisa` + copyable Maybank account number `162553125376`; `SYAFIRUL AZWAN BIN HAIRUL` on TnG), `Besarkan QR` (`Escape` + focus trap modal), `Muat Turun QR` (`download` link for mobile gallery scanning), and a direct jump to `#receipt-confirmation`.
  - Added a bilingual WhatsApp receipt confirmation helper allowing customers to pick payment purpose (`Deposit` / `Pay Tepi` / `Bayaran Barang Live`), QR channel (`Maybank QR` / `Touch 'n Go eWallet QR`), and optional name or TikTok username, then launch WhatsApp with the structured confirmation note or copy it with clipboard fallback.
- **Navigation, footer, and sitemap wiring (`src/data/content.ts`, `src/components/SiteHeader.tsx`, `src/components/SiteFooter.tsx`, `src/app/sitemap.ts`)**:
  - Added `Pembayaran` / `Payment` (`/payment`) to desktop navigation, mobile navigation drawer, footer Pages column, and `sitemap.ts`, adjusting desktop nav link horizontal padding to `px-3 lg:px-4` for tablet breathing room.

## Verification

- Visual inspection of `Edit/Maybank.jpg` (`926x1080`) and `Edit/Tng.jpg` (`904x1280`) before lossless copy to `public/images/payment/`.
- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- Static `antislop` + `DESIGN.md` checks across `src/` and updated `docs/`: `0` em dashes (`U+2014`), `0` off-token `rounded-[12px]`, `100%` explicitly sized `<img>` elements, `0` broken docs links, and verified WCAG AA contrast.
- Production build (`next build --webpack` in `/data` scratch mirror): compiled cleanly and prerendered `8/8` static routes including `/payment`.
- Live `next start` HTTP & HTML verification: confirmed HTTP `200` on `/`, `/products`, `/payment`, `/contact`, `/images/payment/maybank-qr.jpg`, `/images/payment/tng-qr.jpg`, and `/sitemap.xml`, and verified `/payment` HTML contains both QR image URLs, `download="bylianiesa-maybank-qr.jpg"`, `download="bylianiesa-tng-qr.jpg"`, `162553125376`, `Nur Al'ya Anisa`, `SYAFIRUL AZWAN BIN HAIRUL`, `"Bukan untuk pembelian baharu di laman web"`, and `"Hantar Resit ke WhatsApp"`, with `0` server errors.

## Limitations

- Live QR scan testing with banking/eWallet apps (MAE, Maybank2u, Touch 'n Go eWallet) and mobile download behavior should be verified on a real phone after deployment, as this Android terminal environment has no headless browser or banking app scanner.

## Related documentation

- [2026-11-28: Rebuild Bylianiesa logo and icon suite as true vector SVGs and 4x HD supersampled icons](2026-11-28-vectorize-hd-logo-and-icons.md)
- [DESIGN.md](../../../DESIGN.md)
