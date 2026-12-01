"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

export interface PolicySection {
  headingMs: string;
  headingEn: string;
  bodyMs: string[];
  bodyEn: string[];
}

export function PolicyDocumentClient({
  kickerMs,
  kickerEn,
  titleMs,
  titleEn,
  introMs,
  introEn,
  draftNotice = false,
  sections,
}: {
  kickerMs: string;
  kickerEn: string;
  titleMs: string;
  titleEn: string;
  introMs: string;
  introEn: string;
  draftNotice?: boolean;
  sections: PolicySection[];
}) {
  const { lang } = useLanguage();

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[860px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <p className="type-kicker text-ink">{lang === "ms" ? kickerMs : kickerEn}</p>
        <h1 className="type-section-heading mt-2 text-ink">
          {lang === "ms" ? titleMs : titleEn}
        </h1>
        <p className="type-body mt-3 text-slate">
          {lang === "ms" ? introMs : introEn}
        </p>

        {draftNotice && (
          <div className="mt-6 rounded-[20px] border border-launch-orange bg-studio-mist p-4 text-[13px] leading-relaxed text-ink">
            <p className="font-semibold text-launch-orange">
              {lang === "ms"
                ? "Draf Polisi untuk Semakan Pemilik Kedai"
                : "Policy Draft Pending Store Owner Confirmation"}
            </p>
            <p className="mt-1 text-slate">
              {lang === "ms"
                ? "Kandungan di bawah disediakan sebagai draf operasi asas yang selaras dengan aliran sebenar sistem Bylianiesa. Pemilik kedai perlu menyemak dan mengesahkan butiran undang-undang, tempoh pemulangan, serta terma kurier akhir sebelum kegunaan rasmi."
                : "The clauses below are provided as an operational draft matching Bylianiesa's real checkout and fulfillment workflow. The store owner should review and finalize legal terms, return windows, and courier commitments before publishing as binding terms."}
            </p>
          </div>
        )}

        <div className="mt-8 space-y-6">
          {sections.map((sec, idx) => (
            <section
              key={idx}
              className="rounded-[24px] border border-hairline-silver bg-studio-mist p-6"
            >
              <h2 className="text-[18px] font-semibold text-ink">
                {lang === "ms" ? sec.headingMs : sec.headingEn}
              </h2>
              <div className="mt-3 space-y-2.5 text-[14px] leading-relaxed text-slate">
                {(lang === "ms" ? sec.bodyMs : sec.bodyEn).map((para, pIdx) => (
                  <p key={pIdx}>{para}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/contact"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-ink px-5 text-[14px] font-medium text-gallery-white"
          >
            {lang === "ms" ? "Hubungi Bylianiesa" : "Contact Bylianiesa"}
          </Link>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white px-5 text-[14px] font-medium text-ink"
          >
            {lang === "ms" ? "Kembali ke Katalog" : "Back to Catalog"}
          </Link>
        </div>
      </section>
    </div>
  );
}
