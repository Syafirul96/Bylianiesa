"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { SITE_COPY, TIKTOK_URL, pickText } from "@/data/content";
import { demuxMp4VideoTrack } from "@/lib/mp4Demuxer";

const HERO_VIDEO_URL = "/video/hero-showcase.mp4?v=2";
// Fixed 260svh scroll runway for the 3.0s (72-frame) showcase sequence so there is
// zero layout shift when media metadata arrives.
const RUNWAY_SVH = 260;
// Reach 100% of sequence frames by 90% of scroll runway, holding the final frame
// for the last 10% before releasing to the next section.
const COMPLETION_SCROLL_RATIO = 0.9;
// Time-normalized smoothing rate (higher = snappier, lower = softer glide).
// Produces identical silky feel on 60Hz, 90Hz, and 120Hz mobile/desktop displays.
const SMOOTHING_LAMBDA = 16;

type RenderMode = "canvas" | "video" | "error";

function supportsWebCodecs(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof VideoDecoder !== "undefined" &&
    typeof EncodedVideoChunk !== "undefined" &&
    typeof createImageBitmap !== "undefined"
  );
}

function getTargetDecodeSize(
  sourceWidth: number,
  sourceHeight: number
): { width: number; height: number } {
  const isCompactViewport = window.innerWidth <= 900;
  if (!isCompactViewport) {
    return { width: sourceWidth, height: sourceHeight };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const targetWidth =
    typeof nav.deviceMemory === "number" && nav.deviceMemory <= 4 ? 640 : 720;
  const clampedWidth = Math.min(sourceWidth, targetWidth);
  const clampedHeight = Math.round((clampedWidth * sourceHeight) / sourceWidth);
  return { width: clampedWidth, height: clampedHeight };
}

export function HeroVideoSequence() {
  const { lang } = useLanguage();
  const trackRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const segmentRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const framesRef = useRef<Array<ImageBitmap | undefined>>([]);
  const totalFramesRef = useRef(72);
  const currentFrameIndexRef = useRef(0);
  const lastDrawnFrameRef = useRef(-1);
  const forceRedrawRef = useRef(false);
  const isPrimingVideoRef = useRef(false);

  const [renderMode, setRenderMode] = useState<RenderMode>("canvas");
  const [activeStage, setActiveStage] = useState(0);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const stages = SITE_COPY.hero.stages;
  const stageCount = stages.length;

  // Watch prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);

    const onChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Re-decode cleanly if Safari restores this page from bfcache after pagehide freed bitmaps
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && framesRef.current.length === 0) {
        setReloadNonce((n) => n + 1);
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // Paint an ImageBitmap as a full-stage background with frame-exact vertical edge feathering.
  // Portrait viewports open tighter on the assembled keychain and smoothly pull back as parts separate
  // so all five pieces remain visible while foreground copy sits cleanly in front.
  const paintCanvasFrame = (frameIndex: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const frames = framesRef.current;
    if (frames.length === 0) return;

    const clampedIdx = Math.max(0, Math.min(frames.length - 1, frameIndex));
    let bitmap = frames[clampedIdx];
    if (!bitmap) {
      for (let i = clampedIdx - 1; i >= 0; i -= 1) {
        if (frames[i]) {
          bitmap = frames[i];
          break;
        }
      }
    }
    if (!bitmap) {
      for (let i = clampedIdx + 1; i < frames.length; i += 1) {
        if (frames[i]) {
          bitmap = frames[i];
          break;
        }
      }
    }
    if (!bitmap) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    if (cw === 0 || ch === 0) return;

    ctx.clearRect(0, 0, cw, ch);

    const progress = frames.length > 1 ? clampedIdx / (frames.length - 1) : 0;
    const containScale = Math.min(cw / bitmap.width, ch / bitmap.height);
    const coverScale = Math.max(cw / bitmap.width, ch / bitmap.height);
    const isPortrait = cw < ch;

    let scale: number;
    let drawW: number;
    let drawH: number;
    let drawX: number;
    let drawY: number;

    if (!isPortrait) {
      scale = Math.min(coverScale, containScale * 1.22);
      drawW = bitmap.width * scale;
      drawH = bitmap.height * scale;
      drawX = (cw - drawW) * 0.5;
      drawY = (ch - drawH) * 0.5;
    } else {
      const revealT = 1 - Math.pow(1 - progress, 2.2);
      const portraitZoom = 1.48 + (1.28 - 1.48) * revealT;
      const maxHeightScale = (ch * 0.62) / bitmap.height;
      scale = Math.min(
        coverScale,
        Math.max(
          containScale * 1.24,
          Math.min(containScale * portraitZoom, maxHeightScale)
        )
      );
      drawW = bitmap.width * scale;
      drawH = bitmap.height * scale;
      drawX = (cw - drawW) * 0.5;
      const targetCenterY = ch * (0.58 - 0.01 * revealT);
      const rawDrawY = targetCenterY - drawH * 0.5;
      drawY =
        drawH > ch * 0.62
          ? (ch - drawH) * 0.52
          : Math.max(ch * 0.24, Math.min(rawDrawY, ch * 0.92 - drawH));
    }

    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(bitmap, drawX, drawY, drawW, drawH);

    // Softly feather top and bottom edges of the drawn frame into the studio atmosphere.
    // Fill the full canvas so subpixel fractional drawY values on high-DPR screens never leave a 1px seam.
    const featherGrad = ctx.createLinearGradient(0, drawY, 0, drawY + drawH);
    featherGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
    featherGrad.addColorStop(0.1, "rgba(0, 0, 0, 1)");
    featherGrad.addColorStop(0.89, "rgba(0, 0, 0, 1)");
    featherGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = featherGrad;
    ctx.fillRect(0, 0, cw, ch);

    if (drawW < cw - 2) {
      const horizGrad = ctx.createLinearGradient(drawX, 0, drawX + drawW, 0);
      horizGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
      horizGrad.addColorStop(0.08, "rgba(0, 0, 0, 1)");
      horizGrad.addColorStop(0.92, "rgba(0, 0, 0, 1)");
      horizGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = horizGrad;
      ctx.fillRect(0, 0, cw, ch);
    }

    ctx.globalCompositeOperation = "source-over";

    lastDrawnFrameRef.current = clampedIdx;
    forceRedrawRef.current = false;
  };

  // Primary engine: fetch faststart MP4 + decode frames via WebCodecs VideoDecoder -> canvas.
  // Bypasses iOS Safari autoplay/gesture locks on refresh/new open and eliminates Android GOP seek stutter.
  useEffect(() => {
    if (renderMode !== "canvas") return;
    if (!supportsWebCodecs()) {
      setRenderMode("video");
      return;
    }

    let cancelled = false;
    const abortController = new AbortController();
    let activeDecoder: VideoDecoder | null = null;
    let scratchCanvas: HTMLCanvasElement | null = null;

    const releaseBitmaps = () => {
      const existing = framesRef.current;
      for (let i = 0; i < existing.length; i += 1) {
        existing[i]?.close();
      }
      framesRef.current = [];
      lastDrawnFrameRef.current = -1;
      if (scratchCanvas) {
        scratchCanvas.width = 0;
        scratchCanvas.height = 0;
        scratchCanvas = null;
      }
    };

    const onPageHide = () => {
      cancelled = true;
      abortController.abort();
      try {
        if (activeDecoder && activeDecoder.state !== "closed") {
          activeDecoder.close();
        }
      } catch {
        // Ignore decoder close errors during pagehide.
      }
      releaseBitmaps();
    };
    window.addEventListener("pagehide", onPageHide);

    const decodeSequence = async () => {
      try {
        const response = await fetch(HERO_VIDEO_URL, {
          signal: abortController.signal,
          cache: "default",
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const buffer = await response.arrayBuffer();
        if (cancelled) return;

        const track = demuxMp4VideoTrack(buffer);
        if (track.samples.length === 0) {
          throw new Error("Empty MP4 video track");
        }

        const primaryConfig: VideoDecoderConfig = {
          codec: track.codec,
          description: track.description,
          codedWidth: track.width,
          codedHeight: track.height,
          optimizeForLatency: true,
        };
        const minimalConfig: VideoDecoderConfig = {
          codec: track.codec,
          description: track.description,
        };

        let chosenConfig: VideoDecoderConfig | null = null;
        try {
          const support = await VideoDecoder.isConfigSupported(primaryConfig);
          if (support.supported) {
            chosenConfig = primaryConfig;
          }
        } catch {
          // Retry minimal config below.
        }
        if (!chosenConfig) {
          try {
            const support = await VideoDecoder.isConfigSupported(minimalConfig);
            if (support.supported) {
              chosenConfig = minimalConfig;
            }
          } catch {
            // Fall through to video fallback.
          }
        }
        if (cancelled) return;
        if (!chosenConfig) {
          setRenderMode("video");
          return;
        }

        const samplesToDecode = reducedMotion
          ? track.samples.slice(0, 1)
          : track.samples;
        totalFramesRef.current = samplesToDecode.length;
        releaseBitmaps();
        framesRef.current = new Array<ImageBitmap | undefined>(
          samplesToDecode.length
        );

        const { width: targetW, height: targetH } = getTargetDecodeSize(
          track.width,
          track.height
        );
        scratchCanvas = document.createElement("canvas");
        scratchCanvas.width = targetW;
        scratchCanvas.height = targetH;
        const scratchCtx = scratchCanvas.getContext("2d", {
          willReadFrequently: true,
          alpha: false,
        });
        if (!scratchCtx) {
          setRenderMode("video");
          return;
        }

        let outputIndex = 0;
        let decodedCount = 0;
        let decoderFailed = false;
        const bitmapJobs: Promise<void>[] = [];

        const decoder = new VideoDecoder({
          output: (frame) => {
            const idx = outputIndex;
            outputIndex += 1;
            let pixelData: ImageData | null = null;
            try {
              if (!cancelled && idx < samplesToDecode.length) {
                scratchCtx.drawImage(frame, 0, 0, targetW, targetH);
                pixelData = scratchCtx.getImageData(0, 0, targetW, targetH);
              }
            } finally {
              // Immediately release hardware VideoFrame so Android MediaCodec / iOS VideoToolbox never stalls.
              frame.close();
            }

            if (!pixelData || cancelled) return;
            const job = createImageBitmap(pixelData)
              .then((bitmap) => {
                if (cancelled) {
                  bitmap.close();
                  return;
                }
                framesRef.current[idx] = bitmap;
                decodedCount += 1;
                if (idx === 0) {
                  setVideoReady(true);
                  forceRedrawRef.current = true;
                  paintCanvasFrame(currentFrameIndexRef.current);
                } else if (
                  idx === currentFrameIndexRef.current ||
                  lastDrawnFrameRef.current < 0
                ) {
                  forceRedrawRef.current = true;
                  paintCanvasFrame(currentFrameIndexRef.current);
                }
              })
              .catch(() => {
                // Skip single-frame conversion error; nearest decoded frame is shown.
              });
            bitmapJobs.push(job);
          },
          error: () => {
            decoderFailed = true;
          },
        });
        activeDecoder = decoder;

        decoder.configure(chosenConfig);

        const bytes = new Uint8Array(buffer);
        for (let i = 0; i < samplesToDecode.length; i += 1) {
          if (cancelled || decoderFailed) break;
          // Backpressure guard keeps hardware decoder queue small on low-RAM Android devices.
          while (decoder.decodeQueueSize >= 10 && !cancelled && !decoderFailed) {
            await new Promise((resolve) => window.setTimeout(resolve, 4));
          }
          if (cancelled || decoderFailed) break;
          const s = samplesToDecode[i];
          decoder.decode(
            new EncodedVideoChunk({
              type: s.isKeyframe ? "key" : "delta",
              timestamp: s.timestampUs,
              duration: s.durationUs,
              data: bytes.subarray(s.offset, s.offset + s.size),
            })
          );
        }

        if (!cancelled && !decoderFailed) {
          await decoder.flush();
        }
        if (decoder.state !== "closed") {
          decoder.close();
        }
        activeDecoder = null;

        await Promise.all(bitmapJobs);

        if (scratchCanvas) {
          scratchCanvas.width = 0;
          scratchCanvas.height = 0;
          scratchCanvas = null;
        }

        if (cancelled) return;
        if (decoderFailed || decodedCount === 0) {
          releaseBitmaps();
          setRenderMode("video");
          return;
        }

        setVideoReady(true);
        forceRedrawRef.current = true;
        paintCanvasFrame(currentFrameIndexRef.current);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        releaseBitmaps();
        setRenderMode("video");
      }
    };

    void decodeSequence();

    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", onPageHide);
      abortController.abort();
      try {
        if (activeDecoder && activeDecoder.state !== "closed") {
          activeDecoder.close();
        }
      } catch {
        // Ignore close error on teardown.
      }
      releaseBitmaps();
    };
  }, [renderMode, reducedMotion, reloadNonce]);

  // Keep canvas backing resolution crisp on resize/orientation change
  useEffect(() => {
    if (renderMode !== "canvas") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.round(rect.width * dpr);
      const nextH = Math.round(rect.height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
        forceRedrawRef.current = true;
        paintCanvasFrame(currentFrameIndexRef.current);
      }
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(canvas);
    window.addEventListener("resize", syncCanvasSize, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncCanvasSize);
    };
  }, [renderMode]);

  // Fallback <video> readiness & anti-autoplay guard (only active if WebCodecs is unavailable)
  useEffect(() => {
    if (renderMode !== "video") return;
    const video = videoRef.current;
    if (!video) return;

    const handleLoaded = () => {
      video.pause();
      setVideoReady(true);
      if (Number.isFinite(video.duration) && video.duration > 0 && video.currentTime === 0) {
        video.currentTime = 0.01;
      }
    };

    const handleError = () => {
      setRenderMode("error");
      setVideoReady(false);
    };

    const handlePlayGuard = () => {
      if (!isPrimingVideoRef.current) {
        video.pause();
      }
    };

    const primeOnFirstTouch = () => {
      if (video.readyState >= 2) {
        video.pause();
        return;
      }
      isPrimingVideoRef.current = true;
      video
        .play()
        .then(() => {
          video.pause();
          isPrimingVideoRef.current = false;
        })
        .catch(() => {
          isPrimingVideoRef.current = false;
        });
    };

    if (video.readyState >= 1) {
      handleLoaded();
    } else {
      video.load();
    }

    video.addEventListener("loadedmetadata", handleLoaded);
    video.addEventListener("loadeddata", handleLoaded);
    video.addEventListener("canplay", handleLoaded);
    video.addEventListener("play", handlePlayGuard);
    video.addEventListener("error", handleError);
    window.addEventListener("touchstart", primeOnFirstTouch, {
      once: true,
      passive: true,
    });

    return () => {
      video.removeEventListener("loadedmetadata", handleLoaded);
      video.removeEventListener("loadeddata", handleLoaded);
      video.removeEventListener("canplay", handleLoaded);
      video.removeEventListener("play", handlePlayGuard);
      video.removeEventListener("error", handleError);
      window.removeEventListener("touchstart", primeOnFirstTouch);
    };
  }, [renderMode]);

  // Demand-driven live getBoundingClientRect() scroll tracking + frame-rate-independent smooth scrub.
  // Wakes on scroll/resize/visibility and stops rAF once settled so idle pages and lower sections
  // (such as Highlights MP4 playback) incur zero continuous main-thread or layout overhead.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || reducedMotion) return;

    let rafId = 0;
    let lastNow = performance.now();
    let initialized = false;
    let smoothedProgress = 0;
    let lastVisualProgress = -1;
    let lastHasScrolled: boolean | null = null;
    let lastSeekedVideoTime = -1;
    let lastSeekAt = 0;

    const readTargetProgress = () => {
      const rect = track.getBoundingClientRect();
      const headerEl = document.querySelector("header");
      const stickyTop = headerEl
        ? Math.round(headerEl.getBoundingClientRect().height)
        : 57;
      const viewportH = window.visualViewport?.height ?? window.innerHeight;
      const stageH =
        stageRef.current?.offsetHeight ?? Math.max(1, viewportH - stickyTop);
      const scrollable = Math.max(1, track.offsetHeight - stageH);
      const scrolled = Math.max(0, stickyTop - rect.top);
      const scrollProgress = Math.max(0, Math.min(1, scrolled / scrollable));
      return {
        scrollProgress,
        targetProgress: Math.max(
          0,
          Math.min(1, scrollProgress / COMPLETION_SCROLL_RATIO)
        ),
      };
    };

    const updateVisualProgress = (videoProgress: number, scrollProgress: number) => {
      const nextHasScrolled = scrollProgress > 0.025;
      if (lastHasScrolled !== nextHasScrolled) {
        lastHasScrolled = nextHasScrolled;
        setHasScrolled(nextHasScrolled);
      }

      const clamped = Math.max(0, Math.min(1, videoProgress));
      if (Math.abs(clamped - lastVisualProgress) < 0.0002) {
        return;
      }
      lastVisualProgress = clamped;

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

    const tick = (now: number) => {
      rafId = 0;
      if (document.visibilityState === "hidden") return;

      const { scrollProgress, targetProgress } = readTargetProgress();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      let needsNextFrame = false;

      if (!initialized) {
        smoothedProgress = targetProgress;
        initialized = true;
      } else {
        const diff = targetProgress - smoothedProgress;
        if (Math.abs(diff) < 0.0005 || targetProgress >= 0.998 || targetProgress <= 0.002) {
          smoothedProgress = targetProgress;
        } else {
          const alpha = 1 - Math.exp(-SMOOTHING_LAMBDA * dt);
          smoothedProgress += diff * alpha;
          if (Math.abs(targetProgress - smoothedProgress) >= 0.0005) {
            needsNextFrame = true;
          } else {
            smoothedProgress = targetProgress;
          }
        }
      }

      updateVisualProgress(smoothedProgress, scrollProgress);

      if (renderMode === "canvas") {
        const frameCount = Math.max(1, totalFramesRef.current);
        const frameIndex = Math.round(smoothedProgress * (frameCount - 1));
        currentFrameIndexRef.current = frameIndex;
        if (
          framesRef.current.length > 0 &&
          (frameIndex !== lastDrawnFrameRef.current || forceRedrawRef.current)
        ) {
          paintCanvasFrame(frameIndex);
        }
      } else if (renderMode === "video") {
        const video = videoRef.current;
        if (
          video &&
          video.readyState >= 1 &&
          Number.isFinite(video.duration) &&
          video.duration > 0
        ) {
          if (!video.paused && !isPrimingVideoRef.current) {
            video.pause();
          }
          const maxTime = Math.max(0, video.duration - 0.02);
          const nextTime = Math.max(
            0,
            Math.min(maxTime, smoothedProgress * maxTime)
          );
          const needsSeek =
            lastSeekedVideoTime < 0 ||
            Math.abs(lastSeekedVideoTime - nextTime) > 0.012;
          const canSeek = !video.seeking || now - lastSeekAt > 120;
          if (needsSeek) {
            if (canSeek) {
              video.currentTime = nextTime;
              lastSeekedVideoTime = nextTime;
              lastSeekAt = now;
            } else {
              needsNextFrame = true;
            }
          }
        }
      }

      if (needsNextFrame) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (rafId !== 0 || document.visibilityState === "hidden") return;
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        scheduleTick();
      }
    };

    scheduleTick();

    const visualViewport = window.visualViewport;
    const videoEl = renderMode === "video" ? videoRef.current : null;

    window.addEventListener("scroll", scheduleTick, { passive: true });
    window.addEventListener("resize", scheduleTick, { passive: true });
    visualViewport?.addEventListener("resize", scheduleTick, { passive: true });
    visualViewport?.addEventListener("scroll", scheduleTick, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    if (videoEl) {
      videoEl.addEventListener("loadedmetadata", scheduleTick);
      videoEl.addEventListener("canplay", scheduleTick);
      videoEl.addEventListener("seeked", scheduleTick);
    }

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", scheduleTick);
      window.removeEventListener("resize", scheduleTick);
      visualViewport?.removeEventListener("resize", scheduleTick);
      visualViewport?.removeEventListener("scroll", scheduleTick);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (videoEl) {
        videoEl.removeEventListener("loadedmetadata", scheduleTick);
        videoEl.removeEventListener("canplay", scheduleTick);
        videoEl.removeEventListener("seeked", scheduleTick);
      }
    };
  }, [reducedMotion, renderMode, stageCount]);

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
      style={reducedMotion ? undefined : { minHeight: `${RUNWAY_SVH}svh` }}
      className={
        reducedMotion
          ? "relative w-full bg-[#121215] min-h-[calc(100dvh-57px)]"
          : "relative w-full bg-[#121215]"
      }
    >
      {/* Full-viewport sticky hero stage sized flush beneath the 57px header (56px bar + 1px border) */}
      <div
        ref={stageRef}
        className={
          reducedMotion
            ? "relative flex min-h-[calc(100dvh-57px)] w-full flex-col justify-between overflow-x-clip bg-[#121215]"
            : "sticky top-[57px] flex min-h-[calc(100dvh-57px)] w-full flex-col justify-between overflow-x-clip bg-[#121215]"
        }
      >
        {/* Subtle brand-derived craft-studio ambient light washes (blush rose, champagne gold,
            studio sky & soft mint from Bylianiesa charms/clasps) shifting gently with scroll stage */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
        >
          {/* Stage 01 wash: warm blush rose upper-left, champagne gold upper-right, soft sky-mint below */}
          <div
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              activeStage === 0 || reducedMotion ? "opacity-100" : "opacity-0"
            }`}
            style={{
              backgroundImage: [
                "radial-gradient(64% 48% at 14% 12%, rgba(236, 140, 172, 0.22) 0%, rgba(236, 140, 172, 0) 70%)",
                "radial-gradient(60% 46% at 86% 16%, rgba(234, 178, 104, 0.19) 0%, rgba(234, 178, 104, 0) 68%)",
                "radial-gradient(58% 44% at 22% 92%, rgba(88, 170, 232, 0.21) 0%, rgba(88, 170, 232, 0) 70%)",
                "radial-gradient(54% 42% at 80% 88%, rgba(112, 206, 180, 0.17) 0%, rgba(112, 206, 180, 0) 68%)",
              ].join(", "),
            }}
          />

          {/* Stage 02 wash: cool studio sky upper-left, warm champagne right, blush rose lower-left */}
          <div
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              activeStage === 1 && !reducedMotion ? "opacity-100" : "opacity-0"
            }`}
            style={{
              backgroundImage: [
                "radial-gradient(62% 48% at 18% 14%, rgba(88, 170, 232, 0.21) 0%, rgba(88, 170, 232, 0) 70%)",
                "radial-gradient(60% 46% at 84% 20%, rgba(234, 178, 104, 0.20) 0%, rgba(234, 178, 104, 0) 68%)",
                "radial-gradient(58% 44% at 22% 88%, rgba(236, 140, 172, 0.20) 0%, rgba(236, 140, 172, 0) 70%)",
                "radial-gradient(54% 42% at 78% 86%, rgba(112, 206, 180, 0.18) 0%, rgba(112, 206, 180, 0) 68%)",
              ].join(", "),
            }}
          />

          {/* Stage 03 wash: balanced pastel mint, blush rose, and champagne craft palette */}
          <div
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              activeStage === 2 && !reducedMotion ? "opacity-100" : "opacity-0"
            }`}
            style={{
              backgroundImage: [
                "radial-gradient(64% 48% at 16% 16%, rgba(112, 206, 180, 0.21) 0%, rgba(112, 206, 180, 0) 70%)",
                "radial-gradient(60% 46% at 84% 14%, rgba(236, 140, 172, 0.21) 0%, rgba(236, 140, 172, 0) 68%)",
                "radial-gradient(58% 44% at 28% 90%, rgba(234, 178, 104, 0.19) 0%, rgba(234, 178, 104, 0) 70%)",
                "radial-gradient(56% 42% at 78% 90%, rgba(88, 170, 232, 0.20) 0%, rgba(88, 170, 232, 0) 68%)",
              ].join(", "),
            }}
          />
        </div>

        {/* Full-stage MP4 background layer behind foreground copy across all viewports */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] h-full w-full overflow-hidden"
        >
          {renderMode === "error" ? (
            <img
              src="/images/products/craft-atelier.jpg"
              alt=""
              width={1376}
              height={768}
              fetchPriority="high"
              className="hero-media-feather h-full w-full object-contain object-[50%_76%] opacity-75 lg:object-cover lg:object-center"
            />
          ) : renderMode === "video" ? (
            <video
              ref={videoRef}
              src={HERO_VIDEO_URL}
              width={1280}
              height={720}
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              disableRemotePlayback
              tabIndex={-1}
              className="hero-media-feather h-full w-full object-contain object-[50%_76%] lg:object-cover lg:object-center"
            />
          ) : (
            <canvas
              ref={canvasRef}
              width={1280}
              height={720}
              className={`block h-full w-full transition-opacity duration-300 ${
                videoReady ? "opacity-100" : "opacity-0"
              }`}
            />
          )}
        </div>

        {/* Subtle peripheral color veil so wide viewports keep soft edge warmth without tinting center product */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] hidden lg:block"
          style={{
            backgroundImage: [
              "radial-gradient(48% 36% at 10% 10%, rgba(236, 140, 172, 0.14) 0%, rgba(236, 140, 172, 0) 70%)",
              "radial-gradient(48% 36% at 90% 12%, rgba(234, 178, 104, 0.13) 0%, rgba(234, 178, 104, 0) 70%)",
              "radial-gradient(46% 34% at 16% 92%, rgba(88, 170, 232, 0.13) 0%, rgba(88, 170, 232, 0) 70%)",
              "radial-gradient(46% 34% at 86% 90%, rgba(112, 206, 180, 0.11) 0%, rgba(112, 206, 180, 0) 70%)",
            ].join(", "),
          }}
        />

        {/* Top Editorial Copy & CTAs in front of the background video (>= 6.64:1 AA even over bright frames) */}
        <div className="relative z-10 w-full bg-[linear-gradient(180deg,rgba(18,18,21,0.88)_0%,rgba(18,18,21,0.74)_76%,rgba(18,18,21,0)_100%)] pb-4 pt-3 sm:pb-8 sm:pt-6 lg:pb-10 lg:pt-9">
          <div className="mx-auto max-w-[980px] px-4 text-center sm:px-6">
            <p className="type-kicker text-gallery-white">
              {pickText(SITE_COPY.hero.kicker, lang)}
            </p>
            <h1
              id="hero-heading"
              className="type-hero mx-auto mt-1.5 max-w-[16ch] text-gallery-white sm:mt-2.5"
            >
              {pickText(SITE_COPY.hero.headline, lang)}
            </h1>
            <p className="mx-auto mt-2 max-w-[48ch] text-[14px] leading-snug tracking-[-0.015em] text-control-gray sm:mt-3.5 sm:text-[17px] sm:leading-[1.45]">
              {pickText(SITE_COPY.hero.subheadline, lang)}
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:mt-5 sm:gap-3.5">
              <a
                href={TIKTOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-4 py-2 text-[13px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90 focus-visible:outline-gallery-white sm:px-6 sm:text-[15px]"
              >
                {pickText(SITE_COPY.hero.primaryCta, lang)}
              </a>
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-gallery-white/75 bg-[#121215]/70 px-4 py-2 text-[13px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-[#121215]/90 active:bg-[#121215] focus-visible:outline-gallery-white sm:px-6 sm:text-[15px]"
              >
                {pickText(SITE_COPY.hero.secondaryCta, lang)}
              </Link>
            </div>
          </div>
        </div>

        {/* Open central showcase window separating top copy from foreground bottom caption */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative z-10 min-h-[72px] flex-1 sm:min-h-[120px] lg:min-h-[160px]"
        />

        {/* Centered Editorial Stage Signature overlaid in front of lower hero video */}
        <div className="relative z-10 w-full bg-[linear-gradient(0deg,rgba(18,18,21,0.92)_0%,rgba(18,18,21,0.74)_66%,rgba(18,18,21,0)_100%)] pb-[max(1rem,env(safe-area-inset-bottom))] pt-6 sm:pb-6 sm:pt-10 lg:pb-8 lg:pt-12">
          <div className="mx-auto flex max-w-[640px] flex-col items-center px-5 text-center sm:px-6">
            <div className="inline-flex items-center gap-2.5 text-[12px] font-medium tracking-[0.04em] text-studio-mist">
              <span className="tabular-nums text-control-gray">
                {stageNumber}
              </span>
              <span
                aria-hidden="true"
                className="h-2.5 w-px bg-gallery-white/40"
              />
              <span>{stageLabel}</span>
            </div>

            <p
              key={currentStage.id}
              className="hero-stage-caption mt-1 max-w-[32ch] text-[15px] font-medium leading-snug tracking-[-0.015em] text-gallery-white sm:mt-2 sm:max-w-[42ch] sm:text-[18px]"
            >
              {pickText(currentStage.title, lang)}
            </p>

            <p className="mt-1 hidden max-w-[48ch] text-[13px] leading-relaxed text-control-gray lg:block">
              {pickText(currentStage.body, lang)}
            </p>

            {/* Whisper-thin 3-chapter hairline reflecting equal scroll thirds of the sequence (>= 3.94:1 contrast) */}
            {!reducedMotion && (
              <div
                aria-hidden="true"
                className="mt-2.5 flex items-center justify-center gap-2 sm:mt-3.5"
              >
                {stages.map((stage, idx) => (
                  <span
                    key={stage.id}
                    className="block h-[2px] w-10 overflow-hidden rounded-full bg-gallery-white/40 sm:w-12"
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
                className={`mt-1.5 text-[12px] tracking-[0.01em] text-control-gray transition-opacity duration-300 sm:mt-2 ${
                  !videoReady && renderMode !== "error"
                    ? "opacity-100"
                    : hasScrolled
                      ? "pointer-events-none opacity-0"
                      : "opacity-100"
                }`}
              >
                {!videoReady && renderMode !== "error"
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
