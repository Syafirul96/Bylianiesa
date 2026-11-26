"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLanguage } from "@/context/LanguageContext";
import { SITE_COPY, pickText } from "@/data/content";

gsap.registerPlugin(ScrollTrigger);

// Allocate ~86svh per second of video (min 240svh) so the 3.02s sequence gets
// ~260svh of smooth pinned scroll (~0.53 screens of scroll travel per chapter).
const SVH_PER_SECOND = 86;
const DEFAULT_RUNWAY_SVH = 260;
const MIN_RUNWAY_SVH = 240;
// Reach 100% of video duration by 90% of the hero scroll runway, holding the final
// frame for the last 10% before releasing the viewport to the next section.
const COMPLETION_SCROLL_RATIO = 0.9;

export function HeroVideoSequence() {
  const { lang } = useLanguage();
  const trackRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const segmentRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const [activeStage, setActiveStage] = useState(0);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [runwaySvh, setRunwaySvh] = useState(DEFAULT_RUNWAY_SVH);

  const stages = SITE_COPY.hero.stages;
  const stageCount = stages.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);

    const onChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleLoaded = () => {
      setVideoReady(true);
      setVideoError(false);
      if (Number.isFinite(video.duration) && video.duration > 0) {
        const computedRunway = Math.max(
          MIN_RUNWAY_SVH,
          Math.round(video.duration * SVH_PER_SECOND)
        );
        setRunwaySvh((prev) =>
          Math.abs(prev - computedRunway) > 8 ? computedRunway : prev
        );
        if (video.currentTime === 0) {
          video.currentTime = 0.01;
        }
      }
      ScrollTrigger.refresh();
    };

    const handleError = () => {
      setVideoError(true);
      setVideoReady(false);
    };

    const primeMobileVideo = () => {
      if (video.readyState >= 2) return;
      video
        .play()
        .then(() => {
          video.pause();
          if (video.currentTime < 0.01 && video.duration > 0) {
            video.currentTime = 0.01;
          }
        })
        .catch(() => {
          // Browser blocked priming play; scroll-seek proceeds once frames load.
        });
    };

    if (video.readyState >= 1) {
      handleLoaded();
    }

    video.addEventListener("loadedmetadata", handleLoaded);
    video.addEventListener("loadeddata", handleLoaded);
    video.addEventListener("canplay", handleLoaded);
    video.addEventListener("error", handleError);
    window.addEventListener("touchstart", primeMobileVideo, {
      once: true,
      passive: true,
    });

    return () => {
      video.removeEventListener("loadedmetadata", handleLoaded);
      video.removeEventListener("loadeddata", handleLoaded);
      video.removeEventListener("canplay", handleLoaded);
      video.removeEventListener("error", handleError);
      window.removeEventListener("touchstart", primeMobileVideo);
    };
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    const video = videoRef.current;
    if (!track || !video || reducedMotion) return;

    ScrollTrigger.config({ ignoreMobileResize: true });

    let targetVideoProgress = 0;
    let smoothedVideoProgress = 0;
    let lastSeekAt = 0;
    let rafId = 0;

    const updateVisualProgress = (videoProgress: number) => {
      const clamped = Math.max(0, Math.min(1, videoProgress));
      const stageIndex = Math.min(
        stageCount - 1,
        Math.floor(clamped * stageCount)
      );
      setActiveStage((prev) => (prev === stageIndex ? prev : stageIndex));

      for (let i = 0; i < stageCount; i += 1) {
        const el = segmentRefs.current[i];
        if (!el) continue;
        const rawFill = Math.max(0, Math.min(1, clamped * stageCount - i));
        const segmentFill = i === 0 ? Math.max(0.08, rawFill) : rawFill;
        el.style.transform = `scaleX(${segmentFill})`;
      }
    };

    const syncFromScroll = (scrollProgress: number) => {
      setHasScrolled((prev) => {
        const next = scrollProgress > 0.025;
        return prev === next ? prev : next;
      });
      // Map 0..0.90 of scroll runway to 0..1.00 of full video duration so the video
      // always reaches 100% completion before the hero releases to the next section.
      targetVideoProgress = Math.max(
        0,
        Math.min(1, scrollProgress / COMPLETION_SCROLL_RATIO)
      );
      updateVisualProgress(targetVideoProgress);
    };

    const renderLoop = (now: number) => {
      const diff = targetVideoProgress - smoothedVideoProgress;
      if (Math.abs(diff) > 0.0004) {
        smoothedVideoProgress =
          Math.abs(diff) < 0.0015 || targetVideoProgress >= 0.998
            ? targetVideoProgress
            : smoothedVideoProgress + diff * 0.28;

        if (
          video.readyState >= 1 &&
          Number.isFinite(video.duration) &&
          video.duration > 0
        ) {
          const maxTime = Math.max(0, video.duration - 0.02);
          const nextTime = Math.max(
            0,
            Math.min(maxTime, smoothedVideoProgress * maxTime)
          );
          const canSeek = !video.seeking || now - lastSeekAt > 140;
          if (canSeek && Math.abs(video.currentTime - nextTime) > 0.012) {
            video.currentTime = nextTime;
            lastSeekAt = now;
          }
        }
      }

      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);

    const trigger = ScrollTrigger.create({
      trigger: track,
      start: "top 56px",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        syncFromScroll(self.progress);
      },
    });

    syncFromScroll(trigger.progress);
    smoothedVideoProgress = targetVideoProgress;

    return () => {
      trigger.kill();
      window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, runwaySvh, stageCount]);

  const currentStage = stages[activeStage];
  const fullStageTag = pickText(currentStage.tag, lang);
  const stageNumber = `0${activeStage + 1}`;
  const stageLabel = fullStageTag.includes(" / ")
    ? fullStageTag.split(" / ")[1]
    : fullStageTag;

  return (
    <section
      ref={trackRef}
      aria-labelledby="hero-heading"
      style={reducedMotion ? undefined : { minHeight: `${runwaySvh}svh` }}
      className={
        reducedMotion
          ? "relative w-full bg-[#141416] min-h-[calc(100dvh-3.5rem)]"
          : "relative w-full bg-[#141416]"
      }
    >
      {/* Full-viewport sticky hero stage sized so the entire 16:9 video shows uncropped */}
      <div
        className={
          reducedMotion
            ? "relative flex min-h-[calc(100dvh-3.5rem)] w-full flex-col justify-between overflow-x-clip bg-[#141416]"
            : "sticky top-14 flex min-h-[calc(100dvh-3.5rem)] w-full flex-col justify-between overflow-x-clip bg-[#141416]"
        }
      >
        {/* Top Editorial Copy & CTAs */}
        <div className="relative z-10 w-full pb-2.5 pt-4 sm:pb-4 sm:pt-7 lg:bg-[linear-gradient(180deg,rgba(20,20,22,0.84)_0%,rgba(20,20,22,0.74)_76%,rgba(20,20,22,0)_100%)] lg:pb-12 lg:pt-10">
          <div className="mx-auto max-w-[980px] px-4 text-center sm:px-6">
            <p className="type-kicker text-gallery-white">
              {pickText(SITE_COPY.hero.kicker, lang)}
            </p>
            <h1
              id="hero-heading"
              className="type-hero mx-auto mt-2 max-w-[16ch] text-gallery-white sm:mt-2.5"
            >
              {pickText(SITE_COPY.hero.headline, lang)}
            </h1>
            <p className="mx-auto mt-2.5 max-w-[48ch] text-[14px] leading-snug tracking-[-0.015em] text-control-gray sm:mt-3.5 sm:text-[17px] sm:leading-[1.45]">
              {pickText(SITE_COPY.hero.subheadline, lang)}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 sm:mt-5 sm:gap-3.5">
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-5 py-2 text-[14px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90 focus-visible:outline-gallery-white sm:px-6 sm:text-[15px]"
              >
                {pickText(SITE_COPY.hero.primaryCta, lang)}
              </Link>
              <Link
                href="/contact?topic=bulk"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-gallery-white/75 bg-[#141416]/75 px-5 py-2 text-[14px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-[#141416]/90 active:bg-[#141416] focus-visible:outline-gallery-white sm:px-6 sm:text-[15px]"
              >
                {pickText(SITE_COPY.hero.secondaryCta, lang)}
              </Link>
            </div>
          </div>
        </div>

        {/* Full Uncropped 16:9 Video: full-width aspect-video on mobile/tablet, full-bleed object-contain backdrop on desktop */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative my-auto aspect-video w-full overflow-hidden bg-[#141416] lg:absolute lg:inset-0 lg:my-0 lg:aspect-auto lg:h-full lg:w-full"
        >
          {videoError ? (
            <img
              src="/images/products/craft-atelier.jpg"
              alt=""
              width={1376}
              height={768}
              fetchPriority="high"
              className="h-full w-full object-contain object-center opacity-75"
            />
          ) : (
            <video
              ref={videoRef}
              src="/video/hero-showcase.mp4"
              width={1280}
              height={720}
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              disableRemotePlayback
              tabIndex={-1}
              className="h-full w-full object-contain object-center"
            />
          )}

          {/* Soft 16px edge blend on mobile/tablet so video edges melt into #141416 canvas */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-[linear-gradient(180deg,#141416_0%,rgba(20,20,22,0)_100%)] lg:hidden" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-[linear-gradient(0deg,#141416_0%,rgba(20,20,22,0)_100%)] lg:hidden" />
        </div>

        {/* Desktop-only open central window separating top header from bottom caption */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative z-10 hidden lg:block lg:min-h-[160px] lg:flex-1"
        />

        {/* Refined Centered Editorial Stage Signature (no control bar) */}
        <div className="relative z-10 w-full pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2.5 sm:pb-6 sm:pt-4 lg:bg-[linear-gradient(0deg,rgba(20,20,22,0.88)_0%,rgba(20,20,22,0.74)_68%,rgba(20,20,22,0)_100%)] lg:pb-8 lg:pt-12">
          <div className="mx-auto flex max-w-[640px] flex-col items-center px-5 text-center sm:px-6">
            <div className="inline-flex items-center gap-2.5 text-[12px] font-medium tracking-[0.04em] text-studio-mist">
              <span className="tabular-nums text-control-gray">
                {stageNumber}
              </span>
              <span
                aria-hidden="true"
                className="h-2.5 w-px bg-gallery-white/35"
              />
              <span>{stageLabel}</span>
            </div>

            <p
              key={currentStage.id}
              className="mt-1.5 max-w-[32ch] text-[15px] font-medium leading-snug tracking-[-0.015em] text-gallery-white sm:mt-2 sm:max-w-[42ch] sm:text-[18px]"
            >
              {pickText(currentStage.title, lang)}
            </p>

            <p className="mt-1 hidden max-w-[48ch] text-[13px] leading-relaxed text-control-gray lg:block">
              {pickText(currentStage.body, lang)}
            </p>

            {/* Whisper-thin 3-chapter hairline reflecting equal scroll thirds of the video */}
            {!reducedMotion && (
              <div
                aria-hidden="true"
                className="mt-3 flex items-center justify-center gap-2 sm:mt-3.5"
              >
                {stages.map((stage, idx) => (
                  <span
                    key={stage.id}
                    className="block h-[2px] w-10 overflow-hidden rounded-full bg-gallery-white/25 sm:w-12"
                  >
                    <span
                      ref={(node) => {
                        segmentRefs.current[idx] = node;
                      }}
                      className="block h-full w-full origin-left bg-gallery-white"
                      style={{
                        transform: idx === 0 ? "scaleX(0.08)" : "scaleX(0)",
                      }}
                    />
                  </span>
                ))}
              </div>
            )}

            {/* Quiet initial scroll cue that fades out cleanly once scrolling begins */}
            {!reducedMotion && (
              <p
                aria-live="polite"
                aria-hidden={videoReady && hasScrolled}
                className={`mt-2 text-[12px] tracking-[0.01em] text-control-gray transition-opacity duration-300 ${
                  !videoReady && !videoError
                    ? "opacity-100"
                    : hasScrolled
                      ? "pointer-events-none opacity-0"
                      : "opacity-100"
                }`}
              >
                {!videoReady && !videoError
                  ? lang === "ms"
                    ? "Memuatkan visual latar..."
                    : "Loading hero sequence..."
                  : pickText(SITE_COPY.hero.scrollHint, lang)}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
