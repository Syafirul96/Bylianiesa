"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { SITE_COPY, pickText } from "@/data/content";

const AUTOPLAY_DURATION_MS = 5000;

export function HighlightsCarousel() {
  const { lang } = useLanguage();
  const cards = SITE_COPY.highlights.cards;
  const sectionRef = useRef<HTMLElement>(null);
  const progressFillRef = useRef<HTMLSpanElement>(null);
  const elapsedRef = useRef(0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isKeyboardFocused, setIsKeyboardFocused] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const selectSlide = useCallback((index: number) => {
    elapsedRef.current = 0;
    setActiveIndex(index);
  }, []);

  const goPrev = useCallback(() => {
    elapsedRef.current = 0;
    setActiveIndex((prev) => (prev === 0 ? cards.length - 1 : prev - 1));
  }, [cards.length]);

  const goNext = useCallback(() => {
    elapsedRef.current = 0;
    setActiveIndex((prev) => (prev === cards.length - 1 ? 0 : prev + 1));
  }, [cards.length]);

  // Respect prefers-reduced-motion: stop automatic rotation by default (R-39)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = (matches: boolean) => {
      setReducedMotion(matches);
      if (matches) {
        setIsPaused(true);
      }
    };
    syncMotion(mq.matches);

    const onChange = (event: MediaQueryListEvent) => syncMotion(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Pause autoplay while offscreen to save battery & ensure fresh 5s pacing on arrival
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInView(entry.isIntersecting);
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pause autoplay when browser tab is backgrounded
  useEffect(() => {
    const onVisibility = () => {
      setIsTabHidden(document.visibilityState === "hidden");
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const shouldRunAutoplay =
    !isPaused &&
    !isHovered &&
    !isKeyboardFocused &&
    isInView &&
    !isTabHidden;

  // Single rAF clock drives both the 5-second progress fill and slide advancement
  // so bar completion and next-slide transition stay perfectly synchronized.
  useEffect(() => {
    if (!shouldRunAutoplay) {
      if (progressFillRef.current) {
        const frozenRatio =
          reducedMotion || (isPaused && elapsedRef.current === 0)
            ? 1
            : Math.min(1, elapsedRef.current / AUTOPLAY_DURATION_MS);
        progressFillRef.current.style.transform = `scaleX(${frozenRatio})`;
      }
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastTime));
      lastTime = now;
      elapsedRef.current += dt;

      const progress = Math.min(1, elapsedRef.current / AUTOPLAY_DURATION_MS);
      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleX(${progress})`;
      }

      if (elapsedRef.current >= AUTOPLAY_DURATION_MS) {
        elapsedRef.current = 0;
        setActiveIndex((prev) => (prev === cards.length - 1 ? 0 : prev + 1));
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [shouldRunAutoplay, activeIndex, cards.length, reducedMotion, isPaused]);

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
      selectSlide(nextIndex);
      document.getElementById(`highlight-tab-${cards[nextIndex].id}`)?.focus();
    }
  };

  const handlePointerEnter = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse") {
      setIsHovered(true);
    }
  };

  const handlePointerLeave = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse") {
      setIsHovered(false);
    }
  };

  const handleFocusCapture = (event: FocusEvent<HTMLElement>) => {
    if (event.target instanceof HTMLElement && event.target.matches(":focus-visible")) {
      setIsKeyboardFocused(true);
    }
  };

  const handleBlurCapture = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsKeyboardFocused(false);
    }
  };

  const current = cards[activeIndex];

  return (
    <section
      ref={sectionRef}
      aria-labelledby="highlights-heading"
      aria-roledescription="carousel"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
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
          aria-live={isPaused ? "polite" : "off"}
          className="mt-8 overflow-hidden rounded-[28px] bg-gallery-white"
        >
          <div
            key={current.id}
            className="highlight-panel-enter grid grid-cols-1 lg:grid-cols-12"
          >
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

        {/* Carousel Playback Controls (DESIGN.md translucent control pill + 5s progress bar + pause + prev/next) */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div
              role="tablist"
              aria-label={pickText(SITE_COPY.highlights.heading, lang)}
              className="inline-flex items-center gap-1 rounded-[36px] bg-[#d2d2d7]/65 px-2.5 py-1.5"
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
                    onClick={() => selectSlide(index)}
                    onKeyDown={(e) => handleTabKeyDown(e, index)}
                    className={`flex min-h-[44px] items-center justify-center rounded-full transition-[min-width,padding,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-ink/10 active:bg-ink/20 ${
                      isSelected ? "min-w-[56px] px-2" : "min-w-[44px]"
                    }`}
                  >
                    {isSelected ? (
                      <span
                        aria-hidden="true"
                        className="relative block h-2 w-11 overflow-hidden rounded-full bg-ink/25"
                      >
                        <span
                          ref={progressFillRef}
                          className="block h-full w-full origin-left scale-x-0 rounded-full bg-ink will-change-transform"
                        />
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="block h-2 w-2 rounded-full bg-ink/65 transition-colors"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsPaused((prev) => !prev)}
              aria-pressed={isPaused}
              aria-label={
                isPaused
                  ? pickText(SITE_COPY.highlights.playLabel, lang)
                  : pickText(SITE_COPY.highlights.pauseLabel, lang)
              }
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-[#d2d2d7]/65 text-ink transition-colors hover:bg-[#d2d2d7] active:bg-hairline-silver"
            >
              {isPaused ? (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M4 2.5L11.5 7L4 11.5V2.5Z" />
                </svg>
              ) : (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <rect x="3" y="2.5" width="2.75" height="9" rx="0.9" />
                  <rect x="8.25" y="2.5" width="2.75" height="9" rx="0.9" />
                </svg>
              )}
            </button>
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
