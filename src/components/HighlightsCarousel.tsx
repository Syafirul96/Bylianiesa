"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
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
import { SITE_COPY, pickText } from "@/data/content";

const DEFAULT_AUTOPLAY_DURATION_MS = 5000;
const PILL_WIDTH_PX = 48;
const IDLE_RESUME_MS = 10000;
const CLONE_COUNT = 2;
const SLIDE_TRANSITION_MS = 640;
const WHEEL_COOLDOWN_MS = 620;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

type PauseMode = "playing" | "idle-wait" | "manual";
type EntryPhase = "ready" | "pending" | "entered";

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

export function HighlightsCarousel() {
  const { lang } = useLanguage();
  const cards = SITE_COPY.highlights.cards;
  const totalCards = cards.length;

  const sectionRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  // Indexed by realIndex (0..totalCards-1): only the 3 real slides mount <video> decoders.
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const resetTimersRef = useRef<Record<number, number>>({});
  const seekResetTimersRef = useRef<Record<number, number>>({});
  const fillBarRef = useRef<HTMLSpanElement | null>(null);

  const elapsedMsRef = useRef(0);
  const lastInputWasKeyboardRef = useRef(false);
  const wasInViewRef = useRef(false);
  const wasInViewForVideoRef = useRef(false);
  const prevRealIndexRef = useRef(0);
  const pendingStartRealRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const cloneSnapTimerRef = useRef<number | null>(null);
  const lastWheelAtRef = useRef(0);
  const suppressClickRef = useRef(false);
  const dragRef = useRef<DragState | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [trackIndex, setTrackIndex] = useState(CLONE_COUNT);
  const [fillCycle, setFillCycle] = useState(0);
  const [isInstant, setIsInstant] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [pauseMode, setPauseMode] = useState<PauseMode>("playing");
  const [isKeyboardFocused, setIsKeyboardFocused] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const [entryPhase, setEntryPhase] = useState<EntryPhase>("ready");
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failedVideos, setFailedVideos] = useState<Record<string, boolean>>({});
  const [visibleVideos, setVisibleVideos] = useState<Record<number, boolean>>({});

  const activeDurationMs =
    cards[activeIndex]?.durationMs ?? DEFAULT_AUTOPLAY_DURATION_MS;
  const isTrackOnClone =
    trackIndex < CLONE_COUNT || trackIndex >= CLONE_COUNT + totalCards;
  const shouldPlayActiveVideo =
    isInView && !isTabHidden && pauseMode !== "manual" && !isTrackOnClone;

  const trackIndexRef = useRef(trackIndex);
  const activeIndexRef = useRef(activeIndex);
  const pauseModeRef = useRef(pauseMode);
  const reducedMotionRef = useRef(reducedMotion);
  const activeDurationMsRef = useRef(activeDurationMs);
  const shouldPlayVideoRef = useRef(shouldPlayActiveVideo);

  trackIndexRef.current = trackIndex;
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

  const setVideoVisible = useCallback((realIdx: number, visible: boolean) => {
    setVisibleVideos((prev) =>
      Boolean(prev[realIdx]) === visible ? prev : { ...prev, [realIdx]: visible }
    );
  }, []);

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

      const needsSeek = resetToStart && video.readyState >= 1 && video.currentTime > 0.08;
      if (needsSeek) {
        // Hide behind crisp Frame 0 poster during seek so mobile decoders never flash a stale/blank frame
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
            if (!needsSeek && video.readyState >= 2) {
              setVideoVisible(realIdx, true);
            }
          })
          .catch(() => {
            // Autoplay may be deferred until buffer ready or first user gesture in Low Power Mode
          });
      }
    },
    [clearResetTimersFor, enforceMutedInline, setVideoVisible]
  );

  const setFillProgress = useCallback((progress: number) => {
    const el = fillBarRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(1, progress));
    const widthPx = clamped * PILL_WIDTH_PX;
    el.style.width = `${widthPx.toFixed(2)}px`;
  }, []);

  const extendedSlides = useMemo(() => {
    const items: Array<{
      card: (typeof cards)[number];
      realIndex: number;
      isClone: boolean;
      key: string;
    }> = [];

    for (let i = CLONE_COUNT; i > 0; i -= 1) {
      const idx = (((totalCards - i) % totalCards) + totalCards) % totalCards;
      items.push({
        card: cards[idx],
        realIndex: idx,
        isClone: true,
        key: `clone-head-${i}-${cards[idx].id}`,
      });
    }

    cards.forEach((card, idx) => {
      items.push({
        card,
        realIndex: idx,
        isClone: false,
        key: card.id,
      });
    });

    for (let i = 0; i < CLONE_COUNT; i += 1) {
      const idx = i % totalCards;
      items.push({
        card: cards[idx],
        realIndex: idx,
        isClone: true,
        key: `clone-tail-${i}-${cards[idx].id}`,
      });
    }

    return items;
  }, [cards, totalCards]);

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const clearCloneSnapTimer = useCallback(() => {
    if (cloneSnapTimerRef.current !== null) {
      window.clearTimeout(cloneSnapTimerRef.current);
      cloneSnapTimerRef.current = null;
    }
  }, []);

  const normalizeTrackPos = useCallback(
    (pos: number) => {
      let next = pos;
      while (next < CLONE_COUNT) next += totalCards;
      while (next >= CLONE_COUNT + totalCards) next -= totalCards;
      return next;
    },
    [totalCards]
  );

  // Resume automatic 5s loading fill from 0% after 10 seconds with no motion detected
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

  const snapCloneToReal = useCallback(() => {
    clearCloneSnapTimer();
    const currentPos = trackIndexRef.current;
    if (currentPos < CLONE_COUNT || currentPos >= CLONE_COUNT + totalCards) {
      const normalized = normalizeTrackPos(currentPos);
      setIsInstant(true);
      setTrackIndex(normalized);
      trackIndexRef.current = normalized;
    }
  }, [clearCloneSnapTimer, normalizeTrackPos, totalCards]);

  const stepTrackBy = useCallback(
    (delta: number, triggeredByUser: boolean) => {
      clearCloneSnapTimer();
      let basePos = trackIndexRef.current;
      if (basePos < CLONE_COUNT || basePos >= CLONE_COUNT + totalCards) {
        basePos = normalizeTrackPos(basePos);
      }

      const nextTrack = basePos + delta;
      const nextReal =
        (((nextTrack - CLONE_COUNT) % totalCards) + totalCards) % totalCards;

      elapsedMsRef.current = 0;
      setFillProgress(reducedMotionRef.current ? 1 : 0);
      setIsInstant(false);
      setTrackIndex(nextTrack);
      trackIndexRef.current = nextTrack;
      setActiveIndex(nextReal);
      setFillCycle((prev) => prev + 1);

      if (triggeredByUser) {
        pauseFromUserMotion(true, true);
      }
    },
    [
      clearCloneSnapTimer,
      normalizeTrackPos,
      pauseFromUserMotion,
      setFillProgress,
      totalCards,
    ]
  );

  const selectSlide = useCallback(
    (targetRealIndex: number) => {
      if (targetRealIndex === activeIndex) {
        if (pauseModeRef.current === "idle-wait") {
          scheduleIdleResume();
        }
        return;
      }

      clearCloneSnapTimer();
      const targetTrack = CLONE_COUNT + targetRealIndex;
      elapsedMsRef.current = 0;
      setFillProgress(reducedMotionRef.current ? 1 : 0);
      setIsInstant(false);
      setTrackIndex(targetTrack);
      trackIndexRef.current = targetTrack;
      setActiveIndex(targetRealIndex);
      setFillCycle((prev) => prev + 1);

      if (pauseModeRef.current === "idle-wait") {
        scheduleIdleResume();
      }
    },
    [
      activeIndex,
      clearCloneSnapTimer,
      scheduleIdleResume,
      setFillProgress,
    ]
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
        if (nowInView && !wasInViewRef.current && pauseModeRef.current === "playing") {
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
          // Reset only when scrolled completely back above the section so re-entering replays cleanly
          setEntryPhase("pending");
        }
      },
      { threshold: [0, 0.14, 0.25] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [setFillProgress]);

  // Pause animated fill when browser tab is backgrounded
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
      clearCloneSnapTimer();
      Object.values(resetTimersRef.current).forEach((id) =>
        window.clearTimeout(id)
      );
      Object.values(seekResetTimersRef.current).forEach((id) =>
        window.clearTimeout(id)
      );
      resetTimersRef.current = {};
      seekResetTimersRef.current = {};
    };
  }, [clearCloneSnapTimer, clearIdleTimer]);

  // Safety timer to silently normalize clone positions if transitionend is skipped
  useEffect(() => {
    if (isDragging || isInstant) return;
    if (trackIndex < CLONE_COUNT || trackIndex >= CLONE_COUNT + totalCards) {
      clearCloneSnapTimer();
      cloneSnapTimerRef.current = window.setTimeout(
        snapCloneToReal,
        SLIDE_TRANSITION_MS + 60
      );
    }
    return () => clearCloneSnapTimer();
  }, [
    clearCloneSnapTimer,
    isDragging,
    isInstant,
    snapCloneToReal,
    totalCards,
    trackIndex,
  ]);

  // Re-enable smooth track transitions one painted frame after instant clone snap
  useEffect(() => {
    if (!isInstant) return;
    let rafA = 0;
    let rafB = 0;
    rafA = window.requestAnimationFrame(() => {
      rafB = window.requestAnimationFrame(() => {
        setIsInstant(false);
      });
    });
    return () => {
      window.cancelAnimationFrame(rafA);
      window.cancelAnimationFrame(rafB);
    };
  }, [isInstant]);

  // Reset inline live-drag transforms atomically before paint when drag releases
  useIsomorphicLayoutEffect(() => {
    if (isDragging) return;
    if (trackRef.current) {
      trackRef.current.style.setProperty("--drag-x", "0px");
    }
    slideRefs.current.forEach((slideEl) => {
      if (!slideEl) return;
      slideEl.style.transform = "";
      slideEl.style.opacity = "";
    });
  }, [isDragging, trackIndex]);

  // Reset newly mounted active pill fill to exact 0% before paint (avoids iOS Safari % width jump)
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

  // Glitch-free video orchestration: only the 3 real slides own <video> decoders.
  // Outgoing slides pause on their exact visible frame and silently reset to 0s behind
  // their Frame 0 poster ONLY after the 640ms slide glide finishes (never mid-transition).
  useEffect(() => {
    const prevReal = prevRealIndexRef.current;
    const enteredView = isInView && !wasInViewForVideoRef.current;
    const realSlideChanged = prevReal !== activeIndex;

    if (!isInView) {
      pendingStartRealRef.current = null;
    } else if (enteredView || realSlideChanged) {
      pendingStartRealRef.current = activeIndex;
    }

    const activeVideo = videoRefs.current[activeIndex];

    if (shouldPlayActiveVideo && activeVideo) {
      clearResetTimersFor(activeIndex);
      if (pendingStartRealRef.current === activeIndex) {
        pendingStartRealRef.current = null;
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
        // Section is completely offscreen: reset immediately behind poster so re-entry starts clean at 0s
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
        // Outgoing slide is still gliding off-screen: hold its last frame until transition settles,
        // then fade back to Frame 0 poster and silently rewind to 0s so next entry needs zero seek.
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
          }, 260);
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
        stepTrackBy(1, false);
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
    stepTrackBy,
  ]);

  const measureSlideStep = () => {
    const firstSlide = slideRefs.current[CLONE_COUNT];
    const track = trackRef.current;
    if (firstSlide && track) {
      const gap = parseFloat(window.getComputedStyle(track).columnGap || "16");
      const width = firstSlide.getBoundingClientRect().width;
      if (width > 0) {
        return width + (Number.isFinite(gap) ? gap : 16);
      }
    }
    return viewportRef.current?.clientWidth || 360;
  };

  const applyLiveDragDepth = (clampedDx: number, slideStep: number) => {
    if (reducedMotionRef.current) return;
    const progress = Math.max(-1, Math.min(1, clampedDx / Math.max(1, slideStep)));
    const absProgress = Math.abs(progress);
    const centerPos = trackIndexRef.current;

    const activeEl = slideRefs.current[centerPos];
    if (activeEl) {
      const scale = 1 - 0.028 * absProgress;
      const opacity = 1 - 0.22 * absProgress;
      activeEl.style.transform = `scale(${scale.toFixed(4)})`;
      activeEl.style.opacity = opacity.toFixed(3);
    }

    const neighborPos = progress < 0 ? centerPos + 1 : centerPos - 1;
    const oppositePos = progress < 0 ? centerPos - 1 : centerPos + 1;

    const neighborEl = slideRefs.current[neighborPos];
    if (neighborEl) {
      const scale = 0.972 + 0.028 * absProgress;
      const opacity = 0.78 + 0.22 * absProgress;
      neighborEl.style.transform = `scale(${scale.toFixed(4)})`;
      neighborEl.style.opacity = opacity.toFixed(3);
    }

    const oppositeEl = slideRefs.current[oppositePos];
    if (oppositeEl) {
      oppositeEl.style.transform = "scale(0.972)";
      oppositeEl.style.opacity = "0.78";
    }
  };

  const handleTrackTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.propertyName !== "transform") {
      return;
    }
    snapCloneToReal();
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

    if (
      trackIndexRef.current < CLONE_COUNT ||
      trackIndexRef.current >= CLONE_COUNT + totalCards
    ) {
      snapCloneToReal();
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

    const maxTravel = drag.slideStep * 1.1;
    const clampedDx = Math.max(-maxTravel, Math.min(maxTravel, dx));
    drag.currentDx = clampedDx;

    if (trackRef.current) {
      trackRef.current.style.setProperty("--drag-x", `${clampedDx}px`);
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
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);

    const threshold = drag.slideStep * 0.16;
    let delta = 0;

    if (!cancelled) {
      if (drag.currentDx <= -threshold || drag.velocityX <= -0.32) {
        delta = 1;
      } else if (drag.currentDx >= threshold || drag.velocityX >= 0.32) {
        delta = -1;
      }
    }

    setIsDragging(false);

    if (delta !== 0) {
      stepTrackBy(delta, true);
    } else {
      setIsInstant(false);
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
    stepTrackBy(event.deltaX > 0 ? 1 : -1, true);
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

  const trackStyle = {
    "--track-index": String(trackIndex),
  } as CSSProperties;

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
            {pickText(SITE_COPY.highlights.heading, lang)}
          </h2>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center text-[17px] font-normal tracking-[-0.022em] text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
          >
            {pickText(SITE_COPY.highlights.linkLabel, lang)}
          </Link>
        </div>
      </div>

      {/* Full-card horizontal sliding stage: entire 28px white card border moves smoothly */}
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
          ref={trackRef}
          style={trackStyle}
          data-instant={isInstant ? "true" : "false"}
          data-dragging={isDragging ? "true" : "false"}
          onTransitionEnd={handleTrackTransitionEnd}
          className="highlights-track"
        >
          {extendedSlides.map((slide, trackPos) => {
            const isVisualActive = trackPos === trackIndex;
            const isRealActive = !slide.isClone && slide.realIndex === activeIndex;
            const position =
              trackPos < trackIndex
                ? "prev"
                : trackPos > trackIndex
                  ? "next"
                  : "active";
            const titleText = pickText(slide.card.title, lang);
            const titleWords = titleText.split(/\s+/).filter(Boolean);

            return (
              <div
                key={slide.key}
                ref={(el) => {
                  slideRefs.current[trackPos] = el;
                }}
                id={slide.isClone ? undefined : `highlight-panel-${slide.card.id}`}
                role={slide.isClone ? undefined : "tabpanel"}
                aria-roledescription={slide.isClone ? undefined : "slide"}
                aria-labelledby={
                  slide.isClone ? undefined : `highlight-tab-${slide.card.id}`
                }
                aria-hidden={slide.isClone || !isRealActive}
                inert={slide.isClone || !isRealActive}
                aria-live={isRealActive && isPaused ? "polite" : "off"}
                data-active={isVisualActive ? "true" : "false"}
                data-position={position}
                className="highlights-slide rounded-[28px] bg-studio-mist ring-1 ring-black/[0.08]"
              >
                <Link
                  href={slide.card.href}
                  tabIndex={slide.isClone || !isRealActive ? -1 : 0}
                  draggable={false}
                  onDragStart={(e) => e.preventDefault()}
                  className={`highlights-card-link relative block aspect-[4/5] min-h-[440px] w-full overflow-hidden rounded-[28px] sm:aspect-[4/3] sm:min-h-[500px] lg:aspect-[16/9] lg:min-h-[560px] lg:max-h-[620px] ${
                    isDragging ? "cursor-grabbing" : "cursor-pointer"
                  }`}
                >
                  {/* Stable media stage: poster base guarantees zero black/seek flash; only the 3 real slides mount <video> */}
                  <div className="highlights-media-frame absolute inset-0 h-full w-full overflow-hidden rounded-[28px] bg-studio-mist">
                    <img
                      src={slide.card.poster}
                      alt={
                        slide.isClone || failedVideos[slide.card.id]
                          ? pickText(slide.card.mediaAlt, lang)
                          : ""
                      }
                      aria-hidden={!slide.isClone && !failedVideos[slide.card.id]}
                      width={1280}
                      height={720}
                      loading="eager"
                      decoding="async"
                      draggable={false}
                      className="pointer-events-none absolute inset-0 z-0 block h-full w-full object-cover object-center"
                    />

                    {!slide.isClone && !failedVideos[slide.card.id] && (
                      <video
                        ref={(el) => {
                          videoRefs.current[slide.realIndex] = el;
                          if (el) {
                            enforceMutedInline(el);
                          }
                        }}
                        src={slide.card.video}
                        aria-label={pickText(slide.card.mediaAlt, lang)}
                        width={1280}
                        height={720}
                        muted
                        playsInline
                        preload="auto"
                        disablePictureInPicture
                        disableRemotePlayback
                        tabIndex={-1}
                        draggable={false}
                        onCanPlay={(event) => {
                          const el = event.currentTarget;
                          if (
                            slide.realIndex === activeIndexRef.current &&
                            shouldPlayVideoRef.current &&
                            el.paused &&
                            !el.ended
                          ) {
                            playVideoSafely(slide.realIndex, el, false);
                          }
                        }}
                        onPlaying={() => {
                          if (slide.realIndex === activeIndexRef.current) {
                            setVideoVisible(slide.realIndex, true);
                          }
                        }}
                        onSeeked={(event) => {
                          const el = event.currentTarget;
                          if (
                            slide.realIndex === activeIndexRef.current &&
                            !el.paused &&
                            el.readyState >= 2
                          ) {
                            setVideoVisible(slide.realIndex, true);
                          }
                        }}
                        onError={() => {
                          setVideoVisible(slide.realIndex, false);
                          setFailedVideos((prev) =>
                            prev[slide.card.id]
                              ? prev
                              : { ...prev, [slide.card.id]: true }
                          );
                        }}
                        className={`highlights-video-layer pointer-events-none absolute inset-0 z-[1] block h-full w-full object-cover object-center ${
                          visibleVideos[slide.realIndex]
                            ? "opacity-100"
                            : "opacity-0"
                        }`}
                      />
                    )}
                  </div>

                  {/* Silky multi-stop gallery top veil (>= 5.20:1 WCAG AA even over pure black frames) */}
                  <div className="relative z-20 flex justify-center bg-[linear-gradient(180deg,rgba(255,255,255,0.84)_0%,rgba(255,255,255,0.68)_42%,rgba(255,255,255,0.56)_66%,rgba(255,255,255,0.16)_86%,rgba(255,255,255,0)_100%)] px-6 pb-16 pt-8 text-center sm:px-10 sm:pb-20 sm:pt-10 lg:px-14 lg:pb-24 lg:pt-12">
                    <h3 className="type-feature-heading max-w-[18ch] text-balance text-ink sm:max-w-[22ch] lg:max-w-[24ch]">
                      <span className="sr-only">{titleText}</span>
                      <span aria-hidden="true">
                        {titleWords.map((word, wordIdx) => (
                          <Fragment key={`${slide.key}-w-${wordIdx}`}>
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

                  {/* Subtle bottom atmospheric depth behind floating gallery destination pill */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-24 bg-[linear-gradient(0deg,rgba(29,29,31,0.18)_0%,rgba(29,29,31,0)_100%)]"
                  />

                  {/* Centered floating gallery destination pill: unmistakable clickable affordance */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex justify-center px-4 sm:bottom-6 lg:bottom-7">
                    <span className="highlights-card-pill inline-flex items-center gap-1.5 rounded-full bg-gallery-white/90 px-4 py-2 text-[13px] font-medium tracking-[-0.014em] text-ink ring-1 ring-black/[0.09] backdrop-blur-sm sm:px-5 sm:py-2.5 sm:text-[14px]">
                      <span>{pickText(slide.card.linkLabel, lang)}</span>
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className="highlights-card-chevron"
                      >
                        <path d="M4.5 2.5L8 6L4.5 9.5" />
                      </svg>
                    </span>
                  </div>

                  {/* Crisp optical inner specular rim for gallery-card precision */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-30 rounded-[28px] ring-1 ring-inset ring-white/45"
                  />
                </Link>
              </div>
            );
          })}
        </div>
      </div>

      {/* Centered Apple-style pagination pill with compositor animated loading fill + Play/Pause */}
      <div className="mx-auto mt-6 max-w-[1160px] px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-center gap-3">
          <div
            role="tablist"
            aria-label={pickText(SITE_COPY.highlights.heading, lang)}
            className="inline-flex h-12 items-center rounded-[36px] bg-[#d2d2d7]/65 px-2"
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
                  className={`flex min-h-[44px] items-center justify-center rounded-full transition-[min-width,background-color] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-ink/10 active:bg-ink/20 ${
                    isSelected ? "min-w-[68px]" : "min-w-[44px]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    data-selected={isSelected ? "true" : "false"}
                    className={`highlight-pill-track relative block h-2 rounded-full transition-[width,background-color] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isSelected ? "w-[48px] bg-[#76767b]" : "w-2 bg-[#626266]"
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
                ? pickText(SITE_COPY.highlights.playLabel, lang)
                : pickText(SITE_COPY.highlights.pauseLabel, lang)
            }
            className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#d2d2d7]/65 text-ink transition-[background-color,transform] duration-200 hover:bg-[#d2d2d7] active:scale-95 active:bg-hairline-silver"
          >
            {isPaused ? (
              <svg
                width="15"
                height="15"
                viewBox="0 0 14 14"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M4.2 2.4L11.6 7L4.2 11.6V2.4Z" />
              </svg>
            ) : (
              <svg
                width="15"
                height="15"
                viewBox="0 0 14 14"
                fill="currentColor"
                aria-hidden="true"
              >
                <rect x="3" y="2.4" width="2.75" height="9.2" rx="0.95" />
                <rect x="8.25" y="2.4" width="2.75" height="9.2" rx="0.95" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
