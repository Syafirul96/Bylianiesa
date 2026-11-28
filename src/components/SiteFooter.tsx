"use client";

import Link from "next/link";
import { BylianiesaLogo } from "./BylianiesaLogo";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";

export function SiteFooter() {
  const { lang, setLang } = useLanguage();
  const cms = useCmsContent();
  const navCopy = cms.siteCopy.nav;
  const footerCopy = cms.siteCopy.footer;
  const tiktokUrl = cms.links.tiktokUrl;
  const whatsappUrl = cms.links.whatsappUrl;

  return (
    <footer className="border-t border-hairline-silver bg-studio-mist text-ink">
      <div className="mx-auto max-w-[1160px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-6">
            <Link href="/" className="inline-flex min-h-[44px] items-center">
              <BylianiesaLogo />
            </Link>
            <p className="type-body-small mt-3 max-w-md text-slate">
              {pickText(footerCopy.tagline, lang)}
            </p>
          </div>

          <div className="md:col-span-3">
            <h2 className="text-[12px] font-semibold tracking-[-0.01em] text-ink">
              {pickText(footerCopy.pagesHeading, lang)}
            </h2>
            <ul className="mt-3 flex flex-col gap-1">
              <li>
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] items-center text-[14px] text-slate transition-colors hover:text-apple-blue active:text-ink"
                >
                  {pickText(navCopy.home, lang)}
                </Link>
              </li>
              <li>
                <Link
                  href="/products"
                  className="inline-flex min-h-[44px] items-center text-[14px] text-slate transition-colors hover:text-apple-blue active:text-ink"
                >
                  {pickText(navCopy.products, lang)}
                </Link>
              </li>
              <li>
                <Link
                  href="/payment"
                  className="inline-flex min-h-[44px] items-center text-[14px] text-slate transition-colors hover:text-apple-blue active:text-ink"
                >
                  {pickText(navCopy.payment, lang)}
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="inline-flex min-h-[44px] items-center text-[14px] text-slate transition-colors hover:text-apple-blue active:text-ink"
                >
                  {pickText(navCopy.contact, lang)}
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="text-[12px] font-semibold tracking-[-0.01em] text-ink">
              {pickText(footerCopy.studioHeading, lang)}
            </h2>
            <div className="mt-3 flex flex-col items-start gap-1 text-[14px] text-slate">
              <a
                href={tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
              >
                {pickText(footerCopy.liveNote, lang)}
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-ink underline-offset-4 transition-colors hover:text-apple-blue hover:underline active:opacity-75"
              >
                {pickText(footerCopy.whatsappNote, lang)}
              </a>
              <p className="py-1">{pickText(footerCopy.postageNote, lang)}</p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-hairline-silver pt-6 sm:flex-row sm:items-center">
          <p className="text-[12px] text-slate">
            &copy; <span suppressHydrationWarning>{new Date().getFullYear()}</span>{" "}
            {pickText(footerCopy.copyright, lang)}
          </p>

          <div className="flex items-center gap-3 text-[12px]">
            <button
              type="button"
              onClick={() => setLang("ms")}
              aria-pressed={lang === "ms"}
              className={`min-h-[44px] rounded-[10px] px-2 transition-colors active:bg-control-gray active:text-ink ${
                lang === "ms"
                  ? "font-semibold text-ink underline underline-offset-4"
                  : "text-slate hover:text-ink"
              }`}
            >
              Bahasa Malaysia
            </button>
            <span aria-hidden="true" className="text-hairline-silver">
              |
            </span>
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={lang === "en"}
              className={`min-h-[44px] rounded-[10px] px-2 transition-colors active:bg-control-gray active:text-ink ${
                lang === "en"
                  ? "font-semibold text-ink underline underline-offset-4"
                  : "text-slate hover:text-ink"
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
