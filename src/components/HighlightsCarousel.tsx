"use client";

import { useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { SITE_COPY, pickText } from "@/data/content";

export function HighlightsCarousel() {
  const { lang } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const cards = SITE_COPY.highlights.cards;

  const goPrev = () => {
    setActiveIndex((prev) => (prev === 0 ? cards.length - 1 : prev - 1));
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev === cards.length - 1 ? 0 : prev + 1));
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (idx + 1) % cards.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (idx - 1 + cards.length) % cards.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = cards.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      setActiveIndex(nextIndex);
      document.getElementById(`highlight-tab-${cards[nextIndex].id}`)?.focus();
    }
  };

  const current = cards[activeIndex];

  return (
    <section
      aria-labelledby="highlights-heading"
      className="bg-studio-mist py-16 sm:py-20 lg:py-[90px]"
    >
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <h2 id="highlights-heading" className="type-section-heading text-ink">
            {pickText(SITE_COPY.highlights.heading, lang)}
          </h2>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center text-[17px] font-normal tracking-[-0.022em] text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
          >
            {pickText(SITE_COPY.highlights.linkLabel, lang)}
          </Link>
        </div>

        {/* Featured 28px-radius shadowless Highlights Media Card (DESIGN.md Highlights Stage) */}
        <div
          id={`highlight-panel-${current.id}`}
          role="tabpanel"
          aria-labelledby={`highlight-tab-${current.id}`}
          className="mt-8 overflow-hidden rounded-[28px] bg-gallery-white"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-5 lg:p-12">
              <div>
                <p className="text-[12px] font-semibold tracking-[-0.01em] text-launch-orange">
                  {pickText(current.kicker, lang)}
                </p>
                <h3 className="type-feature-heading mt-3 text-ink">
                  {pickText(current.title, lang)}
                </h3>
                <p className="type-feature-copy mt-4 text-slate">
                  {pickText(current.description, lang)}
                </p>
              </div>

              <div className="mt-8">
                <Link
                  href={current.href}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-pricing-blue px-5 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                >
                  {pickText(current.cta, lang)}
                </Link>
              </div>
            </div>

            <div className="bg-gallery-white p-4 pt-0 sm:p-6 sm:pt-0 lg:col-span-7 lg:p-8">
              <div className="overflow-hidden rounded-[20px] bg-studio-mist">
                <img
                  src={current.image}
                  alt={pickText(current.imageAlt, lang)}
                  width={1200}
                  height={896}
                  className="block aspect-[4/3] w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Carousel Playback Controls (DESIGN.md translucent control pill + prev/next) */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label={pickText(SITE_COPY.highlights.heading, lang)}
            className="inline-flex items-center gap-2 rounded-[36px] bg-[#d2d2d7]/65 px-3 py-1.5"
          >
            {cards.map((card, index) => {
              const isSelected = index === activeIndex;
              return (
                <button
                  key={card.id}
                  id={`highlight-tab-${card.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`highlight-panel-${card.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  aria-label={`${pickText(SITE_COPY.highlights.slideAriaPrefix, lang)} ${index + 1}`}
                  onClick={() => setActiveIndex(index)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full transition-colors hover:bg-ink/10 active:bg-ink/20"
                >
                  <span
                    className={`block h-2 rounded-full transition-all ${
                      isSelected ? "w-7 bg-ink" : "w-2 bg-ink/65"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              aria-label={pickText(SITE_COPY.highlights.prevLabel, lang)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white text-ink transition-colors hover:bg-control-gray active:bg-hairline-silver"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M10 3.5L5.5 8L10 12.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={pickText(SITE_COPY.highlights.nextLabel, lang)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white text-ink transition-colors hover:bg-control-gray active:bg-hairline-silver"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M6 3.5L10.5 8L6 12.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
