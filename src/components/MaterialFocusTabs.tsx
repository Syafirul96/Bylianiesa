"use client";

import { useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";
import { isExternalHttpUrl } from "@/lib/urlHelpers";

export function MaterialFocusTabs() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const materialsCopy = cms.siteCopy.materials;
  const [selectedIndex, setSelectedIndex] = useState(0);
  const tabs = materialsCopy.tabs;
  const safeIndex = selectedIndex < tabs.length ? selectedIndex : 0;
  const activeTab = tabs[safeIndex] ?? tabs[0];

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (idx + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (idx - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      setSelectedIndex(nextIndex);
      document.getElementById(`material-tab-${tabs[nextIndex].id}`)?.focus();
    }
  };

  if (!activeTab) return null;

  return (
    <section
      aria-labelledby="materials-heading"
      className="bg-studio-mist py-16 sm:py-20 lg:py-[90px]"
    >
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 id="materials-heading" className="type-section-heading text-ink">
            {pickText(materialsCopy.heading, lang)}
          </h2>
          <p className="type-body mt-3 text-slate">
            {pickText(materialsCopy.subtitle, lang)}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={pickText(materialsCopy.heading, lang)}
          className="mt-8 flex flex-wrap gap-2 border-b border-hairline-silver pb-4"
        >
          {tabs.map((tab, idx) => {
            const isSelected = idx === safeIndex;
            return (
              <button
                key={tab.id}
                id={`material-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`material-panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setSelectedIndex(idx)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                className={`min-h-[44px] rounded-full px-5 py-2 text-[15px] tracking-[-0.02em] transition-colors ${
                  isSelected
                    ? "bg-ink font-medium text-gallery-white active:opacity-85"
                    : "bg-transparent font-medium text-ink hover:bg-control-gray/70 active:bg-control-gray"
                }`}
              >
                {pickText(tab.label, lang)}
              </button>
            );
          })}
        </div>

        <div
          key={activeTab.id}
          id={`material-panel-${activeTab.id}`}
          role="tabpanel"
          aria-labelledby={`material-tab-${activeTab.id}`}
          className="material-panel-enter mt-8 grid grid-cols-1 gap-8 rounded-[28px] bg-gallery-white p-6 sm:p-10 lg:grid-cols-12 lg:items-center lg:gap-10"
        >
          <div className="lg:col-span-6">
            <h3 className="type-feature-heading text-ink">
              {pickText(activeTab.headline, lang)}
            </h3>
            <p className="type-feature-copy mt-4 text-slate">
              {pickText(activeTab.body, lang)}
            </p>

            <ul className="mt-6 space-y-3 border-t border-hairline-silver pt-5">
              {activeTab.points[lang].map((point, ptIdx) => (
                <li
                  key={`${activeTab.id}-pt-${ptIdx}`}
                  className="flex items-start gap-3 text-[15px] leading-snug text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              {isExternalHttpUrl(activeTab.href) ? (
                <a
                  href={activeTab.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center rounded-full bg-pricing-blue px-5 py-2.5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                >
                  {pickText(activeTab.cta, lang)}
                </a>
              ) : (
                <Link
                  href={activeTab.href}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-pricing-blue px-5 py-2.5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                >
                  {pickText(activeTab.cta, lang)}
                </Link>
              )}
              {isExternalHttpUrl(activeTab.secondaryHref) ? (
                <a
                  href={activeTab.secondaryHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
                >
                  {pickText(activeTab.secondaryCta, lang)}
                </a>
              ) : (
                <Link
                  href={activeTab.secondaryHref}
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
                >
                  {pickText(activeTab.secondaryCta, lang)}
                </Link>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-[10px] bg-studio-mist">
              <img
                src={activeTab.image}
                alt={pickText(activeTab.imageAlt, lang)}
                width={1200}
                height={896}
                loading="lazy"
                className="block aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
