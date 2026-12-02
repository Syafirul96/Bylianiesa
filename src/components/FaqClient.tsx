"use client";

import Link from "next/link";
import { useCmsContent } from "@/context/CmsContext";
import { useLanguage } from "@/context/LanguageContext";
import { FAQ_ITEMS } from "@/data/faq";
import { getCustomerSupportLabel } from "@/lib/i18n";

export function FaqClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const whatsappUrl = cms.links.whatsappUrl;

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[920px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <p className="type-kicker text-ink">FAQ</p>
        <h1 className="type-section-heading mt-2 text-ink">
          {lang === "ms" ? "Soalan Lazim Bylianiesa" : "Frequently Asked Questions"}
        </h1>
        <p className="type-body mt-3 max-w-[58ch] text-slate">
          {lang === "ms"
            ? "Jawapan praktikal mengenai katalog, pembayaran Bayarcash, penghantaran Malaysia, dan penjejakan pesanan."
            : "Practical answers about our catalog, Bayarcash checkout, Malaysian shipping, and order tracking."}
        </p>

        <div className="mt-8 space-y-3">
          {FAQ_ITEMS.map((item, idx) => (
            <details
              key={idx}
              className="group rounded-[28px] border border-hairline-silver bg-studio-mist p-5 sm:p-6 open:bg-gallery-white"
            >
              <summary className="flex min-h-[44px] list-none items-center justify-between gap-4 text-[16px] font-semibold text-ink">
                <span>{lang === "ms" ? item.qMs : item.qEn}</span>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-[18px] text-slate transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 border-t border-hairline-silver pt-3 text-[14px] leading-relaxed text-slate">
                {lang === "ms" ? item.aMs : item.aEn}
              </p>
            </details>
          ))}
        </div>

        <div className="mt-10 rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-7">
          <h2 className="text-[18px] font-semibold text-ink">
            {lang === "ms" ? "Masih perlukan bantuan?" : "Still need customer support?"}
          </h2>
          <p className="mt-1.5 text-[14px] text-slate">
            {lang === "ms"
              ? "Pasukan khidmat pelanggan Bylianiesa sedia membantu untuk soalan produk, semakan pesanan, penghantaran, dan sokongan selepas jualan."
              : "Our customer service team is ready to assist with product questions, order tracking, shipping enquiries, and after-sales support."}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-5 text-[14px] font-medium text-gallery-white hover:bg-apple-blue transition-colors"
            >
              {getCustomerSupportLabel(lang)}
            </a>
            <Link
              href="/track-order"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white px-5 text-[14px] font-medium text-ink hover:bg-paper-frost transition-colors"
            >
              {lang === "ms" ? "Jejak Pesanan" : "Track Order"}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
