"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import type { BayarcashChannelInfo } from "@/lib/bayarcashChannels";

interface InitialBayarcashProp {
  configured: boolean;
  sandbox: boolean;
  channels: BayarcashChannelInfo[];
}

export function PaymentClient({
  initialBayarcash,
}: {
  initialBayarcash?: InitialBayarcashProp;
}) {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const tiktokUrl = cms.links.tiktokUrl;

  const configured = Boolean(initialBayarcash?.configured);
  const sandbox = Boolean(initialBayarcash?.sandbox);
  const enabledChannels = initialBayarcash?.channels ?? [];

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-10 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-14">
        <p className="type-kicker text-ink">
          {lang === "ms" ? "Pembayaran Rasmi Bayarcash" : "Official Bayarcash Payments"}
        </p>
        <h1 className="type-hero mt-3 max-w-[18ch] text-ink">
          {lang === "ms"
            ? "Pembayaran dalam talian yang pantas dan disahkan."
            : "Fast, verified online checkout with Bayarcash."}
        </h1>
        <p className="type-body mt-4 max-w-[60ch] text-slate">
          {lang === "ms"
            ? "Pesanan laman web Bylianiesa diproses terus melalui gerbang pembayaran Bayarcash dengan pengesahan transaksi automatik. Pesanan hanya ditanda DIBAYAR selepas transaksi sah disahkan oleh pelayan."
            : "Website orders on Bylianiesa are processed through Bayarcash with server-side cryptographic callback and transaction verification. Orders are only marked PAID after verified settlement."}
        </p>

        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            href="/checkout"
            className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-pricing-blue px-6 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue"
          >
            {lang === "ms" ? "Ke Halaman Checkout" : "Go to Checkout"}
          </Link>
          <Link
            href="/products"
            className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-steel bg-gallery-white px-6 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist"
          >
            {lang === "ms" ? "Lihat Katalog Produk" : "Browse Catalog"}
          </Link>
        </div>
      </section>

      {/* Merchant-Enabled Bayarcash Channels Section */}
      <section
        aria-labelledby="bayarcash-channels-heading"
        className="bg-studio-mist py-12 sm:py-16 lg:py-[80px]"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="bayarcash-channels-heading"
                className="type-section-heading text-ink"
              >
                {lang === "ms"
                  ? "Saluran Bayarcash Aktif"
                  : "Enabled Bayarcash Channels"}
              </h2>
              <p className="type-body mt-2 max-w-[58ch] text-slate">
                {lang === "ms"
                  ? "Hanya saluran yang diaktifkan pada akaun peniaga Bylianiesa dipaparkan di bawah."
                  : "Only channels enabled on the active Bylianiesa merchant account are displayed below."}
              </p>
            </div>
            {configured && sandbox && (
              <span className="rounded-full border border-launch-orange bg-gallery-white px-3.5 py-1.5 text-[12px] font-semibold text-launch-orange">
                Bayarcash Sandbox Mode
              </span>
            )}
          </div>

          {!configured || enabledChannels.length === 0 ? (
            <div className="mt-8 rounded-[24px] border border-hairline-silver bg-gallery-white p-6 sm:p-8">
              <p className="text-[18px] font-semibold text-ink">
                {lang === "ms"
                  ? "Saluran pembayaran dalam talian Bayarcash sedang disediakan"
                  : "Bayarcash online channels are awaiting merchant activation"}
              </p>
              <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-slate">
                {lang === "ms"
                  ? "Pembayaran automatik (FPX Perbankan Peribadi, DuitNow Online Banking / E-Dompet, dan DuitNow QR) akan dipaparkan secara automatik sebaik sahaja kelayakan akaun Bayarcash diaktifkan oleh pentadbir."
                  : "Automated payment channels (FPX Personal Banking, DuitNow Online Banking / Wallets, and DuitNow QR) will appear automatically once server-side Bayarcash merchant credentials are configured."}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <a
                  href={tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-ink px-5 text-[14px] font-medium text-gallery-white"
                >
                  {lang === "ms" ? "Beli di TikTok Live" : "Shop on TikTok Live"}
                </a>
                <Link
                  href="/contact"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white px-5 text-[14px] font-medium text-ink"
                >
                  {lang === "ms" ? "Hubungi Bylianiesa" : "Contact Bylianiesa"}
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              {enabledChannels.map((ch) => (
                <article
                  key={ch.id}
                  className="flex flex-col justify-between rounded-[24px] border border-hairline-silver bg-gallery-white p-6"
                >
                  <div>
                    <span className="inline-flex rounded-full border border-ink bg-ink px-3 py-1 text-[11px] font-semibold text-gallery-white">
                      {lang === "ms" ? "Aktif" : "Active"}
                    </span>
                    <h3 className="mt-3 text-[20px] font-semibold tracking-[-0.015em] text-ink">
                      {lang === "ms" ? ch.nameMs : ch.nameEn}
                    </h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-slate">
                      {lang === "ms" ? ch.descriptionMs : ch.descriptionEn}
                    </p>
                  </div>
                  <p className="mt-5 border-t border-hairline-silver pt-3 text-[12px] font-medium text-slate">
                    {lang === "ms"
                      ? "Pengesahan automatik melalui Bayarcash"
                      : "Verified automatically via Bayarcash"}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* How Verification Works */}
      <section className="bg-gallery-white py-12 sm:py-16">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <h2 className="type-feature-heading text-ink">
            {lang === "ms"
              ? "Bagaimana Pengesahan Pembayaran Berfungsi"
              : "How Payment Verification Works"}
          </h2>
          <ol className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                num: "01",
                titleMs: "Semakan Troli & Penghantaran",
                titleEn: "Validated Bag & Shipping",
                bodyMs:
                  "Harga produk MYR, stok, dan kadar pos Semenanjung atau Sabah/Sarawak disahkan oleh pelayan sebelum pesanan dicipta.",
                bodyEn:
                  "MYR prices, stock limits, and Semenanjung or Sabah/Sarawak shipping rates are verified server-side before creating your order.",
              },
              {
                num: "02",
                titleMs: "Bayar di Gerbang Bayarcash",
                titleEn: "Pay on Bayarcash Gateway",
                bodyMs:
                  "Anda dialihkan ke halaman rasmi Bayarcash untuk melengkapkan bayaran melalui saluran perbankan atau DuitNow yang aktif.",
                bodyEn:
                  "You are redirected to Bayarcash's official payment page to complete payment through an enabled FPX or DuitNow channel.",
              },
              {
                num: "03",
                titleMs: "Pengesahan Transaksi Automatik",
                titleEn: "Automatic Transaction Verification",
                bodyMs:
                  "Callback kriptografi dan semakan pelayan Bayarcash mengemas kini status pesanan kepada DIBAYAR serta menolak stok secara tepat.",
                bodyEn:
                  "Signed Bayarcash callbacks and server-to-server transaction verification mark your order PAID and update inventory automatically.",
              },
            ].map((step) => (
              <li
                key={step.num}
                className="rounded-[22px] border border-hairline-silver bg-studio-mist p-6"
              >
                <p className="text-[12px] font-semibold tabular-nums text-slate">
                  {step.num}
                </p>
                <h3 className="mt-2 text-[17px] font-semibold text-ink">
                  {lang === "ms" ? step.titleMs : step.titleEn}
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-slate">
                  {lang === "ms" ? step.bodyMs : step.bodyEn}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
