"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BylianiesaLogo } from "./BylianiesaLogo";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";
import { getCustomerSupportLabel } from "@/lib/i18n";

export function SiteFooter() {
  const pathname = usePathname();
  const { lang, setLang } = useLanguage();
  const cms = useCmsContent();
  const footerCopy = cms.siteCopy.footer;
  const whatsappUrl = cms.links.whatsappUrl;
  const hideBottomNav = pathname?.startsWith("/checkout") ?? false;

  return (
    <footer
      className={`border-t border-hairline-silver bg-studio-mist text-ink ${
        hideBottomNav ? "pb-0" : "pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0"
      }`}
    >
      <div className="mx-auto max-w-[1160px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          <div className="sm:col-span-2 lg:col-span-4">
            <Link href="/" className="inline-flex min-h-[44px] items-center">
              <BylianiesaLogo />
            </Link>
            <p className="type-body-small mt-3 max-w-sm text-slate">
              {pickText(footerCopy.tagline, lang)}
            </p>
            <div className="mt-4 flex flex-col items-start gap-1 text-[14px]">
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {pickText(footerCopy.liveNote, lang)}
              </Link>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center font-medium text-ink underline-offset-4 hover:text-apple-blue hover:underline"
              >
                {getCustomerSupportLabel(lang)}
              </a>
              <p className="py-1 text-[13px] text-slate">
                {pickText(footerCopy.postageNote, lang)}
              </p>
            </div>
          </div>

          <div className="lg:col-span-3">
            <h2 className="text-[12px] font-semibold tracking-[-0.01em] text-ink">
              {lang === "ms" ? "Kedai & Katalog" : "Shop & Catalog"}
            </h2>
            <ul className="mt-3 flex flex-col gap-0.5">
              {[
                { href: "/products", ms: "Semua Produk", en: "Shop All" },
                { href: "/collections", ms: "Koleksi", en: "Collections" },
                { href: "/promotions", ms: "Promosi", en: "Promotions" },
                { href: "/search", ms: "Carian Produk", en: "Search Products" },
                { href: "/wishlist", ms: "Senarai Hajat", en: "Wishlist" },
                { href: "/cart", ms: "Troli Beli-Belah", en: "Shopping Bag" },
              ].map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-[44px] items-center text-[14px] text-slate transition-colors hover:text-apple-blue"
                  >
                    {lang === "ms" ? item.ms : item.en}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h2 className="text-[12px] font-semibold tracking-[-0.01em] text-ink">
              {lang === "ms" ? "Pelanggan" : "Customer Care"}
            </h2>
            <ul className="mt-3 flex flex-col gap-0.5">
              {[
                { href: "/account", ms: "Akaun Saya", en: "My Account" },
                { href: "/track-order", ms: "Jejak Pesanan", en: "Track Order" },
                { href: "/payment", ms: "Maklumat Bayarcash", en: "Payment Info" },
                { href: "/faq", ms: "Soalan Lazim (FAQ)", en: "FAQ" },
                { href: "/about", ms: "Tentang Bylianiesa", en: "About Us" },
                { href: "/contact", ms: "Hubungi Kami", en: "Contact Us" },
              ].map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-[44px] items-center text-[14px] text-slate transition-colors hover:text-apple-blue"
                  >
                    {lang === "ms" ? item.ms : item.en}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <h2 className="text-[12px] font-semibold tracking-[-0.01em] text-ink">
              {lang === "ms" ? "Polisi & Panduan" : "Policies"}
            </h2>
            <ul className="mt-3 flex flex-col gap-0.5">
              {[
                {
                  href: "/shipping-policy",
                  ms: "Polisi Penghantaran",
                  en: "Shipping & Delivery Policy",
                },
                {
                  href: "/returns-policy",
                  ms: "Polisi Pemulangan & Bayaran Balik",
                  en: "Returns & Refund Policy",
                },
                {
                  href: "/privacy-policy",
                  ms: "Polisi Privasi",
                  en: "Privacy Policy",
                },
                {
                  href: "/terms",
                  ms: "Terma & Syarat",
                  en: "Terms & Conditions",
                },
              ].map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-[44px] items-center text-[14px] text-slate transition-colors hover:text-apple-blue"
                  >
                    {lang === "ms" ? item.ms : item.en}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-hairline-silver pt-6 sm:flex-row sm:items-center">
          <p className="text-[12px] text-slate">
            &copy; <span suppressHydrationWarning>{new Date().getFullYear()}</span>{" "}
            {pickText(footerCopy.copyright, lang)}
          </p>

          <div className="flex items-center gap-3 text-[12px]">
            <button
              type="button"
              onClick={() => setLang("ms")}
              aria-pressed={lang === "ms"}
              className={`min-h-[44px] rounded-[10px] px-2 transition-colors active:bg-control-gray active:text-ink ${
                lang === "ms"
                  ? "font-semibold text-ink underline underline-offset-4"
                  : "text-slate hover:text-ink"
              }`}
            >
              Bahasa Malaysia
            </button>
            <span aria-hidden="true" className="text-hairline-silver">
              |
            </span>
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={lang === "en"}
              className={`min-h-[44px] rounded-[10px] px-2 transition-colors active:bg-control-gray active:text-ink ${
                lang === "en"
                  ? "font-semibold text-ink underline underline-offset-4"
                  : "text-slate hover:text-ink"
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
