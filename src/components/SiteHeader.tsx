"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BylianiesaLogo } from "@/components/BylianiesaLogo";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { useCart } from "@/context/CartContext";
import { useStorefrontPrefs } from "@/context/StorefrontPrefsContext";
import { pickText } from "@/data/content";
import { computeDiscountPercentage } from "@/lib/productEngine";

function BagIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="M3.25 6.25H14.75L13.9 14.4C13.82 15.17 13.17 15.75 12.4 15.75H5.6C4.83 15.75 4.18 15.17 4.1 14.4L3.25 6.25Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M6.25 6.25V4.85C6.25 3.33 7.48 2.1 9 2.1C10.52 2.1 11.75 3.33 11.75 4.85V6.25"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="8.25" cy="8.25" r="5.25" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M12.25 12.25L15.75 15.75"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HeartIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 18 18"
      fill={filled ? "currentColor" : "none"}
      aria-hidden="true"
    >
      <path
        d="M9 15.1L7.95 14.15C4.22 10.77 1.75 8.53 1.75 5.8C1.75 3.55 3.51 1.8 5.75 1.8C7.02 1.8 8.24 2.39 9 3.32C9.76 2.39 10.98 1.8 12.25 1.8C14.49 1.8 16.25 3.55 16.25 5.8C16.25 8.53 13.78 10.77 10.05 14.16L9 15.1Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="6" r="3" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M3.5 15C4.2 12.5 6.3 11 9 11C11.7 11 13.8 12.5 14.5 15"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

