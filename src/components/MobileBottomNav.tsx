"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { lang } = useLanguage();
  const { hydrated, totalQuantity, openDrawer } = useCart();

  // Keep checkout and maintenance flows focused without distracting bottom bar
  if (
    pathname?.startsWith("/checkout") ||
    pathname?.startsWith("/admin") ||
    pathname === "/maintenance"
  ) {
    return null;
  }

  const isHome = pathname === "/";
  const isShop = pathname?.startsWith("/products") || pathname?.startsWith("/collections");
  const isSearch = pathname?.startsWith("/search");
  const isAccount = pathname?.startsWith("/account");

  return (
    <nav
      aria-label={lang === "ms" ? "Navigasi bawah mudah alih" : "Mobile bottom navigation"}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-hairline-silver bg-gallery-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto grid h-16 max-w-[600px] grid-cols-5 items-center px-1">
        <Link
          href="/"
          aria-current={isHome ? "page" : undefined}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] transition-colors ${
            isHome ? "font-semibold text-ink" : "text-slate hover:text-ink"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M3.5 9.2L10 3.7L16.5 9.2V16.2C16.5 16.64 16.14 17 15.7 17H12.2V12.5H7.8V17H4.3C3.86 17 3.5 16.64 3.5 16.2V9.2Z"
              stroke="currentColor"
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
          </svg>
          <span>{lang === "ms" ? "Utama" : "Home"}</span>
        </Link>

        <Link
          href="/products"
          aria-current={isShop ? "page" : undefined}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] transition-colors ${
            isShop ? "font-semibold text-ink" : "text-slate hover:text-ink"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <rect x="3" y="3" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.45" />
            <rect x="11" y="3" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.45" />
            <rect x="3" y="11" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.45" />
            <rect x="11" y="11" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.45" />
          </svg>
          <span>{lang === "ms" ? "Kedai" : "Shop"}</span>
        </Link>

        <Link
          href="/search"
          aria-current={isSearch ? "page" : undefined}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] transition-colors ${
            isSearch ? "font-semibold text-ink" : "text-slate hover:text-ink"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.45" />
            <path d="M13.2 13.2L17 17" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
          </svg>
          <span>{lang === "ms" ? "Cari" : "Search"}</span>
        </Link>

        <button
          type="button"
          onClick={openDrawer}
          aria-label={
            lang === "ms"
              ? `Troli (${hydrated ? totalQuantity : 0} item)`
              : `Bag (${hydrated ? totalQuantity : 0} items)`
          }
          className="relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] text-slate transition-colors hover:text-ink"
        >
          <span className="relative inline-flex">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M3.75 7H16.25L15.3 15.8C15.22 16.58 14.56 17.15 13.78 17.15H6.22C5.44 17.15 4.78 16.58 4.7 15.8L3.75 7Z"
                stroke="currentColor"
                strokeWidth="1.45"
                strokeLinejoin="round"
              />
              <path
                d="M7 7V5.4C7 3.74 8.34 2.4 10 2.4C11.66 2.4 13 3.74 13 5.4V7"
                stroke="currentColor"
                strokeWidth="1.45"
                strokeLinecap="round"
              />
            </svg>
            {hydrated && totalQuantity > 0 && (
              <span className="absolute -right-2.5 -top-1.5 inline-flex min-w-[17px] items-center justify-center rounded-full bg-ink px-1 text-[10px] font-semibold leading-[17px] tabular-nums text-gallery-white">
                {totalQuantity}
              </span>
            )}
          </span>
          <span>{lang === "ms" ? "Troli" : "Bag"}</span>
        </button>

        <Link
          href="/account"
          aria-current={isAccount ? "page" : undefined}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] transition-colors ${
            isAccount ? "font-semibold text-ink" : "text-slate hover:text-ink"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="6.8" r="3.2" stroke="currentColor" strokeWidth="1.45" />
            <path
              d="M4.2 16.5C4.8 13.8 7.1 12.2 10 12.2C12.9 12.2 15.2 13.8 15.8 16.5"
              stroke="currentColor"
              strokeWidth="1.45"
              strokeLinecap="round"
            />
          </svg>
          <span>{lang === "ms" ? "Akaun" : "Account"}</span>
        </Link>
      </div>
    </nav>
  );
}
