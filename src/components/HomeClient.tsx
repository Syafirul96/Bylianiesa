"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { useCart } from "@/context/CartContext";
import { pickText } from "@/data/content";
import type { ProductItem } from "@/data/products";
import {
  computeDiscountPercentage,
  evaluateProductAvailability,
  formatSenToMyr,
  getActiveVariants,
} from "@/lib/productEngine";
import { HeroVideoSequence } from "./HeroVideoSequence";
import { HighlightsCarousel } from "./HighlightsCarousel";
import { MaterialFocusTabs } from "./MaterialFocusTabs";

gsap.registerPlugin(ScrollTrigger);

const CATEGORY_CARDS: Record<
  string,
  { ms: string; en: string; descMs: string; descEn: string }
> = {
  charms: {
    ms: "Charm & Pek Borong",
    en: "Charms & Bulk Packs",
    descMs: "Charm resin dan akrilik untuk kraf DIY serta jualan semula.",
    descEn: "Resin and acrylic charms curated for DIY crafting and resale.",
  },
  keychain: {
    ms: "Keychain Siap",
    en: "Ready Keychains",
    descMs: "Keychain sedia pakai dengan kemasan clasp logam.",
    descEn: "Ready-to-gift keychains assembled with metal lobster clasps.",
  },
  "diy-hardware": {
    ms: "Alat & Komponen DIY",
    en: "DIY Hardware & Beads",
    descMs: "Lobster clasp, jump ring, dan set manik bagi pembina kraf.",
    descEn: "Lobster clasps, jump rings, and bead sets for makers.",
  },
  custom: {
    ms: "Tempahan Custom",
    en: "Custom Orders",
    descMs: "Susunan nama, warna, dan karakter mengikut permintaan.",
    descEn: "Personalized names, colours, and character pairings.",
  },
};

