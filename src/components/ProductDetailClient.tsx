"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { useCart } from "@/context/CartContext";
import { useStorefrontPrefs } from "@/context/StorefrontPrefsContext";
import { pickText } from "@/data/content";
import type { ProductItem } from "@/data/products";
import {
  buildDefaultCatalogCategories,
  getCategoryLabel,
  type CatalogCategoryRecord,
} from "@/lib/categoryEngine";
import {
  computeDiscountPercentage,
  evaluateProductAvailability,
  formatSenToMyr,
  getActiveVariants,
  validateCustomOptionValues,
} from "@/lib/productEngine";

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
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProductDetailClient({
  product,
  relatedProducts,
  categories: propCategories,
}: {
  product: ProductItem;
  relatedProducts: ProductItem[];
  categories?: CatalogCategoryRecord[];
}) {
  const router = useRouter();
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const { addItem, openDrawer } = useCart();
  const {
    hydrated: prefsHydrated,
    recentlyViewedIds,
    isWishlisted,
    toggleWishlist,
    recordRecentlyViewed,
  } = useStorefrontPrefs();

  const categories = useMemo(
    () =>
      propCategories && propCategories.length > 0
        ? propCategories
        : buildDefaultCatalogCategories(),
    [propCategories]
  );

  const productsCopy = cms.siteCopy.productsPage;

  const activeVariants = useMemo(() => getActiveVariants(product), [product]);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    activeVariants[0]?.variantId ?? null
  );
  const [quantity, setQuantity] = useState(1);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [touchedOptions, setTouchedOptions] = useState<Record<string, boolean>>({});
  const [addFeedback, setAddFeedback] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const zoomModalRef = useRef<HTMLDivElement>(null);
  const zoomCloseBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!zoomOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const rafId = window.requestAnimationFrame(() => {
      zoomCloseBtnRef.current?.focus({ preventScroll: true });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setZoomOpen(false);
        return;
      }
      if (e.key === "Tab" && zoomModalRef.current) {
        const focusables = zoomModalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (e.key === "ArrowLeft" && product.images.length > 1) {
        setSelectedImageIdx((prev) =>
          prev === 0 ? product.images.length - 1 : prev - 1
        );
      }
      if (e.key === "ArrowRight" && product.images.length > 1) {
        setSelectedImageIdx((prev) => (prev + 1) % product.images.length);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [zoomOpen, product.images.length]);

  const handleShareProduct = async () => {
    const shareUrl =
      typeof window !== "undefined" ? window.location.href : `/products/${product.slug}`;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: lang === "ms" ? product.nameMs : product.nameEn,
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback(
          lang === "ms" ? "Pautan produk disalin." : "Product link copied."
        );
        window.setTimeout(() => setShareFeedback(null), 2600);
      }
    } catch {
      // User dismissed share sheet or clipboard unavailable
    }
  };

  useEffect(() => {
    recordRecentlyViewed(product.id);
  }, [product.id, recordRecentlyViewed]);

  const selectedVariant = useMemo(
    () =>
      activeVariants.find((v) => v.variantId === selectedVariantId) ??
      activeVariants[0] ??
      null,
    [activeVariants, selectedVariantId]
  );

  // Extract real size and colour attributes strictly from DB variants
  const distinctSizes = useMemo(() => {
    const list: string[] = [];
    for (const v of activeVariants) {
      const sz = v.sizeLabel?.trim();
      if (sz && !list.includes(sz)) list.push(sz);
    }
    return list;
  }, [activeVariants]);

  const distinctColors = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const v of activeVariants) {
      const col = v.colorLabel?.trim();
      if (col && !map.has(col)) {
        map.set(col, v.colorHex ?? null);
      }
    }
    return Array.from(map.entries()).map(([label, hex]) => ({ label, hex }));
  }, [activeVariants]);

  const usesAttributeSelectors =
    distinctSizes.length > 0 || distinctColors.length > 0;

  const handleSelectSize = (size: string) => {
    const currentColor = selectedVariant?.colorLabel?.trim() || null;
    const exactMatch =
      activeVariants.find(
        (v) =>
          v.sizeLabel?.trim() === size &&
          (!currentColor || v.colorLabel?.trim() === currentColor)
      ) ?? activeVariants.find((v) => v.sizeLabel?.trim() === size);
    if (exactMatch) setSelectedVariantId(exactMatch.variantId);
  };

  const handleSelectColor = (color: string) => {
    const currentSize = selectedVariant?.sizeLabel?.trim() || null;
    const exactMatch =
      activeVariants.find(
        (v) =>
          v.colorLabel?.trim() === color &&
          (!currentSize || v.sizeLabel?.trim() === currentSize)
      ) ?? activeVariants.find((v) => v.colorLabel?.trim() === color);
    if (exactMatch) setSelectedVariantId(exactMatch.variantId);
  };

  const availability = useMemo(
    () => evaluateProductAvailability(product, selectedVariant),
    [product, selectedVariant]
  );

  const discountPct = useMemo(
    () =>
      computeDiscountPercentage(
        availability.effectivePriceSen,
        availability.effectiveCompareAtPriceSen
      ),
    [availability.effectivePriceSen, availability.effectiveCompareAtPriceSen]
  );

  const customValidation = useMemo(
    () => validateCustomOptionValues(product.customOptions, customValues),
    [product.customOptions, customValues]
  );

  const safeImageIdx =
    selectedImageIdx < product.images.length ? selectedImageIdx : 0;
  const activeImage = product.images[safeImageIdx] ?? product.images[0];

  const productName = lang === "ms" ? product.nameMs : product.nameEn;
  const productDescription =
    lang === "ms" ? product.descriptionMs : product.descriptionEn;
  const categoryLabel = getCategoryLabel(categories, product.categoryId, lang);
  const subcategoryLabel = product.subcategoryId
    ? getCategoryLabel(categories, product.subcategoryId, lang)
    : "";

  const savedInWishlist = prefsHydrated && isWishlisted(product.id);

  const recentlyViewedProducts = useMemo(() => {
    if (!prefsHydrated || recentlyViewedIds.length === 0) return [];
    const byId = new Map(
      cms.products
        .filter((p) => p.status === "active" && !p.archivedAt && p.id !== product.id)
        .map((p) => [p.id, p])
    );
    return recentlyViewedIds
      .map((id) => byId.get(id))
      .filter((p): p is ProductItem => Boolean(p))
      .slice(0, 4);
  }, [prefsHydrated, recentlyViewedIds, cms.products, product.id]);

  const contactTopic =
    product.categoryId === "custom"
      ? "custom"
      : product.categoryId === "charms"
        ? "bulk"
        : product.categoryId === "diy-hardware"
          ? "diy"
          : "other";

  const contactHref = `/contact?product=${encodeURIComponent(
    selectedVariant
      ? `${productName} (${lang === "ms" ? selectedVariant.variantNameMs : selectedVariant.variantNameEn})`
      : productName
  )}&topic=${contactTopic}`;

  const purchaseChannelText =
    product.purchaseMode === "direct_buy"
      ? lang === "ms"
        ? "Pembelian Laman Web"
        : "Website Direct Buy"
      : product.purchaseMode === "both"
        ? lang === "ms"
          ? "Laman Web & Tempahan Studio"
          : "Website & Studio Inquiry"
        : lang === "ms"
          ? "Tempahan Studio"
          : "Studio Inquiry";

  const stockStatusCopy = (() => {
    switch (availability.state) {
      case "live_only":
        return {
          tone: "text-slate",
          text:
            lang === "ms"
              ? "Tersedia melalui pertanyaan dan tempahan studio Bylianiesa."
              : "Available by inquiry through the Bylianiesa studio.",
        };
      case "in_stock":
        return {
          tone: "text-ink",
          text:
            lang === "ms"
              ? `Stok tersedia (${availability.effectiveStockQuantity} unit)`
              : `In stock (${availability.effectiveStockQuantity} available)`,
        };
      case "low_stock":
        return {
          tone: "text-launch-orange",
          text:
            lang === "ms"
              ? `Stok terhad (${availability.effectiveStockQuantity} unit tinggal)`
              : `Low stock (${availability.effectiveStockQuantity} left)`,
        };
      case "out_of_stock":
        return {
          tone: "text-launch-orange",
          text:
            lang === "ms"
              ? "Stok habis buat sementara waktu"
              : "Currently out of stock",
        };
      case "price_unset":
        return {
          tone: "text-launch-orange",
          text:
            lang === "ms"
              ? "Harga MYR belum ditetapkan untuk pembelian laman web."
              : "MYR price has not been set for website purchase yet.",
        };
      default:
        return {
          tone: "text-slate",
          text: lang === "ms" ? "Tidak tersedia" : "Unavailable",
        };
    }
  })();

  const maxPurchaseQty = Math.max(
    1,
    Math.min(99, availability.effectiveStockQuantity || 1)
  );
  const clampedQuantity = Math.min(quantity, maxPurchaseQty);

  const commitItemToCart = (): boolean => {
    setAddFeedback(null);
    if (!availability.websitePurchasable) return false;

    if (!customValidation.ok) {
      const allTouched: Record<string, boolean> = {};
      for (const opt of product.customOptions) {
        allTouched[opt.optionId] = true;
      }
      setTouchedOptions(allTouched);
      const firstErrId = Object.keys(customValidation.errors)[0];
      if (firstErrId) {
        document.getElementById(`custom-opt-${firstErrId}`)?.focus();
      }
      return false;
    }

    const res = addItem({
      productId: product.id,
      variantId: selectedVariant?.variantId ?? null,
      customOptions: customValidation.sanitized,
      quantity: clampedQuantity,
      maxStock: availability.effectiveStockQuantity,
    });

    if (res.clamped) {
      setAddFeedback(
        lang === "ms"
          ? `Kuantiti troli dihadkan kepada stok tersedia (${availability.effectiveStockQuantity}).`
          : `Bag quantity capped at available stock (${availability.effectiveStockQuantity}).`
      );
    }
    return true;
  };

  const handleAddToCart = () => {
    if (commitItemToCart()) {
      openDrawer();
    }
  };

  const handleBuyNow = () => {
    if (commitItemToCart()) {
      router.push("/checkout");
    }
  };

  const cartButtonLabel = (() => {
    if (availability.state === "out_of_stock") {
      return lang === "ms" ? "Stok Habis" : "Out of Stock";
    }
    if (availability.state === "price_unset") {
      return lang === "ms" ? "Harga Belum Ditetapkan" : "Price Not Set Yet";
    }
    return lang === "ms" ? "Tambah ke Troli" : "Add to Bag";
  })();

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-12 pt-8 sm:px-6 sm:pt-12 lg:px-8 lg:pb-16">
        {/* Breadcrumb */}
        <nav
          aria-label={lang === "ms" ? "Jejak halaman" : "Breadcrumb"}
          className="mb-6 flex flex-wrap items-center gap-2 text-[13px] text-slate"
        >
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center text-slate transition-colors hover:text-apple-blue"
          >
            {pickText(cms.siteCopy.nav.home, lang)}
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center text-slate transition-colors hover:text-apple-blue"
          >
            {pickText(cms.siteCopy.nav.products, lang)}
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={`/products?category=${encodeURIComponent(product.categoryId)}`}
            className="inline-flex min-h-[44px] items-center text-slate transition-colors hover:text-apple-blue"
          >
            {categoryLabel}
          </Link>
          {product.subcategoryId && subcategoryLabel && (
            <>
              <span aria-hidden="true">/</span>
              <Link
                href={`/products?category=${encodeURIComponent(product.categoryId)}&subcategory=${encodeURIComponent(product.subcategoryId)}`}
                className="inline-flex min-h-[44px] items-center text-slate transition-colors hover:text-apple-blue"
              >
                {subcategoryLabel}
              </Link>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="font-medium text-ink">
            {productName}
          </span>
        </nav>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
          {/* Multi-Image Gallery */}
          <div className="space-y-4 lg:col-span-7">
            <div className="relative overflow-hidden rounded-[28px] bg-studio-mist">
              {activeImage && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label={
                    lang === "ms"
                      ? `Besarkan gambar ${productName}`
                      : `Zoom image of ${productName}`
                  }
                  className="group block w-full border-0 bg-transparent p-0 text-left"
                >
                  <img
                    src={activeImage.url}
                    alt={
                      lang === "ms"
                        ? activeImage.altMs || product.nameMs
                        : activeImage.altEn || product.nameEn
                    }
                    width={activeImage.width}
                    height={activeImage.height}
                    fetchPriority="high"
                    className={`block aspect-[4/3] w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02] ${
                      activeImage.position ?? "object-center"
                    }`}
                  />
                  <span className="absolute left-3 top-3 rounded-full border border-hairline-silver bg-gallery-white/95 px-3 py-1 text-[11px] font-medium text-ink">
                    {lang === "ms" ? "Tekan untuk zum" : "Click to zoom"}
                  </span>
                </button>
              )}

              {product.images.length > 1 && (
                <>
                  <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedImageIdx((prev) =>
                          prev === 0 ? product.images.length - 1 : prev - 1
                        )
                      }
                      aria-label={lang === "ms" ? "Gambar sebelumnya" : "Previous image"}
                      className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-hairline-silver bg-gallery-white/95 text-ink transition-colors hover:bg-studio-mist"
                    >
                      <span aria-hidden="true">&larr;</span>
                    </button>
                    <span className="rounded-full border border-hairline-silver bg-gallery-white/95 px-3 py-1.5 text-[12px] font-medium tabular-nums text-ink">
                      {`${safeImageIdx + 1} / ${product.images.length}`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedImageIdx((prev) =>
                          (prev + 1) % product.images.length
                        )
                      }
                      aria-label={lang === "ms" ? "Gambar seterusnya" : "Next image"}
                      className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-hairline-silver bg-gallery-white/95 text-ink transition-colors hover:bg-studio-mist"
                    >
                      <span aria-hidden="true">&rarr;</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {product.images.length > 1 && (
              <div
                role="group"
                aria-label={lang === "ms" ? "Galeri gambar produk" : "Product image gallery"}
                className="flex flex-wrap gap-3"
              >
                {product.images.map((img, idx) => {
                  const isSelected = idx === safeImageIdx;
                  return (
                    <button
                      key={`${img.url}-${idx}`}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={
                        lang === "ms"
                          ? `Lihat gambar ${idx + 1}`
                          : `View image ${idx + 1}`
                      }
                      onClick={() => setSelectedImageIdx(idx)}
                      className={`overflow-hidden rounded-[10px] border-2 p-0.5 transition-colors ${
                        isSelected
                          ? "border-ink"
                          : "border-hairline-silver hover:border-steel"
                      }`}
                    >
                      <img
                        src={img.url}
                        alt=""
                        aria-hidden="true"
                        width={96}
                        height={72}
                        loading="lazy"
                        decoding="async"
                        className="block h-[54px] w-[72px] rounded-[8px] bg-studio-mist object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Product Summary & Purchase Interface */}
          <div className="space-y-6 lg:col-span-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
                {product.newArrival && (
                  <span className="rounded-full bg-ink px-2.5 py-0.5 text-gallery-white">
                    {lang === "ms" ? "Terbaharu" : "New Arrival"}
                  </span>
                )}
                {product.bestSeller && (
                  <span className="rounded-full border border-hairline-silver bg-studio-mist px-2.5 py-0.5 text-launch-orange">
                    {lang === "ms" ? "Terlaris" : "Best Seller"}
                  </span>
                )}
                {discountPct !== null && (
                  <span className="rounded-full bg-pricing-blue px-2.5 py-0.5 tabular-nums text-gallery-white">
                    {`-${discountPct}%`}
                  </span>
                )}
                {product.launchTag && (
                  <span className="text-launch-orange">
                    {pickText(product.launchTag, lang)}
                  </span>
                )}
                <span className="text-slate">{purchaseChannelText}</span>
              </div>

              <div className="mt-2 flex items-start justify-between gap-3">
                <h1 className="type-section-heading text-ink">{productName}</h1>
                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  aria-pressed={savedInWishlist}
                  aria-label={
                    savedInWishlist
                      ? lang === "ms"
                        ? "Buang daripada senarai hajat"
                        : "Remove from wishlist"
                      : lang === "ms"
                        ? "Simpan ke senarai hajat"
                        : "Save to wishlist"
                  }
                  className={`inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border transition-colors ${
                    savedInWishlist
                      ? "border-ink bg-ink text-gallery-white"
                      : "border-steel bg-gallery-white text-ink hover:bg-studio-mist"
                  }`}
                >
                  <HeartIcon filled={savedInWishlist} />
                </button>
              </div>

              <p className="mt-1.5 text-[13px] tabular-nums text-slate">
                {`SKU: ${availability.effectiveSku}`}
              </p>

              {/* Price Display */}
              <div className="mt-4">
                {availability.effectivePriceSen !== null ? (
                  <div className="flex flex-wrap items-baseline gap-3">
                    <p className="text-[28px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-ink">
                      {formatSenToMyr(availability.effectivePriceSen)}
                    </p>
                    {availability.effectiveCompareAtPriceSen !== null && (
                      <p className="text-[16px] tabular-nums text-slate line-through">
                        {formatSenToMyr(availability.effectiveCompareAtPriceSen)}
                      </p>
                    )}
                  </div>
                ) : product.purchaseMode === "live_only" ? (
                  <p className="text-[22px] font-semibold leading-snug text-ink">
                    {pickText(product.price, lang)}
                  </p>
                ) : (
                  <p className="text-[18px] font-semibold text-launch-orange">
                    {lang === "ms"
                      ? "Harga MYR belum ditetapkan"
                      : "MYR price not set yet"}
                  </p>
                )}

                <p className="mt-1 text-[14px] text-slate">
                  {pickText(product.unit, lang)}
                </p>

                <p
                  aria-live="polite"
                  className={`mt-2.5 text-[14px] font-medium ${stockStatusCopy.tone}`}
                >
                  {stockStatusCopy.text}
                </p>
              </div>
            </div>

            {/* DB-Driven Size & Colour Selectors (only displayed when variants have real size/colour in DB) */}
            {activeVariants.length > 0 && usesAttributeSelectors && (
              <div className="space-y-4 border-t border-hairline-silver pt-5">
                {distinctSizes.length > 0 && (
                  <div>
                    <p className="mb-2 text-[14px] font-semibold text-ink">
                      {lang === "ms" ? "Saiz" : "Size"}
                      {selectedVariant?.sizeLabel ? (
                        <span className="ml-2 font-normal text-slate">
                          {selectedVariant.sizeLabel}
                        </span>
                      ) : null}
                    </p>
                    <div
                      role="group"
                      aria-label={lang === "ms" ? "Pilih saiz" : "Select size"}
                      className="flex flex-wrap gap-2"
                    >
                      {distinctSizes.map((size) => {
                        const isSelected =
                          selectedVariant?.sizeLabel?.trim() === size;
                        const hasStock = activeVariants.some(
                          (v) =>
                            v.sizeLabel?.trim() === size &&
                            (product.purchaseMode === "live_only" ||
                              v.stockQuantity > 0)
                        );
                        return (
                          <button
                            key={size}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleSelectSize(size)}
                            className={`min-h-[44px] rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                              isSelected
                                ? "bg-ink text-gallery-white"
                                : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
                            } ${!hasStock && !isSelected ? "opacity-65" : ""}`}
                          >
                            {size}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {distinctColors.length > 0 && (
                  <div>
                    <p className="mb-2 text-[14px] font-semibold text-ink">
                      {lang === "ms" ? "Warna" : "Colour"}
                      {selectedVariant?.colorLabel ? (
                        <span className="ml-2 font-normal text-slate">
                          {selectedVariant.colorLabel}
                        </span>
                      ) : null}
                    </p>
                    <div
                      role="group"
                      aria-label={lang === "ms" ? "Pilih warna" : "Select colour"}
                      className="flex flex-wrap gap-2"
                    >
                      {distinctColors.map((col) => {
                        const isSelected =
                          selectedVariant?.colorLabel?.trim() === col.label;
                        const hasStock = activeVariants.some(
                          (v) =>
                            v.colorLabel?.trim() === col.label &&
                            (product.purchaseMode === "live_only" ||
                              v.stockQuantity > 0)
                        );
                        return (
                          <button
                            key={col.label}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleSelectColor(col.label)}
                            className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                              isSelected
                                ? "bg-ink text-gallery-white"
                                : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
                            } ${!hasStock && !isSelected ? "opacity-65" : ""}`}
                          >
                            {col.hex && (
                              <span
                                aria-hidden="true"
                                style={{ backgroundColor: col.hex }}
                                className="h-3.5 w-3.5 shrink-0 rounded-full border border-hairline-silver"
                              />
                            )}
                            <span>{col.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Standard Variant Selector (rendered when active variants exist without size/colour attributes) */}
            {activeVariants.length > 0 && !usesAttributeSelectors && (
              <div className="border-t border-hairline-silver pt-5">
                <p className="mb-2.5 text-[14px] font-semibold text-ink">
                  {lang === "ms" ? "Pilih variasi" : "Select option"}
                </p>
                <div
                  role="group"
                  aria-label={lang === "ms" ? "Variasi produk" : "Product variants"}
                  className="flex flex-wrap gap-2"
                >
                  {activeVariants.map((variant) => {
                    const isSelected =
                      selectedVariant?.variantId === variant.variantId;
                    const variantLabel =
                      lang === "ms"
                        ? variant.variantNameMs
                        : variant.variantNameEn;
                    const variantOutOfStock =
                      product.purchaseMode !== "live_only" &&
                      variant.stockQuantity <= 0;
                    const adjText =
                      variant.priceAdjustmentSen !== 0
                        ? ` (${formatSenToMyr(variant.priceAdjustmentSen, {
                            signed: true,
                          })})`
                        : "";

                    return (
                      <button
                        key={variant.variantId}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedVariantId(variant.variantId)}
                        className={`min-h-[44px] rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                          isSelected
                            ? "bg-ink text-gallery-white active:opacity-85"
                            : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist active:bg-control-gray"
                        } ${variantOutOfStock && !isSelected ? "opacity-75" : ""}`}
                      >
                        <span>{`${variantLabel}${adjText}`}</span>
                        {variantOutOfStock && (
                          <span className="ml-1.5 text-[12px]">
                            {lang === "ms" ? "(Habis)" : "(Out)"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Custom Options Inputs */}
            {product.customOptions.length > 0 && (
              <div className="space-y-4 border-t border-hairline-silver pt-5">
                <p className="text-[14px] font-semibold text-ink">
                  {lang === "ms" ? "Pilihan tempahan custom" : "Custom options"}
                </p>

                {product.customOptions.map((opt) => {
                  const val = customValues[opt.optionId] ?? "";
                  const optLabel = lang === "ms" ? opt.labelMs : opt.labelEn;
                  const optPlaceholder =
                    lang === "ms" ? opt.placeholderMs : opt.placeholderEn;
                  const errMsg = touchedOptions[opt.optionId]
                    ? customValidation.errors[opt.optionId]?.[lang]
                    : undefined;
                  const fieldId = `custom-opt-${opt.optionId}`;
                  const isMultiline = opt.type === "instructions";

                  return (
                    <div key={opt.optionId}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <label
                          htmlFor={fieldId}
                          className="text-[14px] font-medium text-ink"
                        >
                          {optLabel}
                          <span className="ml-1.5 text-[12px] font-normal text-slate">
                            {opt.required
                              ? lang === "ms"
                                ? "(Wajib)"
                                : "(Required)"
                              : lang === "ms"
                                ? "(Pilihan)"
                                : "(Optional)"}
                          </span>
                        </label>
                        <span className="text-[12px] tabular-nums text-slate">
                          {`${val.length} / ${opt.maxLength}`}
                        </span>
                      </div>

                      {isMultiline ? (
                        <textarea
                          id={fieldId}
                          rows={3}
                          maxLength={opt.maxLength}
                          required={opt.required}
                          value={val}
                          onChange={(e) => {
                            setCustomValues((prev) => ({
                              ...prev,
                              [opt.optionId]: e.target.value,
                            }));
                            setTouchedOptions((prev) => ({
                              ...prev,
                              [opt.optionId]: true,
                            }));
                          }}
                          onBlur={() =>
                            setTouchedOptions((prev) => ({
                              ...prev,
                              [opt.optionId]: true,
                            }))
                          }
                          placeholder={optPlaceholder}
                          aria-invalid={Boolean(errMsg)}
                          aria-describedby={errMsg ? `${fieldId}-error` : undefined}
                          className="w-full rounded-[10px] border border-steel bg-gallery-white px-4 py-3 text-[15px] text-ink placeholder:text-slate"
                        />
                      ) : (
                        <input
                          id={fieldId}
                          type="text"
                          maxLength={opt.maxLength}
                          required={opt.required}
                          value={val}
                          onChange={(e) => {
                            setCustomValues((prev) => ({
                              ...prev,
                              [opt.optionId]: e.target.value,
                            }));
                            setTouchedOptions((prev) => ({
                              ...prev,
                              [opt.optionId]: true,
                            }));
                          }}
                          onBlur={() =>
                            setTouchedOptions((prev) => ({
                              ...prev,
                              [opt.optionId]: true,
                            }))
                          }
                          placeholder={optPlaceholder}
                          aria-invalid={Boolean(errMsg)}
                          aria-describedby={errMsg ? `${fieldId}-error` : undefined}
                          className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink placeholder:text-slate"
                        />
                      )}

                      {errMsg && (
                        <p
                          id={`${fieldId}-error`}
                          role="alert"
                          className="mt-1.5 text-[13px] font-medium text-launch-orange"
                        >
                          {errMsg}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Hybrid Purchase Actions */}
            <div className="space-y-3 border-t border-hairline-silver pt-5">
              {product.purchaseMode === "live_only" ? (
                <>
                  <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4">
                    <p className="text-[13px] font-semibold text-ink">
                      {lang === "ms"
                        ? "Tempahan melalui studio"
                        : "Available by studio inquiry"}
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-slate">
                      {lang === "ms"
                        ? "Item ini disediakan mengikut permintaan custom atau borong. Hubungi studio Bylianiesa untuk semakan stok, warna, dan sebut harga."
                        : "This item is prepared for custom or bulk inquiries. Contact the Bylianiesa studio to confirm stock, color options, and pricing."}
                    </p>
                  </div>

                  <Link
                    href={`/contact?product=${encodeURIComponent(
                      lang === "ms" ? product.nameMs : product.nameEn
                    )}`}
                    className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-pricing-blue px-6 py-3 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                  >
                    {pickText(productsCopy.buyLiveButton, lang)}
                  </Link>
                </>
              ) : (
                <>
                  {availability.websitePurchasable && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[14px] font-medium text-ink">
                        {lang === "ms" ? "Kuantiti" : "Quantity"}
                      </span>
                      <div
                        role="group"
                        aria-label={lang === "ms" ? "Pilih kuantiti" : "Select quantity"}
                        className="inline-flex items-center gap-1.5"
                      >
                        <button
                          type="button"
                          disabled={clampedQuantity <= 1}
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          aria-label={lang === "ms" ? "Kurangkan kuantiti" : "Decrease quantity"}
                          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white text-[16px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray disabled:border-hairline-silver disabled:bg-control-gray disabled:text-disabled-ink"
                        >
                          -
                        </button>
                        <span className="min-w-[36px] text-center text-[15px] font-semibold tabular-nums text-ink">
                          {clampedQuantity}
                        </span>
                        <button
                          type="button"
                          disabled={clampedQuantity >= maxPurchaseQty}
                          onClick={() =>
                            setQuantity((q) => Math.min(maxPurchaseQty, q + 1))
                          }
                          aria-label={lang === "ms" ? "Tambah kuantiti" : "Increase quantity"}
                          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white text-[16px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray disabled:border-hairline-silver disabled:bg-control-gray disabled:text-disabled-ink"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={!availability.websitePurchasable}
                      onClick={handleAddToCart}
                      className={`inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 py-3 text-[15px] font-medium transition-colors ${
                        availability.websitePurchasable
                          ? "bg-pricing-blue text-gallery-white hover:bg-apple-blue active:opacity-90"
                          : "bg-control-gray text-disabled-ink"
                      }`}
                    >
                      {cartButtonLabel}
                    </button>

                    <button
                      type="button"
                      disabled={!availability.websitePurchasable}
                      onClick={handleBuyNow}
                      className={`inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 py-3 text-[15px] font-medium transition-colors ${
                        availability.websitePurchasable
                          ? "bg-ink text-gallery-white hover:opacity-85"
                          : "bg-control-gray text-disabled-ink"
                      }`}
                    >
                      {lang === "ms" ? "Beli Sekarang" : "Buy Now"}
                    </button>
                  </div>

                  {addFeedback && (
                    <p
                      role="status"
                      className="text-[13px] font-medium text-launch-orange"
                    >
                      {addFeedback}
                    </p>
                  )}

                  {product.purchaseMode === "both" && (
                    <Link
                      href={`/contact?product=${encodeURIComponent(
                        lang === "ms" ? product.nameMs : product.nameEn
                      )}`}
                      className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-steel bg-gallery-white px-6 py-3 text-[15px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                    >
                      {pickText(productsCopy.buyLiveButton, lang)}
                    </Link>
                  )}
                </>
              )}

              {/* Clear Shipping & Return Policy Info */}
              <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-4 text-[13px] text-slate space-y-2">
                <p className="font-semibold text-ink">
                  {lang === "ms"
                    ? "Penghantaran & Polisi Pemulangan"
                    : "Shipping & Return Policy"}
                </p>
                <p className="leading-relaxed">
                  {lang === "ms"
                    ? "Penghantaran ke Semenanjung Malaysia serta Sabah & Sarawak. Kadar penghantaran dikira mengikut poskod semasa semakan troli atau pembayaran."
                    : "Delivering across Peninsular Malaysia and Sabah & Sarawak. Shipping rates are calculated by postcode in your bag and at checkout."}
                </p>
                <div className="flex flex-wrap gap-4 pt-1">
                  <Link
                    href="/shipping-policy"
                    className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue underline-offset-4 hover:underline"
                  >
                    {lang === "ms" ? "Polisi Penghantaran" : "Shipping Policy"}
                  </Link>
                  <Link
                    href="/returns-policy"
                    className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue underline-offset-4 hover:underline"
                  >
                    {lang === "ms" ? "Polisi Pemulangan" : "Returns Policy"}
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-4">
                  <Link
                    href={contactHref}
                    className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
                  >
                    {lang === "ms"
                      ? "Tanya tentang produk ini"
                      : "Ask about this item"}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleShareProduct()}
                    className="inline-flex min-h-[44px] items-center rounded-full border border-hairline-silver bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
                  >
                    {lang === "ms" ? "Kongsi Produk" : "Share Product"}
                  </button>
                </div>
                <Link
                  href="/products"
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-slate transition-colors hover:text-ink"
                >
                  {lang === "ms" ? "Kembali ke katalog" : "Back to catalog"}
                </Link>
              </div>
              {shareFeedback && (
                <p role="status" className="text-[12px] font-medium text-ink">
                  {shareFeedback}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Product Story, Details & Specifications Band */}
      <section
        aria-labelledby="product-details-heading"
        className="bg-studio-mist py-12 sm:py-16 lg:py-[90px]"
      >
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-7">
            <h2
              id="product-details-heading"
              className="type-feature-heading text-ink"
            >
              {lang === "ms" ? "Butiran produk" : "Product details"}
            </h2>
            <p className="type-body mt-4 text-slate">{productDescription}</p>

            {product.details[lang].length > 0 && (
              <ul className="mt-6 space-y-3 border-t border-hairline-silver pt-6">
                {product.details[lang].map((line, idx) => (
                  <li
                    key={`${product.id}-detail-${idx}`}
                    className="flex items-start gap-3 text-[15px] leading-snug text-ink"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-[28px] bg-gallery-white p-6 sm:p-8 lg:col-span-5">
            <h3 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
              {lang === "ms" ? "Spesifikasi" : "Specifications"}
            </h3>
            <dl className="mt-5 divide-y divide-hairline-silver">
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {lang === "ms" ? "Kategori" : "Category"}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  {categoryLabel}
                  {subcategoryLabel ? ` / ${subcategoryLabel}` : ""}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {pickText(productsCopy.specsLabels.material, lang)}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  {pickText(product.specs.material, lang)}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {pickText(productsCopy.specsLabels.minimumOrder, lang)}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  {pickText(product.specs.minimumOrder, lang)}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {pickText(productsCopy.specsLabels.suitableFor, lang)}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  {pickText(product.specs.suitableFor, lang)}
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-[12px] font-semibold text-slate">
                  {lang === "ms" ? "Saluran belian" : "Sales channel"}
                </dt>
                <dd className="mt-1 text-[15px] text-ink">
                  {purchaseChannelText}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Related Active Products */}
      {relatedProducts.length > 0 && (
        <section
          aria-labelledby="related-products-heading"
          className="bg-gallery-white py-12 sm:py-16 lg:py-[72px]"
        >
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2
                id="related-products-heading"
                className="type-feature-heading text-ink"
              >
                {lang === "ms" ? "Produk berkaitan" : "Related products"}
              </h2>
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 hover:underline"
              >
                {lang === "ms" ? "Lihat semua produk" : "View all products"}
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {relatedProducts.map((rel) => {
                const relAvail = evaluateProductAvailability(rel);
                const relName = lang === "ms" ? rel.nameMs : rel.nameEn;
                return (
                  <article
                    key={rel.id}
                    className="flex flex-col justify-between overflow-hidden rounded-[24px] border border-hairline-silver bg-studio-mist p-5 sm:p-6"
                  >
                    <div>
                      <Link
                        href={`/products/${rel.slug}`}
                        className="block overflow-hidden rounded-[12px] bg-gallery-white"
                      >
                        <img
                          src={rel.image}
                          alt={pickText(rel.imageAlt, lang)}
                          width={rel.imageWidth}
                          height={rel.imageHeight}
                          loading="lazy"
                          decoding="async"
                          className={`block aspect-[4/3] w-full object-cover ${
                            rel.imagePosition ?? "object-center"
                          }`}
                        />
                      </Link>
                      <h3 className="mt-4 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink">
                        <Link
                          href={`/products/${rel.slug}`}
                          className="transition-colors hover:text-apple-blue"
                        >
                          {relName}
                        </Link>
                      </h3>
                      <p className="mt-1.5 text-[15px] font-semibold tabular-nums text-ink">
                        {relAvail.effectivePriceSen !== null
                          ? formatSenToMyr(relAvail.effectivePriceSen)
                          : pickText(rel.price, lang)}
                      </p>
                    </div>

                    <div className="mt-5 border-t border-hairline-silver pt-4">
                      <Link
                        href={`/products/${rel.slug}`}
                        className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 hover:underline"
                      >
                        {lang === "ms" ? "Lihat produk" : "View product"}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Recently Viewed Products */}
      {recentlyViewedProducts.length > 0 && (
        <section
          aria-labelledby="pdp-recent-heading"
          className="border-t border-hairline-silver bg-studio-mist py-12 sm:py-14"
        >
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <h2
              id="pdp-recent-heading"
              className="text-[22px] font-semibold tracking-[-0.015em] text-ink"
            >
              {lang === "ms" ? "Baru Dilihat" : "Recently Viewed"}
            </h2>
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {recentlyViewedProducts.map((item) => {
                const avail = evaluateProductAvailability(
                  item,
                  getActiveVariants(item)[0] ?? null
                );
                return (
                  <Link
                    key={item.id}
                    href={`/products/${item.slug}`}
                    className="group overflow-hidden rounded-[18px] border border-hairline-silver bg-gallery-white transition-colors hover:border-steel"
                  >
                    <div className="overflow-hidden bg-studio-mist">
                      <img
                        src={item.image}
                        alt={pickText(item.imageAlt, lang)}
                        width={item.imageWidth}
                        height={item.imageHeight}
                        loading="lazy"
                        decoding="async"
                        className="block aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="p-3.5">
                      <p className="line-clamp-1 text-[14px] font-semibold text-ink">
                        {pickText(item.name, lang)}
                      </p>
                      <p className="mt-1 text-[13px] font-medium tabular-nums text-slate">
                        {avail.effectivePriceSen !== null
                          ? formatSenToMyr(avail.effectivePriceSen)
                          : pickText(item.price, lang)}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}
      {/* Full-Screen Accessible Lightbox Zoom Modal */}
      {zoomOpen && activeImage && (
        <div
          ref={zoomModalRef}
          role="dialog"
          aria-modal="true"
          aria-label={lang === "ms" ? "Zum gambar produk" : "Product image zoom"}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink/85 p-4 sm:p-8"
        >
          <div className="flex w-full max-w-[960px] items-center justify-between pb-3 text-gallery-white">
            <p className="text-[14px] font-medium">
              {`${productName}${product.images.length > 1 ? ` (${safeImageIdx + 1}/${product.images.length})` : ""}`}
            </p>
            <button
              ref={zoomCloseBtnRef}
              type="button"
              onClick={() => setZoomOpen(false)}
              className="inline-flex min-h-[44px] items-center rounded-full border border-gallery-white/40 bg-ink px-4 text-[13px] font-medium text-gallery-white hover:bg-gallery-white hover:text-ink"
            >
              {lang === "ms" ? "Tutup (Esc)" : "Close (Esc)"}
            </button>
          </div>
          <div className="relative max-h-[78dvh] w-full max-w-[960px] overflow-hidden rounded-[20px] bg-gallery-white">
            <img
              src={activeImage.url}
              alt={
                lang === "ms"
                  ? activeImage.altMs || product.nameMs
                  : activeImage.altEn || product.nameEn
              }
              width={activeImage.width || 1200}
              height={activeImage.height || 896}
              className="max-h-[78dvh] w-full object-contain"
            />
          </div>
          {product.images.length > 1 && (
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setSelectedImageIdx((prev) =>
                    prev === 0 ? product.images.length - 1 : prev - 1
                  )
                }
                className="min-h-[44px] rounded-full border border-gallery-white/40 bg-ink px-5 text-[13px] font-medium text-gallery-white hover:bg-gallery-white hover:text-ink"
              >
                {lang === "ms" ? "Sebelumnya" : "Previous"}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedImageIdx((prev) => (prev + 1) % product.images.length)
                }
                className="min-h-[44px] rounded-full border border-gallery-white/40 bg-ink px-5 text-[13px] font-medium text-gallery-white hover:bg-gallery-white hover:text-ink"
              >
                {lang === "ms" ? "Seterusnya" : "Next"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
