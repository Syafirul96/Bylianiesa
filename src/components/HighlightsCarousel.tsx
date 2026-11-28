"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type TransitionEvent,
  type WheelEvent,
} from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";
import { isExternalHttpUrl } from "@/lib/urlHelpers";

const DEFAULT_AUTOPLAY_DURATION_MS = 5000;
const PILL_WIDTH_PX = 48;
const IDLE_RESUME_MS = 10000;
const SLIDE_TRANSITION_MS = 640;
const WHEEL_COOLDOWN_MS = 620;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

type PauseMode = "playing" | "idle-wait" | "manual";
type EntryPhase = "ready" | "pending" | "entered";

interface GhostSlot {
  cardIndex: number;
  offset: number;
  instant: boolean;
  hidden: boolean;
}

interface StageLayout {
  active: number;
  offsets: [number, number, number];
  instantCard: number | null;
  wrappingCard: number | null;
  ghostLeft: GhostSlot;
  ghostRight: GhostSlot;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  velocityX: number;
  currentDx: number;
  slideStep: number;
  locked: null | "horizontal" | "vertical";
}

function buildRestLayout(
  active: number,
  instantCard: number | null = null,
  ghostsInstant = false
): StageLayout {
  const nextIdx = (active + 1) % 3;
  const prevIdx = (active + 2) % 3;
  const offsets: [number, number, number] = [0, 0, 0];
  offsets[active] = 0;
  offsets[nextIdx] = 1;
  offsets[prevIdx] = -1;
  return {
    active,
    offsets,
    instantCard,
    wrappingCard: null,
    ghostLeft: {
      cardIndex: nextIdx,
      offset: -2,
      instant: ghostsInstant,
      hidden: false,
    },
    ghostRight: {
      cardIndex: prevIdx,
      offset: 2,
      instant: ghostsInstant,
      hidden: false,
    },
  };
}

