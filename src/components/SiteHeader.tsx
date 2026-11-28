"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BylianiesaLogo } from "./BylianiesaLogo";
import { useLanguage } from "@/context/LanguageContext";
import { SITE_COPY, TIKTOK_URL, pickText } from "@/data/content";

export function SiteHeader() {
  const pathname = usePathname();
  const { lang } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);
  const firstMobileLinkRef = useRef<HTMLAnchorElement>(null);

  const navItems = [
    { href: "/", label: pickText(SITE_COPY.nav.home, lang) },
    { href: "/products", label: pickText(SITE_COPY.nav.products, lang) },
    { href: "/contact", label: pickText(SITE_COPY.nav.contact, lang) },
  ];

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setMenuOpen(false);
      }
    };
    mq.addEventListener("change", onDesktop);
    return () => mq.removeEventListener("change", onDesktop);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = window.requestAnimationFrame(() => {
      firstMobileLinkRef.current?.focus({ preventScroll: true });
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;

      const panelFocusables = mobilePanelRef.current
        ? Array.from(
            mobilePanelRef.current.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          )
        : [];
      const focusOrder: HTMLElement[] = [
        ...(triggerRef.current ? [triggerRef.current] : []),
        ...panelFocusables,
      ];
      if (focusOrder.length === 0) return;

      const first = focusOrder[0];
      const last = focusOrder[focusOrder.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !focusOrder.includes(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !focusOrder.includes(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  return (
    <>
      <a href="#main-content" className="skip-link">
        {pickText(SITE_COPY.nav.skipToContent, lang)}
      </a>

      {/* Soft backdrop veil separating opened mobile navigation from page content */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden={!menuOpen}
        aria-label={pickText(SITE_COPY.nav.menuClose, lang)}
        disabled={!menuOpen}
        onClick={() => {
          setMenuOpen(false);
          triggerRef.current?.focus();
        }}
        className={`fixed inset-x-0 bottom-0 top-[57px] z-30 border-0 bg-ink/25 p-0 transition-opacity duration-300 ease-out md:hidden ${
          menuOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      <header className="sticky top-0 z-40 border-b border-control-gray bg-gallery-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-4 px-4 sm:px-6 md:grid md:grid-cols-[1fr_auto_1fr] lg:px-8">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-self-start rounded-[10px] py-1 pr-2 transition-opacity hover:opacity-80 active:opacity-65"
            aria-label="Bylianiesa"
          >
            <BylianiesaLogo compact />
          </Link>

          {/* Desktop Navigation (strictly centered in 3-column grid) */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 justify-self-center md:flex"
          >
            {navItems.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex min-h-[44px] items-center rounded-[10px] px-4 text-[14px] tracking-[-0.01em] transition-colors ${
                    isActive
                      ? "font-semibold text-ink underline decoration-ink/60 decoration-[1.5px] underline-offset-8"
                      : "font-normal text-ink/80 hover:text-apple-blue active:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Desktop Right Control */}
          <div className="hidden items-center gap-3 justify-self-end md:flex">
            <a
              href={TIKTOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-4 text-[13px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
            >
              {pickText(SITE_COPY.nav.primaryCta, lang)}
            </a>
          </div>

          {/* Mobile Menu Trigger with morphing two-line affordance */}
          <div className="flex items-center md:hidden">
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-panel"
              className={`inline-flex min-h-[44px] min-w-[84px] items-center justify-center gap-2 rounded-full border px-4 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-200 ease-out active:scale-[0.97] ${
                menuOpen
                  ? "border-ink bg-ink text-gallery-white hover:opacity-90"
                  : "border-steel bg-gallery-white text-ink hover:bg-studio-mist active:bg-control-gray"
              }`}
            >
              <span
                aria-hidden="true"
                className="relative flex h-3.5 w-3.5 items-center justify-center"
              >
                <span
                  className={`absolute block h-[1.5px] w-3 rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    menuOpen ? "translate-y-0 rotate-45" : "-translate-y-[3px]"
                  }`}
                />
                <span
                  className={`absolute block h-[1.5px] w-3 rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    menuOpen ? "translate-y-0 -rotate-45" : "translate-y-[3px]"
                  }`}
                />
              </span>
              <span>
                {menuOpen
                  ? pickText(SITE_COPY.nav.menuClose, lang)
                  : pickText(SITE_COPY.nav.menuOpen, lang)}
              </span>
            </button>
          </div>
        </div>

        {/* Smoothly expanding/collapsing Mobile Drawer (#fafafc Paper Frost per DESIGN.md) */}
        <div
          ref={mobilePanelRef}
          id="mobile-nav-panel"
          aria-hidden={!menuOpen}
          inert={!menuOpen}
          className={`grid overflow-hidden border-control-gray bg-paper-frost transition-[grid-template-rows,opacity,visibility,border-color] ease-[cubic-bezier(0.22,1,0.36,1)] md:hidden ${
            menuOpen
              ? "visible grid-rows-[1fr] border-t opacity-100 duration-[360ms]"
              : "invisible pointer-events-none grid-rows-[0fr] border-t-0 opacity-0 duration-[260ms]"
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <nav
              aria-label="Mobile navigation"
              className={`px-4 pb-6 pt-3 transition-transform duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                menuOpen ? "translate-y-0" : "-translate-y-2.5"
              }`}
            >
              <div className="mx-auto flex max-w-[1160px] flex-col gap-2">
                {navItems.map((item, idx) => {
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      ref={idx === 0 ? firstMobileLinkRef : undefined}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => setMenuOpen(false)}
                      style={{
                        transitionDelay: menuOpen ? `${45 + idx * 40}ms` : "0ms",
                      }}
                      className={`flex min-h-[48px] items-center justify-between rounded-[10px] px-4 text-[17px] tracking-[-0.02em] transition-[opacity,transform,background-color,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        menuOpen
                          ? "translate-y-0 opacity-100"
                          : "-translate-y-1.5 opacity-0"
                      } ${
                        isActive
                          ? "bg-gallery-white font-semibold text-ink shadow-subtle"
                          : "font-normal text-ink hover:bg-gallery-white/80 active:bg-studio-mist"
                      }`}
                    >
                      <span>{item.label}</span>
                      {isActive && (
                        <span className="text-[12px] font-medium text-slate">
                          {lang === "ms" ? "Semasa" : "Current"}
                        </span>
                      )}
                    </Link>
                  );
                })}

                <a
                  href={TIKTOK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenuOpen(false)}
                  style={{
                    transitionDelay: menuOpen
                      ? `${45 + navItems.length * 40}ms`
                      : "0ms",
                  }}
                  className={`mt-2 flex min-h-[48px] items-center justify-center rounded-full bg-pricing-blue px-5 text-[15px] font-medium text-gallery-white transition-[opacity,transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-apple-blue active:opacity-90 ${
                    menuOpen
                      ? "translate-y-0 opacity-100"
                      : "-translate-y-1.5 opacity-0"
                  }`}
                >
                  {pickText(SITE_COPY.nav.primaryCta, lang)}
                </a>
              </div>
            </nav>
          </div>
        </div>
      </header>
    </>
  );
}
