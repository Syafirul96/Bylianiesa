"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";
import type { ProductCategory, ProductItem } from "@/data/products";
import {
  evaluateProductAvailability,
  formatSenToMyr,
} from "@/lib/productEngine";

const CATEGORY_ORDER: Array<"all" | ProductCategory> = [
  "all",
  "charms",
  "keychain",
  "diy-hardware",
  "custom",
];

function isValidCategory(val: string | null): val is ProductCategory {
  return (
    val === "charms" ||
    val === "keychain" ||
    val === "diy-hardware" ||
    val === "custom"
  );
}

function ProductsCategoryUrlSync({
  onUrlCategory,
}: {
  onUrlCategory: (next: "all" | ProductCategory) => void;
}) {
  const searchParams = useSearchParams();
  const paramCategory = searchParams.get("category");

  useEffect(() => {
    onUrlCategory(isValidCategory(paramCategory) ? paramCategory : "all");
  }, [onUrlCategory, paramCategory]);

  return null;
}

export function ProductsClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const products = useMemo(
    () => cms.products.filter((item) => item.status === "active"),
    [cms.products]
  );
  const copy = cms.siteCopy.productsPage;
  const tiktokUrl = cms.links.tiktokUrl;
  const navPrimaryCta = cms.siteCopy.nav.primaryCta;

  const [selectedCategory, setSelectedCategory] = useState<
    "all" | ProductCategory
  >("all");
  const [query, setQuery] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [activeProduct, setActiveProduct] = useState<ProductItem | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const updateTimerRef = useRef<number | null>(null);
  const selectedCategoryRef = useRef(selectedCategory);
  selectedCategoryRef.current = selectedCategory;

  const syncCategoryUrl = (nextCategory: "all" | ProductCategory) => {
    try {
      const url = new URL(window.location.href);
      if (nextCategory === "all") {
        url.searchParams.delete("category");
      } else {
        url.searchParams.set("category", nextCategory);
      }
      const nextHref = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, "", nextHref);
    } catch {
      // Ignore history sync errors in restricted environments.
    }
  };

  const handleUrlCategory = useCallback((nextCategory: "all" | ProductCategory) => {
    if (nextCategory === selectedCategoryRef.current) return;
    if (updateTimerRef.current !== null) {
      window.clearTimeout(updateTimerRef.current);
      updateTimerRef.current = null;
    }
    setIsUpdating(false);
    setCatalogError(null);
    setSelectedCategory(nextCategory);
  }, []);

  useEffect(() => {
    return () => {
      if (updateTimerRef.current !== null) {
        window.clearTimeout(updateTimerRef.current);
      }
    };
  }, []);

  // Brief accessible loading feedback when changing categories
  const handleCategoryChange = (nextCategory: "all" | ProductCategory) => {
    if (nextCategory === selectedCategory) return;
    if (updateTimerRef.current !== null) {
      window.clearTimeout(updateTimerRef.current);
    }
    setCatalogError(null);
    setIsUpdating(true);
    setSelectedCategory(nextCategory);
    syncCategoryUrl(nextCategory);
    updateTimerRef.current = window.setTimeout(() => {
      setIsUpdating(false);
      updateTimerRef.current = null;
    }, 120);
  };

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return products.filter((item) => {
      const categoryMatch =
        selectedCategory === "all" || item.category === selectedCategory;
      if (!categoryMatch) return false;
      if (!normalized) return true;

      const catLabel = copy.categories[item.category];
      const haystack = [
        item.name.ms,
        item.name.en,
        item.summary.ms,
        item.summary.en,
        item.unit.ms,
        item.unit.en,
        item.launchTag?.ms ?? "",
        item.launchTag?.en ?? "",
        catLabel?.ms ?? "",
        catLabel?.en ?? "",
        item.specs.material.ms,
        item.specs.material.en,
        item.specs.suitableFor.ms,
        item.specs.suitableFor.en,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalized);
    });
  }, [products, selectedCategory, query, copy.categories]);

  const featuredIndex =
    selectedCategory === "all" && query.trim() === ""
      ? filteredProducts.findIndex((item) => Boolean(item.featured))
      : -1;

  const spotlightProduct =
    featuredIndex >= 0 ? filteredProducts[featuredIndex] : null;
  const gridProducts = spotlightProduct
    ? filteredProducts.filter((_, idx) => idx !== featuredIndex)
    : filteredProducts;

  // Focus trap & Escape handler for quick-view modal (R-26, R-32)
  useEffect(() => {
    if (!activeProduct || !modalRef.current) return;

    const modalEl = modalRef.current;
    const focusable = modalEl.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    first?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setActiveProduct(null);
        return;
      }
      if (event.key !== "Tab" || focusable.length === 0) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      lastTriggerRef.current?.focus();
    };
  }, [activeProduct]);

  const openProductModal = (
    product: ProductItem,
    trigger: HTMLButtonElement
  ) => {
    lastTriggerRef.current = trigger;
    setActiveProduct(product);
  };

  const resetFilters = () => {
    if (updateTimerRef.current !== null) {
      window.clearTimeout(updateTimerRef.current);
      updateTimerRef.current = null;
    }
    setIsUpdating(false);
    setSelectedCategory("all");
    syncCategoryUrl("all");
    setQuery("");
    setCatalogError(null);
  };

  return (
    <div className="bg-gallery-white">
      <Suspense fallback={null}>
        <ProductsCategoryUrlSync onUrlCategory={handleUrlCategory} />
      </Suspense>
      <section className="mx-auto max-w-[1160px] px-4 pb-10 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-12">
        <p className="type-kicker text-ink">{pickText(copy.kicker, lang)}</p>
        <h1 className="type-hero mt-3 max-w-[18ch] text-ink">
          {pickText(copy.heading, lang)}
        </h1>
        <p className="type-body mt-4 max-w-[58ch] text-slate">
          {pickText(copy.intro, lang)}
        </p>
        <p className="type-body-small mt-3 font-medium text-ink">
          {pickText(copy.postageNote, lang)}
        </p>
      </section>

      <section
        aria-label={pickText(copy.kicker, lang)}
        className="bg-studio-mist py-10 sm:py-14 lg:py-16"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div
              role="group"
              aria-label={lang === "ms" ? "Kategori produk" : "Product categories"}
              className="no-scrollbar -mx-4 flex flex-nowrap gap-2 overflow-x-auto px-4 py-1 snap-x sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:py-0"
            >
              {CATEGORY_ORDER.map((categoryKey) => {
                const isSelected = selectedCategory === categoryKey;
                return (
                  <button
                    key={categoryKey}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleCategoryChange(categoryKey)}
                    className={`min-h-[44px] shrink-0 snap-start whitespace-nowrap rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                      isSelected
                        ? "bg-ink text-gallery-white active:opacity-85"
                        : "border border-steel bg-gallery-white text-ink hover:bg-control-gray/70 active:bg-control-gray"
                    }`}
                  >
                    {pickText(copy.categories[categoryKey], lang)}
                  </button>
                );
              })}
            </div>

            <div className="w-full max-w-md lg:w-80">
              <label
                htmlFor="catalog-search"
                className="mb-1.5 block text-[13px] font-medium text-ink"
              >
                {pickText(copy.searchLabel, lang)}
              </label>
              <div className="relative">
                <input
                  id="catalog-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={pickText(copy.searchPlaceholder, lang)}
                  className="search-input-clean min-h-[46px] w-full rounded-[980px] border border-steel bg-gallery-white pl-5 pr-12 text-[14px] text-ink placeholder:text-slate"
                />
                {query.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label={pickText(copy.clearSearch, lang)}
                    className="absolute right-0.5 top-1/2 flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-slate transition-colors hover:bg-studio-mist hover:text-ink active:bg-control-gray"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M4 4L12 12M12 4L4 12"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          </div>

          <p
            aria-live="polite"
            className="mt-6 text-[13px] font-medium text-slate"
          >
            {isUpdating
              ? pickText(copy.states.loading, lang)
              : `${filteredProducts.length} ${pickText(copy.resultsCount, lang)}`}
          </p>

          {catalogError ? (
            <div
              role="alert"
              className="mt-6 rounded-[28px] bg-gallery-white p-8 text-center sm:p-12"
            >
              <h2 className="text-[22px] font-semibold text-ink">
                {pickText(copy.states.errorTitle, lang)}
              </h2>
              <p className="type-body-small mx-auto mt-2 max-w-md text-slate">
                {pickText(copy.states.errorBody, lang)}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <a
                  href={tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center rounded-full bg-pricing-blue px-5 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                >
                  {pickText(navPrimaryCta, lang)}
                </a>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[44px] rounded-full bg-ink px-5 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85 active:opacity-85"
                >
                  {pickText(copy.states.errorRetry, lang)}
                </button>
              </div>
            </div>
          ) : isUpdating ? (
            <div
              aria-busy="true"
              className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
            >
              {[0, 1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="rounded-[28px] bg-gallery-white p-6"
                >
                  <div className="aspect-[4/3] w-full rounded-[10px] bg-studio-mist" />
                  <div className="mt-5 h-5 w-3/4 rounded-md bg-studio-mist" />
                  <div className="mt-3 h-4 w-1/2 rounded-md bg-studio-mist" />
                  <div className="mt-6 h-[44px] w-36 rounded-full bg-studio-mist" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="mt-6 rounded-[28px] bg-gallery-white p-8 text-center sm:p-12">
              <h2 className="text-[22px] font-semibold text-ink">
                {pickText(copy.states.emptyTitle, lang)}
              </h2>
              <p className="type-body-small mx-auto mt-2 max-w-md text-slate">
                {pickText(copy.states.emptyBody, lang)}
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-6 min-h-[44px] rounded-full bg-ink px-5 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85 active:opacity-85"
              >
                {pickText(copy.states.emptyReset, lang)}
              </button>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {/* Spotlight Featured Product Card (breaks uniform card monotony per R-14) */}
              {spotlightProduct && (() => {
                const spotlightAvail = evaluateProductAvailability(spotlightProduct);
                const spotlightHasPrice = spotlightAvail.effectivePriceSen !== null;
                return (
                <article className="overflow-hidden rounded-[28px] bg-gallery-white p-5 sm:p-6 lg:p-8">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center lg:gap-8">
                    <div className="lg:col-span-6">
                      <Link
                        href={`/products/${spotlightProduct.slug}`}
                        className="block overflow-hidden rounded-[10px] bg-studio-mist"
                      >
                        <img
                          src={spotlightProduct.image}
                          alt={pickText(spotlightProduct.imageAlt, lang)}
                          width={spotlightProduct.imageWidth}
                          height={spotlightProduct.imageHeight}
                          fetchPriority="high"
                          className={`block aspect-[4/3] w-full object-cover ${
                            spotlightProduct.imagePosition ?? "object-center"
                          }`}
                        />
                      </Link>
                    </div>

                    <div className="flex flex-col justify-between lg:col-span-6 lg:py-2">
                      <div>
                        {spotlightProduct.launchTag && (
                          <p className="text-[12px] font-semibold text-launch-orange">
                            {pickText(spotlightProduct.launchTag, lang)}
                          </p>
                        )}
                        <h2 className="type-feature-heading mt-2 text-ink">
                          <Link
                            href={`/products/${spotlightProduct.slug}`}
                            className="transition-colors hover:text-apple-blue"
                          >
                            {pickText(spotlightProduct.name, lang)}
                          </Link>
                        </h2>
                        <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
                          <p className="text-[17px] font-semibold text-ink tabular-nums">
                            {spotlightHasPrice
                              ? formatSenToMyr(spotlightAvail.effectivePriceSen!)
                              : pickText(spotlightProduct.price, lang)}
                          </p>
                          {spotlightAvail.effectiveCompareAtPriceSen !== null && (
                            <p className="text-[14px] text-slate line-through tabular-nums">
                              {formatSenToMyr(spotlightAvail.effectiveCompareAtPriceSen)}
                            </p>
                          )}
                        </div>
                        <p className="text-[13px] text-slate">
                          {pickText(spotlightProduct.unit, lang)}
                        </p>
                        {spotlightAvail.state === "out_of_stock" && (
                          <p className="mt-1 text-[12px] font-semibold text-launch-orange">
                            {lang === "ms" ? "Stok habis" : "Out of stock"}
                          </p>
                        )}
                        <p className="type-feature-copy mt-4 text-slate">
                          {pickText(spotlightProduct.summary, lang)}
                        </p>
                      </div>

                      <div className="mt-7 flex flex-wrap gap-3">
                        {spotlightProduct.purchaseMode === "direct_buy" ? (
                          <Link
                            href={`/products/${spotlightProduct.slug}`}
                            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-5 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                          >
                            {lang === "ms" ? "Lihat Produk" : "View Product"}
                          </Link>
                        ) : (
                          <a
                            href={tiktokUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-5 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                          >
                            {pickText(copy.buyLiveButton, lang)}
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={(e) =>
                            openProductModal(spotlightProduct, e.currentTarget)
                          }
                          className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-5 py-2 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                        >
                          {pickText(copy.inspectButton, lang)}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
                );
              })()}

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {gridProducts.map((product, idx) => {
                  const avail = evaluateProductAvailability(product);
                  const hasPrice = avail.effectivePriceSen !== null;
                  return (
                  <article
                    key={product.id}
                    className="flex flex-col justify-between overflow-hidden rounded-[28px] bg-gallery-white p-5 sm:p-6"
                  >
                    <div>
                      <Link
                        href={`/products/${product.slug}`}
                        className="block overflow-hidden rounded-[10px] bg-studio-mist"
                      >
                        <img
                          src={product.image}
                          alt={pickText(product.imageAlt, lang)}
                          width={product.imageWidth}
                          height={product.imageHeight}
                          loading={!spotlightProduct && idx < 2 ? "eager" : "lazy"}
                          fetchPriority={
                            !spotlightProduct && idx === 0 ? "high" : undefined
                          }
                          className={`block aspect-[4/3] w-full object-cover ${
                            product.imagePosition ?? "object-center"
                          }`}
                        />
                      </Link>

                      <div className="mt-5">
                        {product.launchTag && (
                          <p className="text-[12px] font-semibold text-launch-orange">
                            {pickText(product.launchTag, lang)}
                          </p>
                        )}
                        <h2 className="mt-1 text-[21px] font-semibold leading-snug tracking-[-0.015em] text-ink">
                          <Link
                            href={`/products/${product.slug}`}
                            className="transition-colors hover:text-apple-blue"
                          >
                            {pickText(product.name, lang)}
                          </Link>
                        </h2>
                        <div className="mt-2 flex flex-wrap items-baseline gap-2">
                          <p className="text-[15px] font-semibold text-ink tabular-nums">
                            {hasPrice
                              ? formatSenToMyr(avail.effectivePriceSen!)
                              : pickText(product.price, lang)}
                          </p>
                          {avail.effectiveCompareAtPriceSen !== null && (
                            <p className="text-[13px] text-slate line-through tabular-nums">
                              {formatSenToMyr(avail.effectiveCompareAtPriceSen)}
                            </p>
                          )}
                        </div>
                        <p className="text-[13px] text-slate">
                          {pickText(product.unit, lang)}
                        </p>
                        {avail.state === "out_of_stock" && (
                          <p className="mt-1 text-[12px] font-semibold text-launch-orange">
                            {lang === "ms" ? "Stok habis" : "Out of stock"}
                          </p>
                        )}
                        <p className="type-body-small mt-3 text-slate">
                          {pickText(product.summary, lang)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 flex flex-wrap gap-2.5 border-t border-hairline-silver pt-5">
                      {product.purchaseMode === "direct_buy" ? (
                        <Link
                          href={`/products/${product.slug}`}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-gallery-white transition-colors hover:bg-ink/85 active:opacity-85"
                        >
                          {lang === "ms" ? "Lihat Produk" : "View Product"}
                        </Link>
                      ) : (
                        <a
                          href={tiktokUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-gallery-white transition-colors hover:bg-ink/85 active:opacity-85"
                        >
                          {pickText(copy.buyLiveButton, lang)}
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={(e) =>
                          openProductModal(product, e.currentTarget)
                        }
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-steel px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                      >
                        {pickText(copy.inspectButton, lang)}
                      </button>
                    </div>
                  </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Accessible Product Detail Modal (Escape + focus trap + semantic backdrop close) */}
      {activeProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            tabIndex={-1}
            aria-label={pickText(copy.closeModal, lang)}
            onClick={() => setActiveProduct(null)}
            className="fixed inset-0 border-0 bg-ink/50 p-0"
          />
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            data-lenis-prevent
            className="relative z-10 max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[28px] bg-gallery-white p-6 sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                {activeProduct.launchTag && (
                  <p className="text-[12px] font-semibold text-launch-orange">
                    {pickText(activeProduct.launchTag, lang)}
                  </p>
                )}
                <h2
                  id="product-modal-title"
                  className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.015em] text-ink sm:text-[28px]"
                >
                  {pickText(activeProduct.name, lang)}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                aria-label={pickText(copy.closeModal, lang)}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-steel bg-gallery-white text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M4 4L12 12M12 4L4 12"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="mt-5 overflow-hidden rounded-[10px] bg-studio-mist">
              <img
                src={activeProduct.image}
                alt={pickText(activeProduct.imageAlt, lang)}
                width={activeProduct.imageWidth}
                height={activeProduct.imageHeight}
                className={`block aspect-[4/3] w-full object-cover ${
                  activeProduct.imagePosition ?? "object-center"
                }`}
              />
            </div>

            <div className="mt-5">
              {(() => {
                const modalAvail = evaluateProductAvailability(activeProduct);
                return (
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <p className="text-[18px] font-semibold text-ink tabular-nums">
                      {modalAvail.effectivePriceSen !== null
                        ? formatSenToMyr(modalAvail.effectivePriceSen)
                        : pickText(activeProduct.price, lang)}
                    </p>
                    {modalAvail.effectiveCompareAtPriceSen !== null && (
                      <p className="text-[14px] text-slate line-through tabular-nums">
                        {formatSenToMyr(modalAvail.effectiveCompareAtPriceSen)}
                      </p>
                    )}
                  </div>
                );
              })()}
              <p className="text-[14px] text-slate">
                {pickText(activeProduct.unit, lang)}
              </p>
              <p className="type-feature-copy mt-3 text-slate">
                {pickText(activeProduct.summary, lang)}
              </p>
            </div>

            <ul className="mt-5 space-y-2 border-t border-hairline-silver pt-5">
              {activeProduct.details[lang].map((line, lineIdx) => (
                <li
                  key={`${activeProduct.id}-detail-${lineIdx}`}
                  className="flex items-start gap-2.5 text-[14px] text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            <dl className="mt-5 grid grid-cols-1 gap-4 rounded-[10px] bg-studio-mist p-5 sm:grid-cols-3">
              <div>
                <dt className="text-[12px] font-semibold text-slate">
                  {pickText(copy.specsLabels.material, lang)}
                </dt>
                <dd className="mt-1 text-[14px] text-ink">
                  {pickText(activeProduct.specs.material, lang)}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] font-semibold text-slate">
                  {pickText(copy.specsLabels.minimumOrder, lang)}
                </dt>
                <dd className="mt-1 text-[14px] text-ink">
                  {pickText(activeProduct.specs.minimumOrder, lang)}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] font-semibold text-slate">
                  {pickText(copy.specsLabels.suitableFor, lang)}
                </dt>
                <dd className="mt-1 text-[14px] text-ink">
                  {pickText(activeProduct.specs.suitableFor, lang)}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-hairline-silver pt-5">
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href={`/products/${activeProduct.slug}`}
                  onClick={() => setActiveProduct(null)}
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
                >
                  {lang === "ms"
                    ? "Halaman penuh produk"
                    : "Full product page"}
                </Link>
                <Link
                  href={`/contact?product=${encodeURIComponent(
                    pickText(activeProduct.name, lang)
                  )}&topic=${
                    activeProduct.category === "custom"
                      ? "custom"
                      : activeProduct.category === "charms"
                        ? "bulk"
                        : activeProduct.category === "diy-hardware"
                          ? "diy"
                          : "other"
                  }`}
                  onClick={() => setActiveProduct(null)}
                  className="inline-flex min-h-[44px] items-center text-[14px] font-medium text-slate underline-offset-4 transition-colors hover:text-ink hover:underline"
                >
                  {lang === "ms"
                    ? "Tanya tentang produk ini"
                    : "Ask about this item"}
                </Link>
              </div>
              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveProduct(null)}
                  className="min-h-[44px] rounded-full border border-steel px-5 py-2 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                >
                  {pickText(copy.closeModal, lang)}
                </button>
                {activeProduct.purchaseMode === "direct_buy" ? (
                  <Link
                    href={`/products/${activeProduct.slug}`}
                    onClick={() => setActiveProduct(null)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                  >
                    {lang === "ms" ? "Lihat Produk" : "View Product"}
                  </Link>
                ) : (
                  <a
                    href={tiktokUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                  >
                    {pickText(copy.buyLiveButton, lang)}
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