const DEFAULT_CATEGORY_LABELS: Record<string, { ms: string; en: string }> = {
  charms: { ms: "Charm & Borong", en: "Charms & Bulk" },
  keychain: { ms: "Keychain", en: "Keychains" },
  "diy-hardware": { ms: "Alat DIY", en: "DIY Hardware" },
  custom: { ms: "Tempahan Custom", en: "Custom Orders" },
};

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const { hydrated, totalQuantity, openDrawer } = useCart();
  const { hydrated: prefsHydrated, wishlistIds } = useStorefrontPrefs();
  const navCopy = cms.siteCopy.nav;

  const activeProducts = useMemo(
    () => cms.products.filter((p) => p.status === "active" && !p.archivedAt),
    [cms.products]
  );

  const hasPromotions = useMemo(
    () =>
      activeProducts.some(
        (p) => computeDiscountPercentage(p.priceSen, p.compareAtPriceSen) !== null
      ),
    [activeProducts]
  );

  const quickCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; ms: string; en: string }> = [];
    for (const p of activeProducts) {
      if (!seen.has(p.categoryId)) {
        seen.add(p.categoryId);
        const mapped = DEFAULT_CATEGORY_LABELS[p.categoryId];
        list.push({
          id: p.categoryId,
          ms: mapped?.ms ?? p.categoryId,
          en: mapped?.en ?? p.categoryId,
        });
      }
    }
    return list;
  }, [activeProducts]);

  const bagAriaLabel =
    lang === "ms"
      ? `Buka troli beli-belah (${hydrated ? totalQuantity : 0} item)`
      : `Open shopping bag (${hydrated ? totalQuantity : 0} items)`;
  const wishlistCount = prefsHydrated ? wishlistIds.length : 0;
  const wishlistAriaLabel =
    lang === "ms"
      ? `Senarai hajat (${wishlistCount} item)`
      : `Wishlist (${wishlistCount} items)`;

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [headerQuery, setHeaderQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);
  const firstMobileLinkRef = useRef<HTMLAnchorElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const navItems = useMemo(() => {
    const items = [
      { href: "/", label: pickText(navCopy.home, lang) },
      { href: "/products", label: lang === "ms" ? "Kedai" : "Shop All" },
      { href: "/collections", label: lang === "ms" ? "Koleksi" : "Collections" },
    ];
    if (hasPromotions) {
      items.push({
        href: "/promotions",
        label: lang === "ms" ? "Promosi" : "Promotions",
      });
    }
    items.push(
      {
        href: "/track-order",
        label: lang === "ms" ? "Jejak Pesanan" : "Track Order",
      },
      { href: "/about", label: lang === "ms" ? "Tentang Kami" : "About" },
      { href: "/contact", label: pickText(navCopy.contact, lang) }
    );
    return items;
  }, [navCopy.home, navCopy.contact, lang, hasPromotions]);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!searchOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSearchOpen(false);
        searchTriggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [searchOpen]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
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
              'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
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

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = headerQuery.trim();
    setSearchOpen(false);
    setMenuOpen(false);
    router.push(
      cleaned ? `/search?q=${encodeURIComponent(cleaned)}` : "/search"
    );
  };

  return (
    <>
      <a href="#main-content" className="skip-link">
        {pickText(navCopy.skipToContent, lang)}
      </a>

      <button
        type="button"
        tabIndex={-1}
        aria-hidden={!menuOpen}
        aria-label={pickText(navCopy.menuClose, lang)}
        disabled={!menuOpen}
        onClick={() => {
          setMenuOpen(false);
          triggerRef.current?.focus();
        }}
        className={`fixed inset-x-0 bottom-0 top-[57px] z-30 border-0 bg-ink/25 p-0 transition-opacity duration-300 ease-out lg:hidden ${
          menuOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      <header className="sticky top-0 z-40 border-b border-control-gray bg-gallery-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-[10px] py-1 pr-2 transition-opacity hover:opacity-80 active:opacity-65"
          >
            <BylianiesaLogo compact />
          </Link>

          <nav
            aria-label={lang === "ms" ? "Navigasi utama" : "Primary navigation"}
            className="hidden items-center gap-0.5 lg:flex"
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
                  className={`inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center rounded-[10px] px-2 text-[13px] tracking-[-0.01em] transition-colors xl:px-3 ${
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

          <div className="hidden items-center gap-1 lg:flex xl:gap-1.5">
            <button
              ref={searchTriggerRef}
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-expanded={searchOpen}
              aria-label={lang === "ms" ? "Cari produk" : "Search products"}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-hairline-silver bg-gallery-white text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
            >
              <SearchIcon />
            </button>

            <Link
              href="/wishlist"
              aria-label={wishlistAriaLabel}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-full border border-hairline-silver bg-gallery-white px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
            >
              <HeartIcon filled={wishlistCount > 0} />
              {wishlistCount > 0 && (
                <span className="tabular-nums text-[12px] font-semibold text-ink">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <Link
              href="/account"
              aria-label={lang === "ms" ? "Akaun pelanggan" : "Customer account"}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-hairline-silver bg-gallery-white text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
            >
              <UserIcon />
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              aria-label={bagAriaLabel}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-hairline-silver bg-gallery-white px-3 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
            >
              <BagIcon />
              {hydrated && totalQuantity > 0 && (
                <span className="tabular-nums text-[12px] font-semibold text-ink">
                  {totalQuantity}
                </span>
              )}
            </button>

            <Link
              href="/products"
              className="inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center rounded-full bg-pricing-blue px-4 text-[13px] font-medium tracking-[-0.01em] text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
            >
              {pickText(navCopy.primaryCta, lang)}
            </Link>
          </div>

          <div className="flex items-center gap-1.5 lg:hidden">
            <Link
              href="/wishlist"
              aria-label={wishlistAriaLabel}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full border border-hairline-silver bg-gallery-white px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
            >
              <HeartIcon filled={wishlistCount > 0} />
              {wishlistCount > 0 && (
                <span className="tabular-nums text-[12px] font-semibold text-ink">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <button
              ref={triggerRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-panel"
              className={`inline-flex min-h-[44px] min-w-[80px] items-center justify-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-200 ease-out active:scale-[0.97] ${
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
                  ? pickText(navCopy.menuClose, lang)
                  : pickText(navCopy.menuOpen, lang)}
              </span>
            </button>
          </div>
        </div>

        {/* Desktop quick search strip */}
        {searchOpen && (
          <div className="hidden border-t border-hairline-silver bg-gallery-white lg:block">
            <form
              onSubmit={handleSearchSubmit}
              className="mx-auto flex max-w-[1160px] items-center gap-3 px-4 py-3 sm:px-6 lg:px-8"
            >
              <label htmlFor="header-search-input" className="sr-only">
                {lang === "ms" ? "Cari produk Bylianiesa" : "Search Bylianiesa products"}
              </label>
              <input
                ref={searchInputRef}
                id="header-search-input"
                type="search"
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder={
                  lang === "ms"
                    ? "Cari produk mengikut nama, kategori, atau SKU..."
                    : "Search products by name, category, or SKU..."
                }
                className="search-input-clean min-h-[44px] flex-1 rounded-full border border-steel bg-studio-mist px-5 text-[14px] text-ink placeholder:text-slate"
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-ink px-5 text-[13px] font-medium text-gallery-white transition-opacity hover:opacity-85"
              >
                {lang === "ms" ? "Cari" : "Search"}
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
              >
                {lang === "ms" ? "Tutup" : "Close"}
              </button>
            </form>
          </div>
        )}

        <div
          ref={mobilePanelRef}
          id="mobile-nav-panel"
          aria-hidden={!menuOpen}
          inert={!menuOpen}
          className={`grid overflow-hidden border-control-gray bg-paper-frost transition-[grid-template-rows,opacity,visibility,border-color] ease-[cubic-bezier(0.22,1,0.36,1)] lg:hidden ${
            menuOpen
              ? "visible grid-rows-[1fr] border-t opacity-100 duration-[320ms]"
              : "invisible pointer-events-none grid-rows-[0fr] border-t-0 opacity-0 duration-[220ms]"
          }`}
        >
          <div className="min-h-0 max-h-[calc(100dvh-57px)] overflow-y-auto">
            <nav
              aria-label={lang === "ms" ? "Navigasi mudah alih" : "Mobile navigation"}
              className="px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-3 sm:px-6"
            >
              <div className="mx-auto flex max-w-[1160px] flex-col gap-1.5">
                <form onSubmit={handleSearchSubmit} className="mb-2 flex gap-2">
                  <label htmlFor="mobile-header-search" className="sr-only">
                    {lang === "ms" ? "Cari produk" : "Search products"}
                  </label>
                  <input
                    id="mobile-header-search"
                    type="search"
                    value={headerQuery}
                    onChange={(e) => setHeaderQuery(e.target.value)}
                    placeholder={
                      lang === "ms"
                        ? "Cari produk atau kategori..."
                        : "Search products or categories..."
                    }
                    className="search-input-clean min-h-[44px] flex-1 rounded-full border border-steel bg-gallery-white px-4 text-[14px] text-ink placeholder:text-slate"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white"
                  >
                    {lang === "ms" ? "Cari" : "Search"}
                  </button>
                </form>

                {[
                  ...navItems,
                  { href: "/faq", label: "FAQ" },
                  { href: "/payment", label: pickText(navCopy.payment, lang) },
                  { href: "/cart", label: lang === "ms" ? "Troli Penuh" : "Shopping Bag" },
                ].map((item, idx) => {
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
                      className={`flex min-h-[46px] items-center justify-between rounded-[10px] px-4 text-[16px] tracking-[-0.015em] transition-colors ${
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

                {quickCategories.length > 0 && (
                  <div className="mt-2 border-t border-hairline-silver pt-3">
                    <p className="mb-2 px-1 text-[12px] font-medium text-slate">
                      {lang === "ms" ? "Kategori Katalog" : "Catalog Categories"}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {quickCategories.map((cat) => (
                        <Link
                          key={cat.id}
                          href={`/products?category=${encodeURIComponent(cat.id)}`}
                          onClick={() => setMenuOpen(false)}
                          className="inline-flex min-h-[44px] items-center rounded-full border border-hairline-silver bg-gallery-white px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
                        >
                          {lang === "ms" ? cat.ms : cat.en}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                <Link
                  href="/products"
                  onClick={() => setMenuOpen(false)}
                  className="mt-3 flex min-h-[48px] items-center justify-center rounded-full bg-pricing-blue px-5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                >
                  {pickText(navCopy.primaryCta, lang)}
                </Link>
              </div>
            </nav>
          </div>
        </div>
      </header>
    </>
  );
}
