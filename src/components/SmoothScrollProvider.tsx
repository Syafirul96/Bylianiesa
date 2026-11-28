"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarseMq = window.matchMedia("(pointer: coarse)");

    let tick: ((time: number) => void) | null = null;

    const teardownLenis = () => {
      if (tick) {
        gsap.ticker.remove(tick);
        tick = null;
      }
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
    };

    const syncSmoothScroll = () => {
      // Use native hardware-composited touch momentum on phones/tablets and respect reduced motion.
      if (reducedMq.matches || coarseMq.matches) {
        teardownLenis();
        ScrollTrigger.refresh();
        return;
      }

      if (lenisRef.current) return;

      const lenis = new Lenis({
        duration: 1.05,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        stopInertiaOnNavigate: true,
        respectReducedMotion: true,
        prevent: (node) => Boolean(node.closest('[role="dialog"]')),
      });

      lenis.on("scroll", ScrollTrigger.update);

      tick = (time: number) => {
        lenis.raf(time * 1000);
      };

      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      lenisRef.current = lenis;
    };

    syncSmoothScroll();
    reducedMq.addEventListener("change", syncSmoothScroll);
    coarseMq.addEventListener("change", syncSmoothScroll);

    return () => {
      reducedMq.removeEventListener("change", syncSmoothScroll);
      coarseMq.removeEventListener("change", syncSmoothScroll);
      teardownLenis();
    };
  }, []);

  useEffect(() => {
    const onAnchorClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!target) return;
      const hash = target.getAttribute("href");
      if (!hash || hash === "#" || hash === "#main-content") return;
      const dest = document.getElementById(hash.slice(1));
      if (!dest) return;

      event.preventDefault();
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (lenisRef.current && !reduced) {
        lenisRef.current.scrollTo(dest, { offset: -72 });
      } else {
        dest.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
      }
    };

    document.addEventListener("click", onAnchorClick);
    return () => document.removeEventListener("click", onAnchorClick);
  }, []);

  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true, force: true });
    }
    window.scrollTo(0, 0);
    const id = window.requestAnimationFrame(() => {
      lenisRef.current?.resize();
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(id);
  }, [pathname]);

  return <>{children}</>;
}
