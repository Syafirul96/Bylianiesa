"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLanguage } from "@/context/LanguageContext";
import { SITE_COPY, pickText } from "@/data/content";

gsap.registerPlugin(ScrollTrigger);

export function HeroVideoSequence() {
  const { lang } = useLanguage();
  const trackRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [activeStage, setActiveStage] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const stages = SITE_COPY.hero.stages;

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
      if (
        video.currentTime === 0 &&
        Number.isFinite(video.duration) &&
        video.duration > 0
      ) {
        video.currentTime = 0.01;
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
          // Browser blocked priming play; scroll-seek will proceed once loaded.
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

    let targetProgress = 0;
    let smoothedProgress = 0;
    let lastSeekAt = 0;
    let rafId = 0;

    const updateStageFromProgress = (progress: number) => {
      if (progress < 0.28) {
        setActiveStage((prev) => (prev === 0 ? prev : 0));
      } else if (progress < 0.68) {
        setActiveStage((prev) => (prev === 1 ? prev : 1));
      } else {
        setActiveStage((prev) => (prev === 2 ? prev : 2));
      }
    };

    const renderLoop = (now: number) => {
      const diff = targetProgress - smoothedProgress;
      if (Math.abs(diff) > 0.0005) {
        smoothedProgress += diff * 0.14;
        if (
          video.readyState >= 1 &&
          Number.isFinite(video.duration) &&
          video.duration > 0
        ) {
          const maxTime = Math.max(0, video.duration - 0.05);
          const nextTime = Math.max(0, Math.min(maxTime, smoothedProgress * maxTime));
          const canSeek = !video.seeking || now - lastSeekAt > 180;
          if (canSeek && Math.abs(video.currentTime - nextTime) > 0.016) {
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
        targetProgress = self.progress;
        updateStageFromProgress(self.progress);
      },
    });

    targetProgress = trigger.progress;
    smoothedProgress = trigger.progress;
    updateStageFromProgress(trigger.progress);

    return () => {
      trigger.kill();
      window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const currentStage = stages[activeStage];

  return (
    <section
      ref={trackRef}
      aria-labelledby="hero-heading"
      className={
        reducedMotion
          ? "relative w-full bg-[#141416] min-h-[calc(100dvh-3.5rem)]"
          : "relative w-full bg-[#141416] min-h-[240svh] sm:min-h-[275svh]"
      }
    >
      {/* Full-viewport sticky hero stage with scroll-scrubbed full-bleed background video */}
      <div
        className={
          reducedMotion
            ? "relative flex min-h-[calc(100dvh-3.5rem)] w-full flex-col justify-between overflow-x-clip"
            : "sticky top-14 flex min-h-[calc(100dvh-3.5rem)] w-full flex-col justify-between overflow-x-clip"
        }
      >
        {/* Background Video Layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden bg-[#141416]"
        >
          {videoError ? (
            <img
              src="/images/products/craft-atelier.jpg"
              alt=""
              width={1600}
              height={900}
              fetchPriority="high"
              className="h-full w-full object-cover object-center opacity-70"
            />
          ) : (
            <video
              ref={videoRef}
              src="/video/hero-sequence.mp4"
              width={1280}
              height={720}
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              disableRemotePlayback
              tabIndex={-1}
              className="h-full w-full object-cover object-center"
            />
          )}

          {/* Subtle base veil so bright highlights never overpower foreground edges */}
          <div className="absolute inset-0 bg-[#141416]/15" />
        </div>

        {/* Top Editorial Copy & CTAs backed by contrast-verified top scrim (WCAG AA >= 5.8:1) */}
        <div className="relative z-10 w-full bg-[linear-gradient(180deg,rgba(20,20,22,0.84)_0%,rgba(20,20,22,0.74)_76%,rgba(20,20,22,0)_100%)] pb-14 pt-8 sm:pb-20 sm:pt-12 lg:pt-16">
          <div className="mx-auto max-w-[980px] px-4 text-center sm:px-6">
            <p className="type-kicker text-gallery-white">
              {pickText(SITE_COPY.hero.kicker, lang)}
            </p>
            <h1
              id="hero-heading"
              className="type-hero mx-auto mt-3 max-w-[16ch] text-gallery-white"
            >
              {pickText(SITE_COPY.hero.headline, lang)}
            </h1>
            <p className="type-body mx-auto mt-4 max-w-[52ch] text-control-gray sm:mt-5">
              {pickText(SITE_COPY.hero.subheadline, lang)}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:mt-7 sm:gap-4">
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90 focus-visible:outline-gallery-white"
              >
                {pickText(SITE_COPY.hero.primaryCta, lang)}
              </Link>
              <Link
                href="/contact"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-gallery-white/75 bg-[#141416]/75 px-6 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-[#141416]/90 active:bg-[#141416] focus-visible:outline-gallery-white"
              >
                {pickText(SITE_COPY.hero.secondaryCta, lang)}
              </Link>
            </div>
          </div>
        </div>

        {/* Open central window so the full-bleed keychain video stays unobstructed */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative z-10 min-h-[120px] flex-1 sm:min-h-[160px]"
        />

        {/* Quiet Scroll-Synced Stage Caption backed by bottom scrim (no control bar) */}
        <div className="relative z-10 w-full bg-[linear-gradient(0deg,rgba(20,20,22,0.84)_0%,rgba(20,20,22,0.72)_68%,rgba(20,20,22,0)_100%)] pb-6 pt-12 sm:pb-8">
          <div className="mx-auto flex max-w-[1160px] flex-col gap-1.5 px-4 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-8">
            <div>
              <p className="text-[12px] font-semibold tracking-[-0.01em] text-studio-mist">
                {pickText(currentStage.tag, lang)}
              </p>
              <p className="mt-0.5 text-[15px] font-medium leading-snug tracking-[-0.015em] text-gallery-white sm:text-[17px]">
                {pickText(currentStage.title, lang)}
              </p>
            </div>

            {!reducedMotion && (
              <p
                aria-live="polite"
                className="text-[13px] font-normal text-control-gray sm:text-right"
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
