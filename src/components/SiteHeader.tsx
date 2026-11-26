"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BylianiesaLogo } from "./BylianiesaLogo";
import { useLanguage } from "@/context/LanguageContext";
import { SITE_COPY, pickText } from "@/data/content";

export function SiteHeader() {
  const pathname = usePathname();
  const { lang, setLang } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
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
    if (!menuOpen) return;

    firstMobileLinkRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <>
      <a href="#main-content" className="skip-link">
        {pickText(SITE_COPY.nav.skipToContent, lang)}
      </a>

      <header className="sticky top-0 z-40 border-b border-control-gray bg-gallery-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[10px] py-1 pr-2 transition-opacity hover:opacity-80 active:opacity-65"
            aria-label="Bylianiesa"
          >
            <BylianiesaLogo compact />
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 md:flex"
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
                      ? "font-semibold text-ink underline decoration-ink/35 decoration-[1.5px] underline-offset-8"
                      : "font-normal text-ink/80 hover:text-apple-blue active:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Desktop Right Controls */}
          <div className="hidden items-center gap-3 md:flex">
            <div
              role="group"
              aria-label={pickText(SITE_COPY.nav.languageLabel, lang)}
              className="inline-flex items-center rounded-full border border-steel bg-gallery-white p-0.5"
            >
              <button
                type="button"
                onClick={() => setLang("ms")}
                aria-pressed={lang === "ms"}
                className={`min-h-[44px] min-w-[44px] rounded-full px-3 text-[12px] font-medium transition-colors ${
                  lang === "ms"
                    ? "bg-ink text-gallery-white active:opacity-85"
                    : "text-ink hover:bg-studio-mist active:bg-control-gray"
                }`}
              >
                BM
              </button>
              <button
                type="button"
                onClick={() => setLang("en")}
                aria-pressed={lang === "en"}
                className={`min-h-[44px] min-w-[44px] rounded-full px-3 text-[12px] font-medium transition-colors ${
                  lang === "en"
                    ? "bg-ink text-gallery-white active:opacity-85"
                    : "text-ink hover:bg-studio-mist active:bg-control-gray"
                }`}
              >
                EN
              </button>
            </div>

            <Link
              href="/contact"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-4 text-[13px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
            >
              {pickText(SITE_COPY.nav.primaryCta, lang)}
            </Link>
          </div>

          {/* Mobile Controls */}
          <div className="flex items-center gap-2 md:hidden">
            <div
              role="group"
              aria-label={pickText(SITE_COPY.nav.languageLabel, lang)}
              className="inline-flex items-center rounded-full border border-steel bg-gallery-white p-0.5"
            >
              <button
                type="button"
                onClick={() => setLang("ms")}
                aria-pressed={lang === "ms"}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 text-[12px] font-medium transition-colors ${
                  lang === "ms"
                    ? "bg-ink text-gallery-white active:opacity-85"
                    : "text-ink hover:bg-studio-mist active:bg-control-gray"
                }`}
              >
                BM
              </button>
              <button
                type="button"
                onClick={() => setLang("en")}
                aria-pressed={lang === "en"}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 text-[12px] font-medium transition-colors ${
                  lang === "en"
                    ? "bg-ink text-gallery-white active:opacity-85"
                    : "text-ink hover:bg-studio-mist active:bg-control-gray"
                }`}
              >
                EN
              </button>
            </div>

            <button
              ref={triggerRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-panel"
              className="inline-flex min-h-[44px] min-w-[68px] items-center justify-center rounded-full border border-steel px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
            >
              {menuOpen
                ? pickText(SITE_COPY.nav.menuClose, lang)
                : pickText(SITE_COPY.nav.menuOpen, lang)}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Surface (#fafafc Paper Frost per DESIGN.md) */}
        {menuOpen && (
          <nav
            id="mobile-nav-panel"
            aria-label="Mobile navigation"
            className="border-t border-control-gray bg-paper-frost px-4 pb-6 pt-3 md:hidden"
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
                    className={`flex min-h-[48px] items-center justify-between rounded-[14px] px-4 text-[17px] tracking-[-0.02em] transition-colors ${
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

              <Link
                href="/contact"
                onClick={() => setMenuOpen(false)}
                className="mt-2 flex min-h-[48px] items-center justify-center rounded-full bg-pricing-blue px-5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
              >
                {pickText(SITE_COPY.nav.primaryCta, lang)}
              </Link>
            </div>
          </nav>
        )}
      </header>
    </>
  );
}
