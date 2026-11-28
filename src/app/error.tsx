"use client";

import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";

export default function GlobalRouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const tiktokUrl = cms.links.tiktokUrl;
  const primaryCta = cms.siteCopy.hero.primaryCta;

  return (
    <section
      role="alert"
      className="mx-auto max-w-[720px] px-4 py-24 text-center sm:px-6"
    >
      <p className="text-[12px] font-semibold text-launch-orange">
        {lang === "ms" ? "Ralat Sementara" : "Temporary Error"}
      </p>
      <h1 className="type-section-heading mt-3 text-ink">
        {lang === "ms"
          ? "Halaman ini menghadapi gangguan sementara."
          : "This page ran into a temporary issue."}
      </h1>
      <p className="type-body mx-auto mt-4 max-w-[48ch] text-slate">
        {lang === "ms"
          ? "Anda boleh cuba muat semula halaman ini atau terus masuk ke sesi TikTok Live Bylianiesa untuk lihat stok dan membeli secara langsung."
          : "Try reloading this page, or head straight to Bylianiesa TikTok Live to inspect stock and shop directly."}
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
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-6 py-2.5 text-[15px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
        >
          {lang === "ms" ? "Cuba lagi" : "Try again"}
        </button>
      </div>
    </section>
  );
}