function HomeProductCard({
  product,
  lang,
  onQuickAdd,
}: {
  product: ProductItem;
  lang: "ms" | "en";
  onQuickAdd: (p: ProductItem) => void;
}) {
  const firstVar = getActiveVariants(product)[0] ?? null;
  const avail = evaluateProductAvailability(product, firstVar);
  const discountPct = computeDiscountPercentage(
    avail.effectivePriceSen,
    avail.effectiveCompareAtPriceSen
  );
  const primaryImg = product.images[0];
  const name = lang === "ms" ? product.nameMs : product.nameEn;

  return (
    <article className="group flex flex-col overflow-hidden rounded-[24px] border border-hairline-silver bg-gallery-white">
      <Link
        href={`/products/${product.slug}`}
        className="relative block overflow-hidden bg-studio-mist"
      >
        {primaryImg && (
          <img
            src={primaryImg.url}
            alt={
              lang === "ms"
                ? primaryImg.altMs || product.nameMs
                : primaryImg.altEn || product.nameEn
            }
            width={primaryImg.width || 1200}
            height={primaryImg.height || 896}
            loading="lazy"
            decoding="async"
            className="block aspect-[4/3] w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
          {discountPct !== null && (
            <span className="rounded-full bg-pricing-blue px-2.5 py-0.5 tabular-nums text-gallery-white">
              {`-${discountPct}%`}
            </span>
          )}
          {product.newArrival && (
            <span className="rounded-full bg-ink px-2.5 py-0.5 text-gallery-white">
              {lang === "ms" ? "Terbaharu" : "New"}
            </span>
          )}
          {product.bestSeller && (
            <span className="rounded-full border border-hairline-silver bg-gallery-white/95 px-2.5 py-0.5 text-launch-orange">
              {lang === "ms" ? "Terlaris" : "Best Seller"}
            </span>
          )}
          {avail.state === "out_of_stock" && (
            <span className="rounded-full border border-hairline-silver bg-gallery-white/95 px-2.5 py-0.5 text-launch-orange">
              {lang === "ms" ? "Stok Habis" : "Out of Stock"}
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <h3 className="text-[17px] font-semibold leading-snug tracking-[-0.015em] text-ink">
            <Link
              href={`/products/${product.slug}`}
              className="block transition-colors hover:text-apple-blue"
            >
              {name}
            </Link>
          </h3>
          <p className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-slate">
            {lang === "ms" ? product.descriptionMs : product.descriptionEn}
          </p>
        </div>

        <div className="mt-4 space-y-3 border-t border-hairline-silver pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            {avail.effectivePriceSen !== null ? (
              <div className="flex items-baseline gap-2">
                <span className="text-[18px] font-semibold tabular-nums text-ink">
                  {formatSenToMyr(avail.effectivePriceSen)}
                </span>
                {avail.effectiveCompareAtPriceSen !== null && (
                  <span className="text-[13px] tabular-nums text-slate line-through">
                    {formatSenToMyr(avail.effectiveCompareAtPriceSen)}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[14px] font-medium text-ink">
                {pickText(product.price, lang)}
              </span>
            )}
            <span className="text-[12px] text-slate">
              {avail.websitePurchasable
                ? lang === "ms"
                  ? "Beli Terus"
                  : "Direct Buy"
                : lang === "ms"
                  ? "Rujukan Katalog"
                  : "Catalog Item"}
            </span>
          </div>

          <div className="flex gap-2">
            {avail.websitePurchasable &&
            product.customOptions.length === 0 &&
            getActiveVariants(product).length <= 1 ? (
              <button
                type="button"
                onClick={() => onQuickAdd(product)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-pricing-blue px-4 text-[13px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
              >
                {lang === "ms" ? "Tambah ke Troli" : "Add to Bag"}
              </button>
            ) : (
              <Link
                href={`/products/${product.slug}`}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
              >
                {avail.websitePurchasable && getActiveVariants(product).length > 1
                  ? lang === "ms"
                    ? "Pilih Varian"
                    : "Select Options"
                  : lang === "ms"
                    ? "Lihat Butiran"
                    : "View Details"}
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function HomeClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const { addItem, openDrawer } = useCart();
  const storyCopy = cms.siteCopy.story;
  const closingCopy = cms.siteCopy.closing;
  const storySectionRef = useRef<HTMLElement>(null);
  const storyMediaRef = useRef<HTMLDivElement>(null);

  const activeProducts = useMemo(
    () => cms.products.filter((p) => p.status === "active" && !p.archivedAt),
    [cms.products]
  );

  // Strictly real database products for each discovery band
  const featuredProducts = useMemo(() => {
    const flagged = activeProducts.filter(
      (p) => p.featured || p.purchaseMode !== "live_only"
    );
    return (flagged.length > 0 ? flagged : activeProducts).slice(0, 6);
  }, [activeProducts]);

  const bestSellers = useMemo(
    () => activeProducts.filter((p) => p.bestSeller).slice(0, 3),
    [activeProducts]
  );

  const newArrivals = useMemo(
    () => activeProducts.filter((p) => p.newArrival).slice(0, 3),
    [activeProducts]
  );

  const promoProducts = useMemo(
    () =>
      activeProducts
        .filter(
          (p) =>
            computeDiscountPercentage(p.priceSen, p.compareAtPriceSen) !== null
        )
        .slice(0, 3),
    [activeProducts]
  );

  const categorySummaries = useMemo(() => {
    const counts = new Map<string, { count: number; image: string }>();
    for (const p of activeProducts) {
      const prev = counts.get(p.categoryId);
      if (!prev) {
        counts.set(p.categoryId, {
          count: 1,
          image: p.images[0]?.url || "/images/products/charms-pack.jpg",
        });
      } else {
        prev.count += 1;
      }
    }
    return Array.from(counts.entries()).map(([id, meta]) => {
      const copy = CATEGORY_CARDS[id];
      return {
        id,
        count: meta.count,
        image: meta.image,
        label: copy ? (lang === "ms" ? copy.ms : copy.en) : id,
        description: copy
          ? lang === "ms"
            ? copy.descMs
            : copy.descEn
          : "",
      };
    });
  }, [activeProducts, lang]);

  const handleQuickAdd = (product: ProductItem) => {
    const firstVar = getActiveVariants(product)[0] ?? null;
    const avail = evaluateProductAvailability(product, firstVar);
    if (!avail.websitePurchasable) return;
    addItem({
      productId: product.id,
      variantId: firstVar?.variantId ?? null,
      customOptions: {},
      quantity: 1,
      maxStock: avail.effectiveStockQuantity,
    });
    openDrawer();
  };

  useEffect(() => {
    if (!storySectionRef.current || !storyMediaRef.current) {
      return;
    }

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(
        storyMediaRef.current,
        { y: 24, scale: 0.985 },
        {
          y: 0,
          scale: 1,
          ease: "none",
          scrollTrigger: {
            trigger: storySectionRef.current,
            start: "top 82%",
            end: "center center",
            scrub: 0.6,
          },
        }
      );
    });

    return () => mm.revert();
  }, []);

  return (
    <div>
      <HeroVideoSequence />

      <HighlightsCarousel />

      {/* Live Neon Catalog Showcase */}
      {featuredProducts.length > 0 && (
        <section
          aria-labelledby="home-catalog-heading"
          className="bg-gallery-white py-14 sm:py-20 lg:py-[90px]"
        >
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="type-kicker text-ink">
                  {lang === "ms" ? "Katalog Semasa" : "Live Catalog"}
                </p>
                <h2
                  id="home-catalog-heading"
                  className="type-section-heading mt-2 text-ink"
                >
                  {lang === "ms"
                    ? "Pilihan Produk Bylianiesa"
                    : "Featured Bylianiesa Pieces"}
                </h2>
              </div>
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {lang === "ms" ? "Lihat semua produk" : "Shop all products"}
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featuredProducts.map((product) => (
                <HomeProductCard
                  key={product.id}
                  product={product}
                  lang={lang}
                  onQuickAdd={handleQuickAdd}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Best Sellers & New Arrivals Bands (only shown when real flagged products exist in DB) */}
      {bestSellers.length > 0 && (
        <section
          aria-labelledby="home-bestsellers-heading"
          className="border-t border-hairline-silver bg-studio-mist py-14 sm:py-20"
        >
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[12px] font-semibold text-launch-orange">
                  {lang === "ms" ? "Pilihan Pelanggan" : "Customer Favorites"}
                </p>
                <h2
                  id="home-bestsellers-heading"
                  className="type-feature-heading mt-2 text-ink"
                >
                  {lang === "ms" ? "Produk Terlaris" : "Best Sellers"}
                </h2>
              </div>
              <Link
                href="/products?badge=best_seller"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {lang === "ms" ? "Lihat semua terlaris" : "View all best sellers"}
              </Link>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {bestSellers.map((product) => (
                <HomeProductCard
                  key={`best-${product.id}`}
                  product={product}
                  lang={lang}
                  onQuickAdd={handleQuickAdd}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {newArrivals.length > 0 && (
        <section
          aria-labelledby="home-newarrivals-heading"
          className="border-t border-hairline-silver bg-gallery-white py-14 sm:py-20"
        >
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="type-kicker text-ink">
                  {lang === "ms" ? "Stok Baharu" : "Fresh Stock"}
                </p>
                <h2
                  id="home-newarrivals-heading"
                  className="type-feature-heading mt-2 text-ink"
                >
                  {lang === "ms" ? "Ketibaan Terbaharu" : "New Arrivals"}
                </h2>
              </div>
              <Link
                href="/products?badge=new_arrival"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {lang === "ms" ? "Lihat ketibaan baharu" : "View new arrivals"}
              </Link>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {newArrivals.map((product) => (
                <HomeProductCard
                  key={`new-${product.id}`}
                  product={product}
                  lang={lang}
                  onQuickAdd={handleQuickAdd}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Promotional Offers Band (only shown when real discounted products exist in DB) */}
      {promoProducts.length > 0 && (
        <section
          aria-labelledby="home-promo-heading"
          className="border-y border-hairline-silver bg-studio-mist py-14 sm:py-20"
        >
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[12px] font-semibold text-launch-orange">
                  {lang === "ms" ? "Harga Promosi Aktif" : "Active Promotional Pricing"}
                </p>
                <h2
                  id="home-promo-heading"
                  className="type-feature-heading mt-2 text-ink"
                >
                  {lang === "ms"
                    ? "Tawaran Terkini Laman Web"
                    : "Current Storefront Offers"}
                </h2>
              </div>
              <Link
                href="/promotions"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {lang === "ms" ? "Lihat halaman promosi" : "View promotions"}
              </Link>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {promoProducts.map((product) => (
                <HomeProductCard
                  key={`promo-${product.id}`}
                  product={product}
                  lang={lang}
                  onQuickAdd={handleQuickAdd}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Category Discovery Band */}
      {categorySummaries.length > 0 && (
        <section
          aria-labelledby="home-categories-heading"
          className="bg-gallery-white py-14 sm:py-20"
        >
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="type-kicker text-ink">
                  {lang === "ms" ? "Teroka Mengikut Kategori" : "Browse by Category"}
                </p>
                <h2
                  id="home-categories-heading"
                  className="type-feature-heading mt-2 text-ink"
                >
                  {lang === "ms"
                    ? "Koleksi Kraf & Aksesori"
                    : "Craft & Accessory Collections"}
                </h2>
              </div>
              <Link
                href="/collections"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {lang === "ms" ? "Semua koleksi" : "All collections"}
              </Link>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {categorySummaries.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/products?category=${encodeURIComponent(cat.id)}`}
                  className="group flex flex-col justify-between overflow-hidden rounded-[24px] border border-hairline-silver bg-studio-mist p-5 transition-colors hover:border-steel"
                >
                  <div>
                    <div className="overflow-hidden rounded-[16px] bg-gallery-white">
                      <img
                        src={cat.image}
                        alt={cat.label}
                        width={600}
                        height={450}
                        loading="lazy"
                        decoding="async"
                        className="block aspect-[4/3] w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    </div>
                    <h3 className="mt-4 text-[17px] font-semibold text-ink group-hover:text-apple-blue">
                      {cat.label}
                    </h3>
                    {cat.description && (
                      <p className="mt-1 text-[13px] leading-relaxed text-slate">
                        {cat.description}
                      </p>
                    )}
                  </div>
                  <p className="mt-4 text-[12px] font-medium tabular-nums text-ink">
                    {lang === "ms"
                      ? `${cat.count} produk tersedia`
                      : `${cat.count} item(s) listed`}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Brand Story Editorial Section */}
      <section
        ref={storySectionRef}
        aria-labelledby="story-heading"
        className="border-t border-hairline-silver bg-gallery-white py-16 sm:py-20 lg:py-[90px]"
      >
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-5">
            <p className="type-kicker text-ink">
              {pickText(storyCopy.kicker, lang)}
            </p>
            <h2
              id="story-heading"
              className="type-section-heading mt-3 text-ink"
            >
              {pickText(storyCopy.heading, lang)}
            </h2>
            <div className="mt-5 space-y-4">
              {storyCopy.paragraphs[lang].map((paragraph, idx) => (
                <p
                  key={`${idx}-${paragraph.slice(0, 16)}`}
                  className="type-feature-copy text-slate"
                >
                  {paragraph}
                </p>
              ))}
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
              >
                {pickText(storyCopy.cta, lang)}
              </Link>
              <Link
                href="/about"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium tracking-[-0.015em] text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
              >
                {lang === "ms" ? "Kisah Bylianiesa" : "About Bylianiesa"}
              </Link>
            </div>
          </div>

          <div ref={storyMediaRef} className="lg:col-span-7">
            <div className="overflow-hidden rounded-[28px] bg-gallery-white ring-1 ring-hairline-silver">
              <img
                src={storyCopy.image || "/images/products/craft-atelier.jpg"}
                alt={pickText(storyCopy.imageAlt, lang)}
                width={1376}
                height={768}
                loading="lazy"
                className="block aspect-video w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <MaterialFocusTabs />

      {/* Store Service & Shipping Highlights (strictly factual, no fabricated claims) */}
      <section
        aria-labelledby="home-service-heading"
        className="bg-gallery-white py-16 sm:py-20"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <h2 id="home-service-heading" className="type-feature-heading text-ink">
            {lang === "ms"
              ? "Pembelian & Penghantaran Malaysia"
              : "Malaysia Ordering & Delivery"}
          </h2>
          <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                titleMs: "Pengesahan Bayarcash",
                titleEn: "Bayarcash Verification",
                bodyMs:
                  "Pesanan dalam talian disahkan secara automatik melalui gerbang pembayaran Bayarcash (FPX & DuitNow).",
                bodyEn:
                  "Online orders settle through Bayarcash (FPX & DuitNow) with automatic payment verification.",
                href: "/payment",
                linkMs: "Maklumat pembayaran",
                linkEn: "Payment details",
              },
              {
                titleMs: "Pos Seluruh Malaysia",
                titleEn: "Nationwide Malaysia Postage",
                bodyMs:
                  "Kadar penghantaran Semenanjung serta Sabah & Sarawak dikira terus mengikut poskod anda.",
                bodyEn:
                  "Semenanjung and Sabah & Sarawak shipping quotes are calculated from your 5-digit postcode.",
                href: "/shipping-policy",
                linkMs: "Polisi penghantaran",
                linkEn: "Shipping policy",
              },
              {
                titleMs: "Semakan Status Pesanan",
                titleEn: "Order Tracking",
                bodyMs:
                  "Jejak status pembayaran, penyediaan bungkusan, dan nombor tracking kurier pada bila-bila masa.",
                bodyEn:
                  "Check payment verification, packing progress, and courier tracking details securely online.",
                href: "/track-order",
                linkMs: "Jejak pesanan",
                linkEn: "Track an order",
              },
              {
                titleMs: "Khidmat Pelanggan Bylianiesa",
                titleEn: "Bylianiesa Customer Service",
                bodyMs:
                  "Soalan produk, semakan pesanan, status penghantaran, dan sokongan selepas jualan melalui halaman sokongan atau WhatsApp.",
                bodyEn:
                  "Product enquiries, order assistance, shipping questions, and after-sales support via our support page or WhatsApp.",
                href: "/contact",
                linkMs: "Hubungi Khidmat Pelanggan",
                linkEn: "Hubungi Khidmat Pelanggan",
              },
            ].map((item) => (
              <div
                key={item.href}
                className="flex flex-col justify-between rounded-[28px] border border-hairline-silver bg-studio-mist p-5 sm:p-6"
              >
                <div>
                  <h3 className="text-[16px] font-semibold text-ink">
                    {lang === "ms" ? item.titleMs : item.titleEn}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-slate">
                    {lang === "ms" ? item.bodyMs : item.bodyEn}
                  </p>
                </div>
                <Link
                  href={item.href}
                  className="mt-4 inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue underline-offset-4 hover:underline"
                >
                  {lang === "ms" ? item.linkMs : item.linkEn}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="closing-heading"
        className="border-t border-hairline-silver bg-gallery-white py-16 sm:py-20 lg:py-[90px]"
      >
        <div className="mx-auto max-w-[820px] px-4 text-center sm:px-6 lg:px-8">
          <img
            src="/images/brand/bylianiesa-mark.svg"
            alt=""
            aria-hidden="true"
            width={40}
            height={28}
            loading="lazy"
            decoding="async"
            className="mx-auto mb-4 block"
          />
          <p className="text-[12px] font-semibold tracking-[-0.01em] text-launch-orange">
            {pickText(closingCopy.kicker, lang)}
          </p>
          <h2
            id="closing-heading"
            className="type-section-heading mt-3 text-ink"
          >
            {pickText(closingCopy.heading, lang)}
          </h2>
          <p className="type-body mx-auto mt-4 max-w-[52ch] text-slate">
            {pickText(closingCopy.body, lang)}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <Link
              href="/products"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
            >
              {pickText(closingCopy.primaryCta, lang)}
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-6 py-2.5 text-[15px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
            >
              {pickText(closingCopy.secondaryCta, lang)}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
