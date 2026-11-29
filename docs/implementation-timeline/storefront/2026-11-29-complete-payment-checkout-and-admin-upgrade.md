# Complete Payment, Checkout & Admin Experience Upgrade

> Date: 2026-11-29
> Domain: `storefront`
> Scope: Removal of legacy manual QR/bank transfer editors in Admin Settings, Bayarcash v3 hardening (idempotency keys, Upstash distributed checkout lock, MYR currency validation, 30-minute payment expiration, merchant reference ledger), redesigned `DESIGN.md` Checkout & 6-state Order Confirmation, and full Admin Dashboard UI/UX upgrade (Overview with date filters, Analytics, Products, Categories, Inventory, Orders with inspector & timeline, Customers, Bayarcash Transactions & API Reconciliation, Shipping, Promotions, Website Settings, Payment Settings, and Activity Logs).
> Status: Verified locally on `main` (not pushed or deployed to Production; Bayarcash live/sandbox merchant testing still pending server credentials).

## Outcome Summary

1. **Additive Neon Migration `004` (`004_bayarcash_idempotency_and_admin_logs.sql`)**
   - Created pre-migration backup `db/backups/pre-004-bayarcash-admin-2026-11-29T11-11-05-568Z.json` (gitignored).
   - Preserved all 6 existing products, categories, shipping zones, and CMS documents.
   - Added `orders.idempotency_key` (unique partial index), `orders.payment_expires_at`, `'expired'` order/payment status constraints, `payment_transactions.merchant_reference`, `payment_transactions.currency`, and `admin_activity_logs` (12 verified Neon tables total).

2. **Bayarcash Sole Payment Gateway & Hardening**
   - Removed legacy Maybank / Touch 'n Go eWallet QR slot editors from `AdminPaymentSection.tsx` so Bayarcash API v3 is the sole payment gateway for all new customer orders (while preserving historical CMS/database records).
   - Hardened `src/lib/bayarcash.ts`, `src/lib/orderStorage.ts`, `POST /api/checkout/bayarcash`, `POST /api/payments/bayarcash/callback`, and `GET /api/orders/[orderNumber]/status` with per-checkout idempotency keys + Upstash Redis lock (`acquireShortLock`), strict `MYR` currency verification, merchant reference (`exchange_reference_number`) storage, 30-minute payment expiration tracking, and server-side Bayarcash API reconciliation (`POST /api/admin/transactions/reconcile`).

3. **Professional Checkout UI/UX (`DESIGN.md` Compliant)**
   - Upgraded `src/components/CheckoutClient.tsx`: product thumbnails, promotional discount savings row, shipping method display, `Secure Payment` section with clean monochrome vector emblems for FPX, DuitNow Online Banking/Wallets, and DuitNow QR (only rendering merchant-enabled channels), and client-side duplicate-submission lock with `X-Idempotency-Key`.
   - Upgraded `src/components/CheckoutReturnClient.tsx`: displays Order Number, Payment Reference, Selected Method, Amount, and Next Action across all 6 explicit states (`Processing Payment`, `Pending Payment`, `Payment Successful`, `Payment Failed`, `Payment Expired`, `Payment Cancelled`).

4. **Complete Admin Dashboard UI/UX Upgrade**
   - Rebuilt `AdminDashboardClient.tsx` and `adminLabels.ts` around 5 organized navigation groups (`Overview`, `Commerce`, `Payments`, `Operations`, `System`) with persistent flat sidebar, mobile drawer, breadcrumb navigation, and strict `DESIGN.md` tokens (zero arbitrary colors or drop shadows).
   - Added real DB-backed modules: `AdminOverviewSection.tsx` (with Today / 7d / 30d / Month / Custom date filters), `AdminAnalyticsSection.tsx`, `AdminInventorySection.tsx`, `AdminPromotionsSection.tsx`, `AdminOrdersSection.tsx` (search, multi-filter, pagination, inspector, timeline), `AdminCustomersSection.tsx`, `AdminTransactionsSection.tsx` (status filters, inspector, Bayarcash API verification button), and `AdminActivitySection.tsx`.
   - Added protected APIs: `GET /api/admin/analytics`, `GET /api/admin/transactions`, `POST /api/admin/transactions/reconcile`, `GET /api/admin/customers`, and `GET /api/admin/activity`.

## Verification Evidence

- **Database migration**: `npm run db:migrate:phase4` + `npm run db:init` verified all 12 Neon tables and preserved all 6 products.
- **TypeScript**: `npm run typecheck` passed (0 errors).
- **Static lint**: `npm run lint` passed across 108 source files (0 em dashes, 0 outline removals, 0 buzzwords, 0 credential leaks, 100% sized `<img>` tags).
- **Automated tests**: `npm run test` passed 39/39 tests across 13 suites.
- **Production build**: `next build --webpack` exited 0 (15/15 static pages, all new API/admin routes compiled cleanly).
- **Live HTTP & security checks**: 28/28 checks passed against local `next start` (all 7 admin API endpoints enforce `401`/`403`, Bayarcash unapproved channel & callback guards verified, `/checkout` Secure Payment verified, 0 em dashes, clean stderr).
- **Protected design files**: `DESIGN.md` and `src/app/globals.css` remained unmodified.

## Outstanding Merchant Approval & Testing Requirements

- Bayarcash Sandbox/Live end-to-end payment execution has **not** yet been tested against live merchant credentials because `BAYARCASH_API_TOKEN`, `BAYARCASH_API_SECRET_KEY`, and `BAYARCASH_PORTAL_KEY` are not yet provisioned in this environment.
