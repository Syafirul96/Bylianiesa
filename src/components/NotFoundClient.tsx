"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";

export function NotFoundClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const tiktokUrl = cms.links.tiktokUrl;
  const primaryCta = cms.siteCopy.hero.primaryCta;

  return (
    <section className="mx-auto max-w-[720px] px-4 py-24 text-center sm:px-6">
      <p className="text-[12px] font-semibold text-launch-orange">404</p>
      <h1 className="type-section-heading mt-3 text-ink">
        {lang === "ms"
          ? "Halaman ini tidak ditemui."
          : "This page could not be found."}
      </h1>
      <p className="type-body mx-auto mt-4 max-w-[48ch] text-slate">
        {lang === "ms"
          ? "Pautan mungkin sudah berubah. Terus masuk ke sesi TikTok Live Bylianiesa untuk membeli secara langsung, atau kembali ke halaman utama."
          : "The link may have moved. Head straight to Bylianiesa TikTok Live to shop directly, or return home."}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <a
          href={tiktokUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
        >
          {pickText(primaryCta, lang)}
        </a>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-6 py-2.5 text-[15px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
        >
          {lang === "ms" ? "Kembali ke Utama" : "Back to Home"}
        </Link>
      </div>
    </section>
  );
}
