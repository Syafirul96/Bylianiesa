"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLanguage } from "@/context/LanguageContext";
import { SITE_COPY, TIKTOK_URL, pickText } from "@/data/content";
import { HeroVideoSequence } from "./HeroVideoSequence";
import { HighlightsCarousel } from "./HighlightsCarousel";
import { MaterialFocusTabs } from "./MaterialFocusTabs";

gsap.registerPlugin(ScrollTrigger);

export function HomeClient() {
  const { lang } = useLanguage();
  const storySectionRef = useRef<HTMLElement>(null);
  const storyMediaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion || !storySectionRef.current || !storyMediaRef.current) {
      return;
    }

    const ctx = gsap.context(() => {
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
    }, storySectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <div>
      {/* 1. Full-Page Scroll Background Video Hero */}
      <HeroVideoSequence />

      {/* 2. Highlights Stage (#f5f5f7) */}
      <HighlightsCarousel />

      {/* 3. TikTok Studio & Live Editorial Showcase (#ffffff) */}
      <section
        ref={storySectionRef}
        aria-labelledby="story-heading"
        className="bg-gallery-white py-16 sm:py-20 lg:py-[90px]"
      >
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-5">
            <p className="type-kicker text-ink">
              {pickText(SITE_COPY.story.kicker, lang)}
            </p>
            <h2
              id="story-heading"
              className="type-section-heading mt-3 text-ink"
            >
              {pickText(SITE_COPY.story.heading, lang)}
            </h2>
            <div className="mt-5 space-y-4">
              {SITE_COPY.story.paragraphs[lang].map((paragraph) => (
                <p key={paragraph} className="type-feature-copy text-slate">
                  {paragraph}
                </p>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a
                href={TIKTOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
              >
                {pickText(SITE_COPY.story.cta, lang)}
              </a>
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium tracking-[-0.015em] text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
              >
                {pickText(SITE_COPY.story.secondaryCta, lang)}
              </Link>
            </div>
          </div>

          <div ref={storyMediaRef} className="lg:col-span-7">
            <div className="overflow-hidden rounded-[28px] bg-studio-mist ring-1 ring-black/[0.06]">
              <img
                src="/images/products/tiktok-live-studio.jpg"
                alt={pickText(SITE_COPY.story.imageAlt, lang)}
                width={1376}
                height={768}
                loading="lazy"
                className="block aspect-video w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. Material & Craft Focus Tabs (#f5f5f7) */}
      <MaterialFocusTabs />

      {/* 5. Deliberate Studio Closure Band (#ffffff) */}
      <section
        aria-labelledby="closing-heading"
        className="bg-gallery-white py-16 sm:py-20 lg:py-[90px]"
      >
        <div className="mx-auto max-w-[820px] px-4 text-center sm:px-6">
          <p className="text-[12px] font-semibold tracking-[-0.01em] text-launch-orange">
            {pickText(SITE_COPY.closing.kicker, lang)}
          </p>
          <h2
            id="closing-heading"
            className="type-section-heading mt-3 text-ink"
          >
            {pickText(SITE_COPY.closing.heading, lang)}
          </h2>
          <p className="type-body mx-auto mt-4 max-w-[52ch] text-slate">
            {pickText(SITE_COPY.closing.body, lang)}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <Link
              href="/products"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
            >
              {pickText(SITE_COPY.closing.primaryCta, lang)}
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-6 py-2.5 text-[15px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
            >
              {pickText(SITE_COPY.closing.secondaryCta, lang)}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
