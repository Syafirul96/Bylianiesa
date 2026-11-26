"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLanguage } from "@/context/LanguageContext";
import { SITE_COPY, pickText } from "@/data/content";

gsap.registerPlugin(ScrollTrigger);

export function HeroVideoSequence() {
  const { lang } = useLanguage();
  const trackRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const [activeStage, setActiveStage] = useState(0);
  const [isPlayingManual, setIsPlayingManual] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const stages = SITE_COPY.hero.stages;

  const seekVideoToFraction = useCallback((fraction: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
      return;
    }
    const clamped = Math.max(0, Math.min(0.995, fraction));
    video.currentTime = clamped * video.duration;
  }, []);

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
      if (video.currentTime === 0 && video.duration > 0) {
        video.currentTime = 0.01;
      }
    };

    if (video.readyState >= 1) {
      handleLoaded();
    }

    video.addEventListener("loadedmetadata", handleLoaded);
    video.addEventListener("canplay", handleLoaded);
    return () => {
      video.removeEventListener("loadedmetadata", handleLoaded);
      video.removeEventListener("canplay", handleLoaded);
    };
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    const video = videoRef.current;
    if (!track || !video || reducedMotion) return;

    let targetProgress = 0;
    let smoothedProgress = 0;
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

    const renderLoop = () => {
      if (!video.paused) {
        rafId = window.requestAnimationFrame(renderLoop);
        return;
      }

      const diff = targetProgress - smoothedProgress;
      if (Math.abs(diff) > 0.0005) {
        smoothedProgress += diff * 0.14;
        if (Number.isFinite(video.duration) && video.duration > 0) {
          const nextTime = smoothedProgress * (video.duration - 0.05);
          if (Math.abs(video.currentTime - nextTime) > 0.016) {
            video.currentTime = Math.max(0, Math.min(video.duration - 0.05, nextTime));
          }
        }
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${Math.max(
            0.04,
            Math.min(1, smoothedProgress)
          )})`;
        }
      }

      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);

    const trigger = ScrollTrigger.create({
      trigger: track,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        targetProgress = self.progress;
        updateStageFromProgress(self.progress);
      },
    });

    return () => {
      trigger.kill();
      window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const handleTogglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      if (video.currentTime >= video.duration - 0.15) {
        video.currentTime = 0;
      }
      try {
        await video.play();
        setIsPlayingManual(true);
      } catch {
        setIsPlayingManual(false);
      }
    } else {
      video.pause();
      setIsPlayingManual(false);
    }
  };

  const handleStageSelect = (index: number) => {
    const video = videoRef.current;
    if (video && !video.paused) {
      video.pause();
      setIsPlayingManual(false);
    }
    setActiveStage(index);
    const stage = stages[index];
    seekVideoToFraction(stage.timeFraction);
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${Math.max(
        0.08,
        stage.timeFraction
      )})`;
    }
  };

  const currentStage = stages[activeStage];

  return (
    <section className="bg-gallery-white">
      {/* Centered White Gallery Header (DESIGN.md Hero Product Stage) */}
      <div className="mx-auto max-w-[980px] px-4 pb-8 pt-12 text-center sm:px-6 sm:pt-16 lg:pb-12 lg:pt-20">
        <p className="type-kicker text-ink">
          {pickText(SITE_COPY.hero.kicker, lang)}
        </p>
        <h1 className="type-hero mx-auto mt-3 max-w-[16ch] text-ink">
          {pickText(SITE_COPY.hero.headline, lang)}
        </h1>
        <p className="type-body mx-auto mt-5 max-w-[54ch] text-slate">
          {pickText(SITE_COPY.hero.subheadline, lang)}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
          >
            {pickText(SITE_COPY.hero.primaryCta, lang)}
          </Link>
          <Link
            href="/contact"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-transparent px-6 py-2.5 text-[15px] font-medium tracking-[-0.01em] text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
          >
            {pickText(SITE_COPY.hero.secondaryCta, lang)}
          </Link>
        </div>
      </div>

      {/* Scroll-Scrubbed MP4 Exploded Hardware Sequence */}
      <div
        ref={trackRef}
        className={
          reducedMotion
            ? "mx-auto max-w-[1160px] px-4 pb-16 sm:px-6 lg:px-8 lg:pb-24"
            : "relative mx-auto max-w-[1160px] px-4 pb-16 sm:px-6 lg:px-8 lg:pb-24 min-h-[175vh] md:min-h-[220vh]"
        }
      >
        <div className={reducedMotion ? "" : "sticky top-[68px] pt-2"}>
          <div className="relative overflow-hidden rounded-[28px] bg-[#141416]">
            <video
              ref={videoRef}
              src="/video/hero-sequence.mp4"
              width={1280}
              height={720}
              muted
              playsInline
              preload="auto"
              onEnded={() => setIsPlayingManual(false)}
              aria-label={
                lang === "ms"
                  ? "Urutan video komponen keychain akrilik custom Bylianiesa yang terurai kepada bahagian perkakasan"
                  : "Exploded-view sequence video of Bylianiesa custom acrylic keychain and metal hardware"
              }
              className="block aspect-video w-full object-cover"
            />

            {!videoReady && (
              <div
                aria-live="polite"
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-studio-mist/90 text-[14px] text-ink"
              >
                {lang === "ms"
                  ? "Memuatkan urutan visual produk..."
                  : "Loading product sequence..."}
              </div>
            )}

            {/* Playback & Stage Progress Strip (Carousel Playback Control aesthetic) */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#1d1d1f]/95 px-4 py-3 text-gallery-white sm:px-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={
                    isPlayingManual
                      ? lang === "ms"
                        ? "Jeda urutan video"
                        : "Pause sequence video"
                      : lang === "ms"
                        ? "Mainkan urutan video"
                        : "Play sequence video"
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white/15 px-4 text-[13px] font-medium text-gallery-white transition-colors hover:bg-white/25 active:bg-white/30"
                >
                  {isPlayingManual ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="inline-flex gap-1"
                      >
                        <span className="h-3 w-1 rounded-xs bg-gallery-white" />
                        <span className="h-3 w-1 rounded-xs bg-gallery-white" />
                      </span>
                      <span>{lang === "ms" ? "Jeda" : "Pause"}</span>
                    </>
                  ) : (
                    <>
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M2.5 1.5L10.5 6L2.5 10.5V1.5Z" />
                      </svg>
                      <span>{lang === "ms" ? "Mainkan" : "Play"}</span>
                    </>
                  )}
                </button>

                <span className="hidden text-[13px] text-white/80 sm:inline">
                  {reducedMotion
                    ? lang === "ms"
                      ? "Pilih tahap komponen di bawah"
                      : "Select a breakdown stage below"
                    : pickText(SITE_COPY.hero.scrollHint, lang)}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="h-1 w-24 overflow-hidden rounded-full bg-white/20 sm:w-32"
                >
                  <div
                    ref={progressBarRef}
                    className="h-full w-full origin-left rounded-full bg-gallery-white"
                    style={{ transform: "scaleX(0.08)" }}
                  />
                </div>
                <span className="text-[12px] font-medium tabular-nums text-white/90">
                  0{activeStage + 1} / 0{stages.length}
                </span>
              </div>
            </div>
          </div>

          {/* Floating Gallery Callout & Stage Selector (shadowless 28px card with hairline) */}
          <div className="mt-4 grid grid-cols-1 gap-4 rounded-[28px] border border-hairline-silver bg-gallery-white p-5 sm:p-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6">
              <p className="text-[12px] font-semibold tracking-[-0.01em] text-launch-orange">
                {pickText(currentStage.tag, lang)}
              </p>
              <h2 className="mt-1 text-[20px] font-semibold leading-tight tracking-[-0.015em] text-ink sm:text-[24px]">
                {pickText(currentStage.title, lang)}
              </h2>
              <p className="type-body-small mt-1.5 text-slate">
                {pickText(currentStage.body, lang)}
              </p>
            </div>

            <div
              role="group"
              aria-label={pickText(SITE_COPY.hero.sequenceStageLabel, lang)}
              className="flex flex-wrap gap-2 lg:col-span-6 lg:justify-end"
            >
              {stages.map((stage, idx) => {
                const isSelected = idx === activeStage;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => handleStageSelect(idx)}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] rounded-full px-4 py-2 text-[13px] font-medium transition-colors ${
                      isSelected
                        ? "bg-ink text-gallery-white"
                        : "border border-steel/70 bg-gallery-white text-ink hover:bg-studio-mist active:bg-control-gray"
                    }`}
                  >
                    {pickText(stage.tag, lang)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