export function HighlightsCarousel() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const highlightsCopy = cms.siteCopy.highlights;
  const tiktokUrl = cms.links.tiktokUrl;
  const cards = highlightsCopy.cards;
  const totalCards = cards.length;

  const sectionRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  // Strictly 3 real <video> decoders indexed by realIndex (0..2).
  // The active card never teleports DOM positions across any transition (including Slot 3 -> Slot 1).
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const resetTimersRef = useRef<Record<number, number>>({});
  const seekResetTimersRef = useRef<Record<number, number>>({});
  const fillBarRef = useRef<HTMLSpanElement | null>(null);

  const elapsedMsRef = useRef(0);
  const lastInputWasKeyboardRef = useRef(false);
  const wasInViewRef = useRef(false);
  const wasInViewForVideoRef = useRef(false);
  const prevRealIndexRef = useRef(0);
  const idleTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const suppressClickTimerRef = useRef<number | null>(null);
  const lastWheelAtRef = useRef(0);
  const suppressClickRef = useRef(false);
  const dragRef = useRef<DragState | null>(null);

  const [layout, setLayout] = useState<StageLayout>(() => buildRestLayout(0));
  const [fillCycle, setFillCycle] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [pauseMode, setPauseMode] = useState<PauseMode>("playing");
  const [isKeyboardFocused, setIsKeyboardFocused] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const [entryPhase, setEntryPhase] = useState<EntryPhase>("ready");
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failedVideos, setFailedVideos] = useState<Record<string, boolean>>({});
  const [visibleVideos, setVisibleVideos] = useState<Record<number, boolean>>({});

  const activeIndex = layout.active;
  const activeDurationMs =
    cards[activeIndex]?.durationMs ?? DEFAULT_AUTOPLAY_DURATION_MS;
  const shouldPlayActiveVideo =
    isInView && !isTabHidden && pauseMode !== "manual";

  const layoutRef = useRef(layout);
  const activeIndexRef = useRef(activeIndex);
  const pauseModeRef = useRef(pauseMode);
  const reducedMotionRef = useRef(reducedMotion);
  const activeDurationMsRef = useRef(activeDurationMs);
  const shouldPlayVideoRef = useRef(shouldPlayActiveVideo);

  layoutRef.current = layout;
  activeIndexRef.current = activeIndex;
  pauseModeRef.current = pauseMode;
  reducedMotionRef.current = reducedMotion;
  activeDurationMsRef.current = activeDurationMs;
  shouldPlayVideoRef.current = shouldPlayActiveVideo;

  const clearResetTimersFor = useCallback((realIdx: number) => {
    const fadeTimer = resetTimersRef.current[realIdx];
    if (fadeTimer !== undefined) {
      window.clearTimeout(fadeTimer);
      delete resetTimersRef.current[realIdx];
    }
    const seekTimer = seekResetTimersRef.current[realIdx];
    if (seekTimer !== undefined) {
      window.clearTimeout(seekTimer);
      delete seekResetTimersRef.current[realIdx];
    }
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const setVideoVisible = useCallback((realIdx: number, visible: boolean) => {
    setVisibleVideos((prev) =>
      Boolean(prev[realIdx]) === visible ? prev : { ...prev, [realIdx]: visible }
    );
  }, []);

  const revealVideoWhenPainted = useCallback(
    (realIdx: number, video: HTMLVideoElement) => {
      const videoWithCallback = video as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      };
      if (typeof videoWithCallback.requestVideoFrameCallback === "function") {
        videoWithCallback.requestVideoFrameCallback(() => {
          if (
            videoRefs.current[realIdx] === video &&
            activeIndexRef.current === realIdx &&
            !video.paused &&
            video.readyState >= 2
          ) {
            setVideoVisible(realIdx, true);
          }
        });
      } else if (video.readyState >= 2) {
        setVideoVisible(realIdx, true);
      }
    },
    [setVideoVisible]
  );

  const enforceMutedInline = useCallback((video: HTMLVideoElement) => {
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
  }, []);

  const playVideoSafely = useCallback(
    (realIdx: number, video: HTMLVideoElement, resetToStart: boolean) => {
      clearResetTimersFor(realIdx);
      enforceMutedInline(video);

      const needsSeek =
        resetToStart && video.readyState >= 1 && video.currentTime > 0.08;
      if (needsSeek) {
        setVideoVisible(realIdx, false);
        try {
          video.currentTime = 0;
        } catch {
          // Ignore seek error while metadata is still buffering
        }
      }

      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            if (!needsSeek) {
              revealVideoWhenPainted(realIdx, video);
            }
          })
          .catch(() => {
            // Autoplay may be deferred until buffer ready or first user gesture in Low Power Mode
          });
      }
    },
    [
      clearResetTimersFor,
      enforceMutedInline,
      revealVideoWhenPainted,
      setVideoVisible,
    ]
  );

  const setFillProgress = useCallback((progress: number) => {
    const el = fillBarRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(1, progress));
    const widthPx = clamped * PILL_WIDTH_PX;
    el.style.width = `${widthPx.toFixed(2)}px`;
  }, []);

  // Silently reposition ONLY the single offscreen wrapping card (-2 -> +1 or +2 -> -1).
  // The active center card (offset 0) is never touched or teleported.
  const settleOffscreenWrap = useCallback(() => {
    clearSettleTimer();
    setLayout((prev) => {
      if (prev.wrappingCard === null) return prev;
      return buildRestLayout(prev.active, prev.wrappingCard, true);
    });
  }, [clearSettleTimer]);

  // Clear per-card instant flag one painted frame after offscreen wrap settles
  useEffect(() => {
    if (
      layout.instantCard === null &&
      !layout.ghostLeft.instant &&
      !layout.ghostRight.instant
    ) {
      return;
    }
    let rafA = 0;
    let rafB = 0;
    rafA = window.requestAnimationFrame(() => {
      rafB = window.requestAnimationFrame(() => {
        setLayout((prev) => ({
          ...prev,
          instantCard: null,
          ghostLeft: { ...prev.ghostLeft, instant: false },
          ghostRight: { ...prev.ghostRight, instant: false },
        }));
      });
    });
    return () => {
      window.cancelAnimationFrame(rafA);
      window.cancelAnimationFrame(rafB);
    };
  }, [layout.instantCard, layout.ghostLeft.instant, layout.ghostRight.instant]);

  // Resume automatic loading fill from 0% after 10 seconds with no user motion
  const scheduleIdleResume = useCallback(() => {
    clearIdleTimer();
    if (reducedMotionRef.current) return;

    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      if (reducedMotionRef.current || pauseModeRef.current !== "idle-wait") {
        return;
      }
      elapsedMsRef.current = 0;
      setFillProgress(0);
      setFillCycle((prev) => prev + 1);
      setPauseMode("playing");
    }, IDLE_RESUME_MS);
  }, [clearIdleTimer, setFillProgress]);

  const pauseFromUserMotion = useCallback(
    (startCountdown: boolean, resetProgress: boolean) => {
      if (resetProgress) {
        elapsedMsRef.current = 0;
        setFillProgress(reducedMotionRef.current ? 1 : 0);
      }
      if (reducedMotionRef.current) {
        clearIdleTimer();
        setPauseMode("manual");
        return;
      }
      setPauseMode("idle-wait");
      if (startCountdown) {
        scheduleIdleResume();
      } else {
        clearIdleTimer();
      }
    },
    [clearIdleTimer, scheduleIdleResume, setFillProgress]
  );

  const stepCircularBy = useCallback(
    (delta: 1 | -1, triggeredByUser: boolean) => {
      clearSettleTimer();

      const current = layoutRef.current;
      const curActive = current.active;

      // If a previous offscreen wrap had not settled yet, snap that offscreen card's
      // DOM offset silently to its rest side before starting the new glide.
      if (current.wrappingCard !== null) {
        const rest = buildRestLayout(curActive);
        const wrapEl = slideRefs.current[current.wrappingCard];
        if (wrapEl) {
          wrapEl.style.transition = "none";
          wrapEl.style.setProperty(
            "--slot-offset",
            String(rest.offsets[current.wrappingCard])
          );
          void wrapEl.offsetWidth;
          wrapEl.style.transition = "";
        }
      }

      const nextActive = (curActive + (delta === 1 ? 1 : 2)) % totalCards;
      const wrappingIdx = (curActive + (delta === 1 ? 2 : 1)) % totalCards;
      const nextOffsets: [number, number, number] = [0, 0, 0];

      if (delta === 1) {
        nextOffsets[nextActive] = 0;
        nextOffsets[curActive] = -1;
        nextOffsets[wrappingIdx] = -2;
      } else {
        nextOffsets[nextActive] = 0;
        nextOffsets[curActive] = 1;
        nextOffsets[wrappingIdx] = 2;
      }

      const nextLayout: StageLayout = {
        active: nextActive,
        offsets: nextOffsets,
        instantCard: null,
        wrappingCard: wrappingIdx,
        ghostLeft:
          delta === -1
            ? {
                cardIndex: wrappingIdx,
                offset: -1,
                instant: false,
                hidden: false,
              }
            : {
                cardIndex: nextActive,
                offset: -3,
                instant: true,
                hidden: true,
              },
        ghostRight:
          delta === 1
            ? {
                cardIndex: wrappingIdx,
                offset: 1,
                instant: false,
                hidden: false,
              }
            : {
                cardIndex: nextActive,
                offset: 3,
                instant: true,
                hidden: true,
              },
      };

      elapsedMsRef.current = 0;
      setFillProgress(reducedMotionRef.current ? 1 : 0);
      setLayout(nextLayout);
      layoutRef.current = nextLayout;
      activeIndexRef.current = nextActive;
      setFillCycle((prev) => prev + 1);

      if (triggeredByUser) {
        pauseFromUserMotion(true, true);
      }

      settleTimerRef.current = window.setTimeout(
        settleOffscreenWrap,
        SLIDE_TRANSITION_MS + 40
      );
    },
    [
      clearSettleTimer,
      pauseFromUserMotion,
      setFillProgress,
      settleOffscreenWrap,
      totalCards,
    ]
  );

  const selectSlide = useCallback(
    (targetRealIndex: number) => {
      if (targetRealIndex === activeIndexRef.current) {
        if (pauseModeRef.current === "idle-wait") {
          scheduleIdleResume();
        }
        return;
      }

      const delta: 1 | -1 =
        (targetRealIndex - activeIndexRef.current + totalCards) % totalCards ===
        1
          ? 1
          : -1;
      stepCircularBy(delta, false);
      if (pauseModeRef.current === "idle-wait") {
        scheduleIdleResume();
      }
    },
    [scheduleIdleResume, stepCircularBy, totalCards]
  );

  const handleTogglePlayPause = () => {
    clearIdleTimer();
    setIsKeyboardFocused(false);

    if (pauseMode === "playing") {
      setPauseMode("manual");
      const activeVideo = videoRefs.current[activeIndexRef.current];
      if (activeVideo && !activeVideo.paused) {
        activeVideo.pause();
      }
      return;
    }

    if (
      pauseMode === "idle-wait" ||
      elapsedMsRef.current >= activeDurationMsRef.current
    ) {
      elapsedMsRef.current = 0;
      setFillProgress(0);
      setFillCycle((prev) => prev + 1);
    }
    setPauseMode("playing");
    const realIdx = activeIndexRef.current;
    const activeVideo = videoRefs.current[realIdx];
    if (activeVideo) {
      playVideoSafely(realIdx, activeVideo, activeVideo.ended);
    }
  };

  // Track keyboard vs pointer input so touch taps on iOS Safari never trigger keyboard-focus pause
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.key === "Tab" ||
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight" ||
        event.key === "Home" ||
        event.key === "End"
      ) {
        lastInputWasKeyboardRef.current = true;
      }
    };
    const onPointerDownGlobal = () => {
      lastInputWasKeyboardRef.current = false;
      setIsKeyboardFocused(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDownGlobal, {
      capture: true,
      passive: true,
    });
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDownGlobal, true);
    };
  }, []);

  // Respect prefers-reduced-motion: keep autoplay paused by default (R-39)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = (matches: boolean) => {
      setReducedMotion(matches);
      reducedMotionRef.current = matches;
      if (matches) {
        clearIdleTimer();
        setPauseMode("manual");
        setFillProgress(1);
      }
    };
    syncMotion(mq.matches);

    const onChange = (event: MediaQueryListEvent) => syncMotion(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [clearIdleTimer, setFillProgress]);

  // Pause loading fill while offscreen and trigger kinetic text reveal when sliding into the section
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const initialRect = el.getBoundingClientRect();
    const initiallyVisible =
      initialRect.bottom > 0 && initialRect.top < window.innerHeight;
    wasInViewRef.current = initiallyVisible;
    setIsInView(initiallyVisible);

    if (!reducedMotionRef.current) {
      if (initialRect.top > window.innerHeight * 0.9) {
        setEntryPhase("pending");
      } else {
        setEntryPhase("entered");
      }
    } else {
      setEntryPhase("entered");
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;

        const nowInView = entry.isIntersecting;
        if (
          nowInView &&
          !wasInViewRef.current &&
          pauseModeRef.current === "playing"
        ) {
          elapsedMsRef.current = 0;
          setFillProgress(reducedMotionRef.current ? 1 : 0);
        }
        wasInViewRef.current = nowInView;
        setIsInView(nowInView);

        if (reducedMotionRef.current) {
          setEntryPhase("entered");
          return;
        }

        if (
          nowInView &&
          (entry.intersectionRatio >= 0.14 ||
            entry.boundingClientRect.top < window.innerHeight * 0.88)
        ) {
          setEntryPhase("entered");
        } else if (
          !nowInView &&
          entry.boundingClientRect.top > window.innerHeight
        ) {
          setEntryPhase("pending");
        }
      },
      { threshold: [0, 0.14, 0.25] }
    );
    observer.observe(el);

    const preloadObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsNearViewport(true);
          preloadObserver.disconnect();
        }
      },
      { rootMargin: "320px 0px" }
    );
    preloadObserver.observe(el);

    return () => {
      observer.disconnect();
      preloadObserver.disconnect();
    };
  }, [setFillProgress]);

  // Pause animated fill and video when browser tab is backgrounded
  useEffect(() => {
    const onVisibility = () => {
      setIsTabHidden(document.visibilityState === "hidden");
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    return () => {
      clearIdleTimer();
      clearSettleTimer();
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
        suppressClickTimerRef.current = null;
      }
      Object.values(resetTimersRef.current).forEach((id) =>
        window.clearTimeout(id)
      );
      Object.values(seekResetTimersRef.current).forEach((id) =>
        window.clearTimeout(id)
      );
      resetTimersRef.current = {};
      seekResetTimersRef.current = {};
    };
  }, [clearIdleTimer, clearSettleTimer]);

  // Reset inline live-drag transforms atomically before paint when drag releases
  useIsomorphicLayoutEffect(() => {
    if (isDragging) return;
    if (stageRef.current) {
      stageRef.current.style.setProperty("--drag-x", "0px");
    }
    slideRefs.current.forEach((slideEl) => {
      if (!slideEl) return;
      slideEl.style.removeProperty("--slot-scale");
      slideEl.style.opacity = "";
    });
  }, [isDragging, activeIndex]);

  // Reset newly mounted active pill fill to exact 0% before paint
  useIsomorphicLayoutEffect(() => {
    elapsedMsRef.current = 0;
    setFillProgress(reducedMotion ? 1 : 0);
  }, [activeIndex, reducedMotion, setFillProgress]);

  const isPaused = pauseMode !== "playing";
  const shouldRunAutoplay =
    pauseMode === "playing" &&
    !reducedMotion &&
    !isDragging &&
    !isKeyboardFocused &&
    isInView &&
    !isTabHidden;

  // Flicker-free video orchestration: the active real card glides straight into center without
  // ever teleporting DOM nodes. Outgoing slides hold their final frame through the 640ms glide,
  // then softly fade to Frame 0 poster and rewind silently to 0s off-center.
  useEffect(() => {
    const prevReal = prevRealIndexRef.current;
    const enteredView = isInView && !wasInViewForVideoRef.current;
    const realSlideChanged = prevReal !== activeIndex;

    const activeVideo = videoRefs.current[activeIndex];

    if (shouldPlayActiveVideo && activeVideo) {
      clearResetTimersFor(activeIndex);
      if (enteredView || realSlideChanged) {
        playVideoSafely(activeIndex, activeVideo, true);
      } else if (!activeVideo.ended) {
        playVideoSafely(activeIndex, activeVideo, false);
      }
    }

    for (let realIdx = 0; realIdx < totalCards; realIdx += 1) {
      const video = videoRefs.current[realIdx];
      if (!video) continue;
      if (shouldPlayActiveVideo && realIdx === activeIndex) continue;

      if (!video.paused) {
        video.pause();
      }

      if (!isInView) {
        clearResetTimersFor(realIdx);
        setVideoVisible(realIdx, false);
        if (video.readyState >= 1 && video.currentTime !== 0) {
          try {
            video.currentTime = 0;
          } catch {
            // Ignore seek error while offscreen
          }
        }
      } else if (realIdx !== activeIndex) {
        clearResetTimersFor(realIdx);
        resetTimersRef.current[realIdx] = window.setTimeout(() => {
          delete resetTimersRef.current[realIdx];
          if (activeIndexRef.current === realIdx) return;
          setVideoVisible(realIdx, false);
          seekResetTimersRef.current[realIdx] = window.setTimeout(() => {
            delete seekResetTimersRef.current[realIdx];
            if (activeIndexRef.current === realIdx) return;
            const target = videoRefs.current[realIdx];
            if (target && target.readyState >= 1 && target.currentTime !== 0) {
              try {
                target.currentTime = 0;
              } catch {
                // Ignore seek error on unloaded video
              }
            }
          }, 280);
        }, SLIDE_TRANSITION_MS + 140);
      }
    }

    prevRealIndexRef.current = activeIndex;
    wasInViewForVideoRef.current = isInView;
  }, [
    activeIndex,
    clearResetTimersFor,
    isInView,
    playVideoSafely,
    setVideoVisible,
    shouldPlayActiveVideo,
    totalCards,
  ]);

  // Single rAF clock drives pixel-exact pill fill across Safari/iOS, Android, and desktop
  useEffect(() => {
    if (reducedMotion) {
      setFillProgress(1);
      return;
    }

    if (!shouldRunAutoplay) {
      setFillProgress(elapsedMsRef.current / activeDurationMs);
      return;
    }

    let rafId = 0;
    let lastNow = performance.now();
    setFillProgress(elapsedMsRef.current / activeDurationMs);

    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastNow));
      lastNow = now;
      elapsedMsRef.current += dt;

      const progress = Math.min(1, elapsedMsRef.current / activeDurationMs);
      setFillProgress(progress);

      if (elapsedMsRef.current >= activeDurationMs) {
        elapsedMsRef.current = 0;
        setFillProgress(0);
        stepCircularBy(1, false);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    activeDurationMs,
    activeIndex,
    fillCycle,
    reducedMotion,
    setFillProgress,
    shouldRunAutoplay,
    stepCircularBy,
  ]);

  const measureSlideStep = () => {
    const stageEl = stageRef.current;
    const vpEl = viewportRef.current;
    if (stageEl && vpEl) {
      const gap = parseFloat(
        window.getComputedStyle(vpEl).getPropertyValue("--hl-gap") || "14"
      );
      const width = stageEl.getBoundingClientRect().width;
      if (width > 0) {
        const scaleFactor = reducedMotionRef.current ? 1 : 0.986;
        return width * scaleFactor + (Number.isFinite(gap) ? gap : 14);
      }
    }
    return viewportRef.current?.clientWidth || 360;
  };

  const applyLiveDragDepth = (clampedDx: number, slideStep: number) => {
    if (reducedMotionRef.current) return;
    const progress = Math.max(-1, Math.min(1, clampedDx / Math.max(1, slideStep)));
    const absProgress = Math.abs(progress);
    const curActive = activeIndexRef.current;
    const nextIdx = (curActive + 1) % totalCards;
    const prevIdx = (curActive + 2) % totalCards;

    const activeEl = slideRefs.current[curActive];
    if (activeEl) {
      const scale = 1 - 0.028 * absProgress;
      const opacity = 1 - 0.22 * absProgress;
      activeEl.style.setProperty("--slot-scale", scale.toFixed(4));
      activeEl.style.opacity = opacity.toFixed(3);
    }

    const incomingIdx = progress < 0 ? nextIdx : prevIdx;
    const oppositeIdx = progress < 0 ? prevIdx : nextIdx;

    const incomingEl = slideRefs.current[incomingIdx];
    if (incomingEl) {
      const scale = 0.972 + 0.028 * absProgress;
      const opacity = 0.78 + 0.22 * absProgress;
      incomingEl.style.setProperty("--slot-scale", scale.toFixed(4));
      incomingEl.style.opacity = opacity.toFixed(3);
    }

    const oppositeEl = slideRefs.current[oppositeIdx];
    if (oppositeEl) {
      oppositeEl.style.setProperty("--slot-scale", "0.972");
      oppositeEl.style.opacity = "0.78";
    }
  };

  const handleActiveCardTransitionEnd = (
    event: TransitionEvent<HTMLDivElement>,
    realIdx: number
  ) => {
    if (
      event.target !== event.currentTarget ||
      event.propertyName !== "transform" ||
      realIdx !== activeIndexRef.current
    ) {
      return;
    }
    if (layoutRef.current.wrappingCard !== null) {
      settleOffscreenWrap();
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;

    if (shouldPlayVideoRef.current) {
      const realIdx = activeIndexRef.current;
      const activeVideo = videoRefs.current[realIdx];
      if (activeVideo && activeVideo.paused && !activeVideo.ended) {
        playVideoSafely(realIdx, activeVideo, false);
      }
    }

    if (pauseModeRef.current === "idle-wait") {
      scheduleIdleResume();
    }

    if (layoutRef.current.wrappingCard !== null) {
      settleOffscreenWrap();
    }

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      currentDx: 0,
      slideStep: measureSlideStep(),
      locked: null,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (drag.locked === null) {
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.05) {
        drag.locked = "vertical";
        return;
      }

      drag.locked = "horizontal";
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore pointer capture error if already released
      }
      setIsDragging(true);
      pauseFromUserMotion(false, false);
    }

    if (drag.locked !== "horizontal") return;

    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime);
    const instantVelocity = (event.clientX - drag.lastX) / dt;
    drag.velocityX = drag.velocityX * 0.4 + instantVelocity * 0.6;
    drag.lastX = event.clientX;
    drag.lastTime = now;

    const maxTravel = drag.slideStep * 1.05;
    const clampedDx = Math.max(-maxTravel, Math.min(maxTravel, dx));
    drag.currentDx = clampedDx;

    if (stageRef.current) {
      stageRef.current.style.setProperty("--drag-x", `${clampedDx}px`);
    }
    applyLiveDragDepth(clampedDx, drag.slideStep);
  };

  const finishPointerDrag = (
    event: PointerEvent<HTMLDivElement>,
    cancelled: boolean
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (drag.locked !== "horizontal") return;

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Safe cleanup on browsers where pointer capture already ended
    }

    suppressClickRef.current = true;
    if (suppressClickTimerRef.current !== null) {
      window.clearTimeout(suppressClickTimerRef.current);
    }
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, 80);

    const threshold = drag.slideStep * 0.16;
    let delta: 0 | 1 | -1 = 0;

    if (!cancelled) {
      if (drag.currentDx <= -threshold || drag.velocityX <= -0.32) {
        delta = 1;
      } else if (drag.currentDx >= threshold || drag.velocityX >= 0.32) {
        delta = -1;
      }
    }

    setIsDragging(false);

    if (delta !== 0) {
      stepCircularBy(delta, true);
    } else {
      pauseFromUserMotion(true, true);
    }
  };

  const handleViewportClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handleViewportWheel = (event: WheelEvent<HTMLDivElement>) => {
    const absX = Math.abs(event.deltaX);
    const absY = Math.abs(event.deltaY);
    if (absX <= absY || absX < 20) return;

    event.stopPropagation();
    const now = performance.now();
    if (now - lastWheelAtRef.current < WHEEL_COOLDOWN_MS) {
      if (pauseModeRef.current === "idle-wait") {
        scheduleIdleResume();
      }
      return;
    }

    lastWheelAtRef.current = now;
    stepCircularBy(event.deltaX > 0 ? 1 : -1, true);
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (idx + 1) % totalCards;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (idx - 1 + totalCards) % totalCards;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = totalCards - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      selectSlide(nextIndex);
      document.getElementById(`highlight-tab-${cards[nextIndex].id}`)?.focus();
    }
  };

  const handleFocusCapture = (event: FocusEvent<HTMLElement>) => {
    const target = event.target;
    if (
      lastInputWasKeyboardRef.current &&
      target instanceof HTMLElement &&
      target.dataset.carouselToggle !== "true" &&
      target.matches(":focus-visible")
    ) {
      setIsKeyboardFocused(true);
    }
  };

  const handleBlurCapture = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsKeyboardFocused(false);
    }
  };

  const renderGhostPeek = (ghost: GhostSlot, side: "left" | "right") => {
    const card = cards[ghost.cardIndex];
    const ghostStyle = {
      "--slot-offset": String(ghost.offset),
    } as CSSProperties;

    return (
      <div
        key={`ghost-${side}`}
        aria-hidden="true"
        inert
        data-active="false"
        data-position={side === "left" ? "prev" : "next"}
        data-instant={ghost.instant ? "true" : "false"}
        data-hidden={ghost.hidden ? "true" : "false"}
        style={ghostStyle}
        className="highlights-slide rounded-[28px] bg-studio-mist ring-1 ring-hairline-silver"
      >
        <div className="highlights-media-frame relative h-full w-full overflow-hidden rounded-[28px] bg-studio-mist">
          <img
            src={card.poster}
            alt=""
            width={1280}
            height={720}
            loading="eager"
            decoding="async"
            draggable={false}
            className="pointer-events-none absolute inset-0 block h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-44 bg-[linear-gradient(180deg,rgba(255,255,255,0.88)_0%,rgba(255,255,255,0.76)_48%,rgba(255,255,255,0.62)_74%,rgba(255,255,255,0.22)_90%,rgba(255,255,255,0)_100%)] sm:h-48 lg:h-56" />
          <div className="pointer-events-none absolute inset-0 z-20 rounded-[28px] ring-1 ring-inset ring-white/45" />
        </div>
      </div>
    );
  };

  return (
    <section
      ref={sectionRef}
      aria-labelledby="highlights-heading"
      aria-roledescription="carousel"
      data-entered={reducedMotion ? "entered" : entryPhase}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
      className="highlights-section overflow-x-clip bg-studio-mist py-16 sm:py-20 lg:py-[90px]"
    >
      <div className="highlights-header mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <h2 id="highlights-heading" className="type-section-heading text-ink">
            {pickText(highlightsCopy.heading, lang)}
          </h2>
          <a
            href={tiktokUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center text-[17px] font-normal tracking-[-0.022em] text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
          >
            {pickText(highlightsCopy.linkLabel, lang)}
          </a>
        </div>
      </div>

      {/* Zero-teleport circular 3-card stage: every active card glides directly into center */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointerDrag(e, false)}
        onPointerCancel={(e) => finishPointerDrag(e, true)}
        onClickCapture={handleViewportClickCapture}
        onWheel={handleViewportWheel}
        onDragStart={(e) => e.preventDefault()}
        className={`highlights-viewport relative mt-8 w-full overflow-hidden py-1 touch-pan-y select-none ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <div
          ref={stageRef}
          data-dragging={isDragging ? "true" : "false"}
          className="highlights-stage mx-auto aspect-[4/3] min-h-[300px] sm:aspect-[16/10] sm:min-h-[400px] lg:aspect-[16/9] lg:min-h-[540px] lg:max-h-[620px]"
        >
          {renderGhostPeek(layout.ghostLeft, "left")}
          {renderGhostPeek(layout.ghostRight, "right")}

          {cards.map((card, realIdx) => {
            const slotOffset = layout.offsets[realIdx];
            const isActive = realIdx === activeIndex;
            const position =
              slotOffset < 0 ? "prev" : slotOffset > 0 ? "next" : "active";
            const titleText = pickText(card.title, lang);
            const titleWords = titleText.split(/\s+/).filter(Boolean);
            const slideStyle = {
              "--slot-offset": String(slotOffset),
            } as CSSProperties;

            const isExternal = isExternalHttpUrl(card.href);
            const cardLinkClassName = `highlights-card-link relative block h-full w-full overflow-hidden rounded-[28px] ${
              isDragging ? "cursor-grabbing" : "cursor-pointer"
            }`;
            const cardInnerContent = (
              <>
                {/* Persistent Frame 0 poster behind real <video> eliminates seek/decode flash */}
                <div className="highlights-media-frame absolute inset-0 h-full w-full overflow-hidden rounded-[28px] bg-studio-mist">
                  <img
                    src={card.poster}
                    alt={
                      failedVideos[card.id]
                        ? pickText(card.mediaAlt, lang)
                        : ""
                    }
                    aria-hidden={!failedVideos[card.id]}
                    width={1280}
                    height={720}
                    loading="eager"
                    decoding="async"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 z-0 block h-full w-full object-cover object-center"
                  />

                  {!failedVideos[card.id] && (
                    <video
                      ref={(el) => {
                        videoRefs.current[realIdx] = el;
                        if (el) {
                          enforceMutedInline(el);
                        }
                      }}
                      src={card.video}
                      aria-label={pickText(card.mediaAlt, lang)}
                      width={1280}
                      height={720}
                      muted
                      playsInline
                      preload={isNearViewport ? (isActive ? "auto" : "metadata") : "none"}
                      disablePictureInPicture
                      disableRemotePlayback
                      tabIndex={-1}
                      draggable={false}
                      onCanPlay={(event) => {
                        const el = event.currentTarget;
                        if (
                          realIdx === activeIndexRef.current &&
                          shouldPlayVideoRef.current &&
                          el.paused &&
                          !el.ended
                        ) {
                          playVideoSafely(realIdx, el, false);
                        }
                      }}
                      onPlaying={(event) => {
                        if (realIdx === activeIndexRef.current) {
                          revealVideoWhenPainted(realIdx, event.currentTarget);
                        }
                      }}
                      onSeeked={(event) => {
                        const el = event.currentTarget;
                        if (
                          realIdx === activeIndexRef.current &&
                          !el.paused &&
                          el.readyState >= 2
                        ) {
                          revealVideoWhenPainted(realIdx, el);
                        }
                      }}
                      onError={() => {
                        setVideoVisible(realIdx, false);
                        setFailedVideos((prev) =>
                          prev[card.id] ? prev : { ...prev, [card.id]: true }
                        );
                      }}
                      className={`highlights-video-layer pointer-events-none absolute inset-0 z-[1] block h-full w-full object-cover object-center ${
                        visibleVideos[realIdx] ? "opacity-100" : "opacity-0"
                      }`}
                    />
                  )}
                </div>

                {/* Silky multi-stop gallery top veil (>= 6.38:1 WCAG AA through 74% even over pure black frames) */}
                <div className="relative z-20 flex justify-center bg-[linear-gradient(180deg,rgba(255,255,255,0.88)_0%,rgba(255,255,255,0.76)_48%,rgba(255,255,255,0.62)_74%,rgba(255,255,255,0.22)_90%,rgba(255,255,255,0)_100%)] px-6 pb-16 pt-8 text-center sm:px-10 sm:pb-20 sm:pt-10 lg:px-14 lg:pb-24 lg:pt-12">
                  <h3 className="type-feature-heading max-w-[18ch] text-balance text-ink sm:max-w-[22ch] lg:max-w-[24ch]">
                    <span className="sr-only">{titleText}</span>
                    <span aria-hidden="true">
                      {titleWords.map((word, wordIdx) => (
                        <Fragment key={`${card.id}-w-${wordIdx}`}>
                          <span className="highlight-word-mask">
                            <span
                              className="highlight-word"
                              style={
                                {
                                  "--word-index": wordIdx,
                                } as CSSProperties
                              }
                            >
                              {word}
                            </span>
                          </span>
                          {wordIdx < titleWords.length - 1 ? " " : null}
                        </Fragment>
                      ))}
                    </span>
                  </h3>
                </div>

                {/* Crisp optical inner specular rim */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 rounded-[28px] ring-1 ring-inset ring-white/45"
                />

                <span className="sr-only">
                  {" "}
                  ({pickText(card.linkLabel, lang)})
                </span>
              </>
            );

            return (
              <div
                key={card.id}
                ref={(el) => {
                  slideRefs.current[realIdx] = el;
                }}
                id={`highlight-panel-${card.id}`}
                role="tabpanel"
                aria-roledescription="slide"
                aria-labelledby={`highlight-tab-${card.id}`}
                aria-hidden={!isActive}
                inert={!isActive}
                aria-live={isActive && isPaused ? "polite" : "off"}
                data-active={isActive ? "true" : "false"}
                data-position={position}
                data-instant={layout.instantCard === realIdx ? "true" : "false"}
                style={slideStyle}
                onTransitionEnd={(e) => handleActiveCardTransitionEnd(e, realIdx)}
                className="highlights-slide rounded-[28px] bg-studio-mist ring-1 ring-hairline-silver"
              >
                {isExternal ? (
                  <a
                    href={card.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={isActive ? 0 : -1}
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    className={cardLinkClassName}
                  >
                    {cardInnerContent}
                  </a>
                ) : (
                  <Link
                    href={card.href}
                    tabIndex={isActive ? 0 : -1}
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    className={cardLinkClassName}
                  >
                    {cardInnerContent}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Centered Apple-style pagination pill with compositor animated loading fill + Play/Pause */}
      <div className="mx-auto mt-7 max-w-[1160px] px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-center gap-3">
          <div
            role="tablist"
            aria-label={pickText(highlightsCopy.heading, lang)}
            className="inline-flex h-12 items-center gap-1 rounded-full bg-carousel-pill/65 px-1.5"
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
                  aria-label={`${pickText(highlightsCopy.slideAriaPrefix, lang)} ${index + 1}`}
                  onClick={() => selectSlide(index)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className={`flex min-h-[44px] items-center justify-center rounded-full transition-[min-width,background-color] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-ink/10 active:bg-ink/20 ${
                    isSelected ? "min-w-[84px]" : "min-w-[44px]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    data-selected={isSelected ? "true" : "false"}
                    className={`highlight-pill-track relative block h-2 rounded-full transition-[width,background-color] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isSelected ? "w-[48px] bg-carousel-track" : "w-2 bg-carousel-dot"
                    }`}
                  >
                    {isSelected && (
                      <span
                        key={`fill-${card.id}-${fillCycle}`}
                        ref={fillBarRef}
                        data-reduced={reducedMotion ? "true" : "false"}
                        className="highlight-pill-fill"
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-carousel-toggle="true"
            onClick={handleTogglePlayPause}
            aria-pressed={isPaused}
            aria-label={
              isPaused
                ? pickText(highlightsCopy.playLabel, lang)
                : pickText(highlightsCopy.pauseLabel, lang)
            }
            className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-carousel-pill/65 text-ink transition-[background-color,transform] duration-200 hover:bg-carousel-pill active:scale-95 active:bg-hairline-silver"
          >
            {isPaused ? (
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M5.34 3.4L13.31 8L5.34 12.6V3.4Z" />
              </svg>
            ) : (
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <rect x="4" y="3" width="3" height="10" rx="1" />
                <rect x="9" y="3" width="3" height="10" rx="1" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
