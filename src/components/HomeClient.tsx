"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";
import { HeroVideoSequence } from "./HeroVideoSequence";
import { HighlightsCarousel } from "./HighlightsCarousel";
import { MaterialFocusTabs } from "./MaterialFocusTabs";

gsap.registerPlugin(ScrollTrigger);

export function HomeClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const storyCopy = cms.siteCopy.story;
  const closingCopy = cms.siteCopy.closing;
  const tiktokUrl = cms.links.tiktokUrl;
  const storySectionRef = useRef<HTMLElement>(null);
  const storyMediaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!storySectionRef.current || !storyMediaRef.current) {
      return;
    }

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(
        storyMediaRef.current,
        { y: 24, scale: 0.985 },
        {
          y: 0,
          scale: 1,
          ease: "none",
          scrollTrigger: {
            trigger: storySectionRef.current,
            start: "top 82%",
            end: "center center",
            scrub: 0.6,
          },
        }
      );
    });

    return () => mm.revert();
  }, []);

  return (
    <div>
      <HeroVideoSequence />

      <HighlightsCarousel />

      <section
        ref={storySectionRef}
        aria-labelledby="story-heading"
        className="bg-gallery-white py-16 sm:py-20 lg:py-[90px]"
      >
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-5">
            <p className="type-kicker text-ink">
              {pickText(storyCopy.kicker, lang)}
            </p>
            <h2
              id="story-heading"
              className="type-section-heading mt-3 text-ink"
            >
              {pickText(storyCopy.heading, lang)}
            </h2>
            <div className="mt-5 space-y-4">
              {storyCopy.paragraphs[lang].map((paragraph, idx) => (
                <p key={`${idx}-${paragraph.slice(0, 16)}`} className="type-feature-copy text-slate">
                  {paragraph}
                </p>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a
                href={tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
              >
                {pickText(storyCopy.cta, lang)}
              </a>
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium tracking-[-0.015em] text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
              >
                {pickText(storyCopy.secondaryCta, lang)}
              </Link>
            </div>
          </div>

          <div ref={storyMediaRef} className="lg:col-span-7">
            <div className="overflow-hidden rounded-[28px] bg-studio-mist ring-1 ring-hairline-silver">
              <img
                src={storyCopy.image || "/images/products/tiktok-live-studio.jpg"}
                alt={pickText(storyCopy.imageAlt, lang)}
                width={1376}
                height={768}
                loading="lazy"
                className="block aspect-video w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <MaterialFocusTabs />

      <section
        aria-labelledby="closing-heading"
        className="bg-gallery-white py-16 sm:py-20 lg:py-[90px]"
      >
        <div className="mx-auto max-w-[820px] px-4 text-center sm:px-6">
          <img
            src="/images/brand/bylianiesa-mark.svg"
            alt=""
            aria-hidden="true"
            width={40}
            height={28}
            loading="lazy"
            decoding="async"
            className="mx-auto mb-4 block"
          />
          <p className="text-[12px] font-semibold tracking-[-0.01em] text-launch-orange">
            {pickText(closingCopy.kicker, lang)}
          </p>
          <h2
            id="closing-heading"
            className="type-section-heading mt-3 text-ink"
          >
            {pickText(closingCopy.heading, lang)}
          </h2>
          <p className="type-body mx-auto mt-4 max-w-[52ch] text-slate">
            {pickText(closingCopy.body, lang)}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <a
              href={tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
            >
              {pickText(closingCopy.primaryCta, lang)}
            </a>
            <Link
              href="/products"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-6 py-2.5 text-[15px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
            >
              {pickText(closingCopy.secondaryCta, lang)}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
