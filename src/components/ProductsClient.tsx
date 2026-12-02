"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { useCart } from "@/context/CartContext";
import { useStorefrontPrefs } from "@/context/StorefrontPrefsContext";
import { pickText } from "@/data/content";
import type { ProductItem } from "@/data/products";
import {
  buildCatalogSearchParams,
  DEFAULT_CATALOG_PAGE_SIZE,
  parseCatalogSearchParams,
  queryCatalogProducts,
  type CatalogAvailabilityFilter,
  type CatalogBadgeFilter,
  type CatalogSortOption,
} from "@/lib/catalogQuery";
import {
  buildDefaultCatalogCategories,
  getCategoryLabel,
  getSubcategoriesFor,
  getTopLevelCategories,
  type CatalogCategoryRecord,
} from "@/lib/categoryEngine";
import {
  computeDiscountPercentage,
  evaluateProductAvailability,
  formatSenToMyr,
  getActiveVariants,
  parseMyrStringToSen,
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

interface UrlSyncPayload {
  q: string;
  category: string;
  subcategory: string;
  minPriceText: string;
  maxPriceText: string;
  availability: CatalogAvailabilityFilter;
  badge: CatalogBadgeFilter;
  sort: CatalogSortOption;
  page: number;
  savedOnly: boolean;
}

function ProductsUrlSync({
  onSync,
}: {
  onSync: (payload: UrlSyncPayload) => void;
}) {
  const searchParams = useSearchParams();
  const serialized = searchParams.toString();

  useEffect(() => {
    const parsed = parseCatalogSearchParams(searchParams);
    const savedOnly = searchParams.get("saved") === "1";
    onSync({
      q: parsed.q,
      category: parsed.category,
      subcategory: parsed.subcategory,
      minPriceText: searchParams.get("minPrice") ?? "",
      maxPriceText: searchParams.get("maxPrice") ?? "",
      availability: parsed.availability,
      badge: parsed.badge,
      sort: parsed.sort,
      page: parsed.page,
      savedOnly,
    });
  }, [serialized, searchParams, onSync]);

  return null;
}

export function ProductsClient({
  initialCategories,
}: {
  initialCategories?: CatalogCategoryRecord[];
}) {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const { addItem, openDrawer } = useCart();
  const {
    hydrated: prefsHydrated,
    wishlistIds,
    recentlyViewedIds,
    isWishlisted,
    toggleWishlist,
    recordRecentlyViewed,
  } = useStorefrontPrefs();

  const categories = useMemo(
    () =>
      initialCategories && initialCategories.length > 0
        ? initialCategories
        : buildDefaultCatalogCategories(),
    [initialCategories]
  );
  const topCategories = useMemo(
    () => getTopLevelCategories(categories, true),
    [categories]
  );

  const products = useMemo(
    () =>
      cms.products.filter(
        (item) => item.status === "active" && !item.archivedAt
      ),
    [cms.products]
  );

  const copy = cms.siteCopy.productsPage;

  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedSubcategory, setSelectedSubcategory] = useState("all");
  const [minPriceText, setMinPriceText] = useState("");
  const [maxPriceText, setMaxPriceText] = useState("");
  const [availabilityFilter, setAvailabilityFilter] =
    useState<CatalogAvailabilityFilter>("all");
  const [badgeFilter, setBadgeFilter] = useState<CatalogBadgeFilter>("all");
  const [sortOption, setSortOption] = useState<CatalogSortOption>("featured");
  const [page, setPage] = useState(1);
  const [savedOnly, setSavedOnly] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  const [activeProduct, setActiveProduct] = useState<ProductItem | null>(null);
  const [quickViewImgIdx, setQuickViewImgIdx] = useState(0);

  const modalRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const skipUrlWriteRef = useRef(true);

  const handleUrlSync = useCallback((payload: UrlSyncPayload) => {
    skipUrlWriteRef.current = true;
    setQuery(payload.q);
    setSelectedCategory(payload.category);
    setSelectedSubcategory(payload.subcategory);
    setMinPriceText(payload.minPriceText);
    setMaxPriceText(payload.maxPriceText);
    setAvailabilityFilter(payload.availability);
    setBadgeFilter(payload.badge);
    setSortOption(payload.sort);
    setPage(payload.page);
    setSavedOnly(payload.savedOnly);
  }, []);

  const minPriceSen = useMemo(() => {
    const parsed = parseMyrStringToSen(minPriceText, { allowZero: true });
    return parsed.ok ? parsed.value : null;
  }, [minPriceText]);

  const maxPriceSen = useMemo(() => {
    const parsed = parseMyrStringToSen(maxPriceText, { allowZero: true });
    return parsed.ok ? parsed.value : null;
  }, [maxPriceText]);

  // Shareable URL synchronization whenever filters change
  useEffect(() => {
    if (skipUrlWriteRef.current) {
      skipUrlWriteRef.current = false;
      return;
    }
    try {
      const sp = buildCatalogSearchParams({
        q: query,
        category: selectedCategory,
        subcategory: selectedSubcategory,
        minPriceSen,
        maxPriceSen,
        availability: availabilityFilter,
        badge: badgeFilter,
        sort: sortOption,
        page,
      });
      if (savedOnly) sp.set("saved", "1");
      const nextSearch = sp.toString();
      const url = new URL(window.location.href);
      const nextHref = `${url.pathname}${nextSearch ? `?${nextSearch}` : ""}${url.hash}`;
      window.history.replaceState(window.history.state, "", nextHref);
    } catch {
      // Ignore history errors in restricted environments.
    }
  }, [
    query,
    selectedCategory,
    selectedSubcategory,
    minPriceSen,
    maxPriceSen,
    availabilityFilter,
    badgeFilter,
    sortOption,
    page,
    savedOnly,
  ]);

  const subcategories = useMemo(
    () =>
      selectedCategory !== "all"
        ? getSubcategoriesFor(categories, selectedCategory, true)
        : [],
    [categories, selectedCategory]
  );

  const catalogResult = useMemo(
    () =>
      queryCatalogProducts(
        products,
        {
          q: query,
          category: selectedCategory,
          subcategory: selectedSubcategory,
          minPriceSen,
          maxPriceSen,
          availability: availabilityFilter,
          badge: badgeFilter,
          sort: sortOption,
          page,
          pageSize: DEFAULT_CATALOG_PAGE_SIZE,
          wishlistIds: savedOnly ? wishlistIds : null,
        },
        categories
      ),
    [
      products,
      query,
      selectedCategory,
      selectedSubcategory,
      minPriceSen,
      maxPriceSen,
      availabilityFilter,
      badgeFilter,
      sortOption,
      page,
      savedOnly,
      wishlistIds,
      categories,
    ]
  );

  const recentlyViewedProducts = useMemo(() => {
    if (!prefsHydrated || recentlyViewedIds.length === 0) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    return recentlyViewedIds
      .map((id) => byId.get(id))
      .filter((p): p is ProductItem => Boolean(p))
      .slice(0, 4);
  }, [prefsHydrated, recentlyViewedIds, products]);

  const activeFilterCount =
    (query.trim() ? 1 : 0) +
    (selectedCategory !== "all" ? 1 : 0) +
    (selectedSubcategory !== "all" ? 1 : 0) +
    (minPriceSen !== null ? 1 : 0) +
    (maxPriceSen !== null ? 1 : 0) +
    (availabilityFilter !== "all" ? 1 : 0) +
    (badgeFilter !== "all" ? 1 : 0) +
    (savedOnly ? 1 : 0);

  const resetAllFilters = () => {
    setQuery("");
    setSelectedCategory("all");
    setSelectedSubcategory("all");
    setMinPriceText("");
    setMaxPriceText("");
    setAvailabilityFilter("all");
    setBadgeFilter("all");
    setSortOption("featured");
    setSavedOnly(false);
    setPage(1);
  };

  // Accessible Escape + Tab focus trap for Quick View modal
  useEffect(() => {
    if (!activeProduct || !modalRef.current) return;
    setQuickViewImgIdx(0);
    recordRecentlyViewed(activeProduct.id);

    const modalEl = modalRef.current;
    const focusable = modalEl.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    first?.focus();

    const prevOverflow = document.body.style.overflow;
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
      document.body.style.overflow = prevOverflow;
      lastTriggerRef.current?.focus();
    };
  }, [activeProduct, recordRecentlyViewed]);

  const openQuickView = (product: ProductItem, trigger: HTMLButtonElement) => {
    lastTriggerRef.current = trigger;
    setActiveProduct(product);
  };

  const handleQuickAdd = (product: ProductItem) => {
    const activeVars = getActiveVariants(product);
    const firstVar = activeVars[0] ?? null;
    const avail = evaluateProductAvailability(product, firstVar);
    if (!avail.websitePurchasable) return;
    addItem({
      productId: product.id,
      variantId: firstVar?.variantId ?? null,
      customOptions: {},
      quantity: 1,
      maxStock: avail.effectiveStockQuantity,
    });
    setActiveProduct(null);
    openDrawer();
  };

  const quickViewAvailability = useMemo(() => {
    if (!activeProduct) return null;
    const firstVar = getActiveVariants(activeProduct)[0] ?? null;
    return evaluateProductAvailability(activeProduct, firstVar);
  }, [activeProduct]);

  return (
    <div className="bg-gallery-white">
      <Suspense fallback={null}>
        <ProductsUrlSync onSync={handleUrlSync} />
      </Suspense>

      {/* Catalog Hero Header */}
      <section className="mx-auto max-w-[1160px] px-4 pb-8 pt-10 sm:px-6 sm:pt-14 lg:px-8 lg:pb-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="type-kicker text-ink">{pickText(copy.kicker, lang)}</p>
            <h1 className="type-hero mt-3 max-w-[18ch] text-ink">
              {savedOnly
                ? lang === "ms"
                  ? "Senarai Hajat Anda"
                  : "Your Saved Wishlist"
                : pickText(copy.heading, lang)}
            </h1>
            <p className="type-body mt-3 max-w-[58ch] text-slate">
              {savedOnly
                ? lang === "ms"
                  ? "Produk yang anda simpan untuk semakan semula atau pembelian terus."
                  : "Products you saved for quick comparison or direct checkout."
                : pickText(copy.intro, lang)}
            </p>
          </div>
          <p className="type-body-small font-medium text-ink md:text-right">
            {pickText(copy.postageNote, lang)}
          </p>
        </div>
      </section>

      {/* Search, Smart Filter & Product Grid */}
      <section
        aria-label={pickText(copy.kicker, lang)}
        className="bg-studio-mist py-8 sm:py-12 lg:py-14"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          {/* Primary Search + Sort + Filter Toggle Bar */}
          <div className="rounded-[24px] border border-hairline-silver bg-gallery-white p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_auto]">
              {/* Instant Search */}
              <div className="relative">
                <label htmlFor="catalog-search" className="sr-only">
                  {pickText(copy.searchLabel, lang)}
                </label>
                <input
                  id="catalog-search"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={
                    lang === "ms"
                      ? "Cari nama produk, kategori, SKU, atau bahan..."
                      : "Search product name, category, SKU, or material..."
                  }
                  className="search-input-clean min-h-[46px] w-full rounded-full border border-steel bg-studio-mist pl-5 pr-12 text-[14px] text-ink placeholder:text-slate"
                />
                {query.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setPage(1);
                    }}
                    aria-label={pickText(copy.clearSearch, lang)}
                    className="absolute right-0.5 top-1/2 flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-slate transition-colors hover:bg-gallery-white hover:text-ink"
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
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                )}
              </div>

              {/* Sort Selector */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="catalog-sort"
                  className="shrink-0 text-[13px] font-medium text-slate"
                >
                  {lang === "ms" ? "Susun:" : "Sort:"}
                </label>
                <select
                  id="catalog-sort"
                  value={sortOption}
                  onChange={(e) => {
                    setSortOption(e.target.value as CatalogSortOption);
                    setPage(1);
                  }}
                  className="min-h-[46px] w-full rounded-full border border-steel bg-gallery-white px-4 text-[14px] font-medium text-ink sm:w-auto"
                >
                  <option value="featured">
                    {lang === "ms" ? "Pilihan Utama" : "Featured"}
                  </option>
                  <option value="newest">
                    {lang === "ms" ? "Terbaharu" : "Newest"}
                  </option>
                  <option value="price_asc">
                    {lang === "ms" ? "Harga: Rendah ke Tinggi" : "Price: Low to High"}
                  </option>
                  <option value="price_desc">
                    {lang === "ms" ? "Harga: Tinggi ke Rendah" : "Price: High to Low"}
                  </option>
                  <option value="popularity">
                    {lang === "ms" ? "Paling Popular" : "Most Popular"}
                  </option>
                </select>
              </div>

              {/* Filter Drawer Toggle */}
              <button
                type="button"
                aria-expanded={filtersExpanded}
                onClick={() => setFiltersExpanded((prev) => !prev)}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border px-5 text-[14px] font-medium transition-colors ${
                  filtersExpanded || activeFilterCount > 0
                    ? "border-ink bg-ink text-gallery-white"
                    : "border-steel bg-gallery-white text-ink hover:bg-studio-mist"
                }`}
              >
                <span>{lang === "ms" ? "Penapis" : "Filters"}</span>
                {activeFilterCount > 0 && (
                  <span className="tabular-nums text-[12px] font-semibold">
                    ({activeFilterCount})
                  </span>
                )}
              </button>
            </div>

            {/* Category Navigation Pills */}
            <div
              role="group"
              aria-label={lang === "ms" ? "Kategori produk" : "Product categories"}
              className="no-scrollbar -mx-1 mt-4 flex flex-nowrap gap-2 overflow-x-auto px-1 py-0.5 sm:flex-wrap sm:overflow-visible"
            >
              <button
                type="button"
                aria-pressed={selectedCategory === "all" && !savedOnly}
                onClick={() => {
                  setSelectedCategory("all");
                  setSelectedSubcategory("all");
                  setSavedOnly(false);
                  setPage(1);
                }}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors ${
                  selectedCategory === "all" && !savedOnly
                    ? "bg-ink text-gallery-white"
                    : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray/70"
                }`}
              >
                {lang === "ms" ? "Semua Produk" : "All Products"}
              </button>

              {topCategories.map((cat) => {
                const isSelected = selectedCategory === cat.categoryId && !savedOnly;
                return (
                  <button
                    key={cat.categoryId}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedCategory(cat.categoryId);
                      setSelectedSubcategory("all");
                      setSavedOnly(false);
                      setPage(1);
                    }}
                    className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors ${
                      isSelected
                        ? "bg-ink text-gallery-white"
                        : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray/70"
                    }`}
                  >
                    {lang === "ms" ? cat.nameMs : cat.nameEn}
                  </button>
                );
              })}

              <button
                type="button"
                aria-pressed={savedOnly}
                onClick={() => {
                  setSavedOnly((prev) => !prev);
                  setPage(1);
                }}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors ${
                  savedOnly
                    ? "bg-ink text-gallery-white"
                    : "border border-hairline-silver bg-gallery-white text-ink hover:bg-studio-mist"
                }`}
              >
                <HeartIcon filled={savedOnly} />
                <span>
                  {lang === "ms" ? "Senarai Hajat" : "Wishlist"}
                  {prefsHydrated && wishlistIds.length > 0
                    ? ` (${wishlistIds.length})`
                    : ""}
                </span>
              </button>
            </div>

            {/* Subcategory Pills (only rendered when current category has subcategories) */}
            {subcategories.length > 0 && (
              <div
                role="group"
                aria-label={lang === "ms" ? "Subkategori" : "Subcategories"}
                className="mt-3 flex flex-wrap items-center gap-2 border-t border-hairline-silver pt-3"
              >
                <span className="text-[12px] font-medium text-slate">
                  {lang === "ms" ? "Subkategori:" : "Subcategory:"}
                </span>
                <button
                  type="button"
                  aria-pressed={selectedSubcategory === "all"}
                  onClick={() => {
                    setSelectedSubcategory("all");
                    setPage(1);
                  }}
                  className={`min-h-[44px] rounded-full px-3.5 text-[12px] font-medium transition-colors ${
                    selectedSubcategory === "all"
                      ? "bg-ink text-gallery-white"
                      : "border border-hairline-silver bg-gallery-white text-ink hover:bg-studio-mist"
                  }`}
                >
                  {lang === "ms" ? "Semua" : "All"}
                </button>
                {subcategories.map((sub) => {
                  const isSubSelected = selectedSubcategory === sub.categoryId;
                  return (
                    <button
                      key={sub.categoryId}
                      type="button"
                      aria-pressed={isSubSelected}
                      onClick={() => {
                        setSelectedSubcategory(sub.categoryId);
                        setPage(1);
                      }}
                      className={`min-h-[44px] rounded-full px-3.5 text-[12px] font-medium transition-colors ${
                        isSubSelected
                          ? "bg-ink text-gallery-white"
                          : "border border-hairline-silver bg-gallery-white text-ink hover:bg-studio-mist"
                      }`}
                    >
                      {lang === "ms" ? sub.nameMs : sub.nameEn}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Expandable Advanced Filter Panel */}
            {filtersExpanded && (
              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-hairline-silver pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor="filter-min-price"
                    className="mb-1 block text-[12px] font-medium text-ink"
                  >
                    {lang === "ms" ? "Harga Min (RM)" : "Min Price (RM)"}
                  </label>
                  <input
                    id="filter-min-price"
                    type="text"
                    inputMode="decimal"
                    value={minPriceText}
                    onChange={(e) => {
                      setMinPriceText(e.target.value);
                      setPage(1);
                    }}
                    placeholder="0.00"
                    className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] tabular-nums text-ink placeholder:text-slate"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-max-price"
                    className="mb-1 block text-[12px] font-medium text-ink"
                  >
                    {lang === "ms" ? "Harga Maks (RM)" : "Max Price (RM)"}
                  </label>
                  <input
                    id="filter-max-price"
                    type="text"
                    inputMode="decimal"
                    value={maxPriceText}
                    onChange={(e) => {
                      setMaxPriceText(e.target.value);
                      setPage(1);
                    }}
                    placeholder="100.00"
                    className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] tabular-nums text-ink placeholder:text-slate"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-availability"
                    className="mb-1 block text-[12px] font-medium text-ink"
                  >
                    {lang === "ms" ? "Ketersediaan" : "Availability"}
                  </label>
                  <select
                    id="filter-availability"
                    value={availabilityFilter}
                    onChange={(e) => {
                      setAvailabilityFilter(
                        e.target.value as CatalogAvailabilityFilter
                      );
                      setPage(1);
                    }}
                    className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                  >
                    <option value="all">
                      {lang === "ms" ? "Semua Status" : "All Availability"}
                    </option>
                    <option value="in_stock">
                      {lang === "ms" ? "Ada Stok / Tersedia" : "In Stock / Available"}
                    </option>
                    <option value="website_buy">
                      {lang === "ms" ? "Beli Terus di Laman Web" : "Website Direct Buy"}
                    </option>
                    <option value="live_only">
                      {lang === "ms" ? "Tempahan Studio Sahaja" : "Studio Inquiry Only"}
                    </option>
                    <option value="out_of_stock">
                      {lang === "ms" ? "Stok Habis" : "Out of Stock"}
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="filter-badge"
                    className="mb-1 block text-[12px] font-medium text-ink"
                  >
                    {lang === "ms" ? "Sorotan Koleksi" : "Collection Highlight"}
                  </label>
                  <select
                    id="filter-badge"
                    value={badgeFilter}
                    onChange={(e) => {
                      setBadgeFilter(e.target.value as CatalogBadgeFilter);
                      setPage(1);
                    }}
                    className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                  >
                    <option value="all">
                      {lang === "ms" ? "Semua Label" : "All Highlights"}
                    </option>
                    <option value="new_arrival">
                      {lang === "ms" ? "Terbaharu (New Arrival)" : "New Arrivals"}
                    </option>
                    <option value="best_seller">
                      {lang === "ms" ? "Terlaris (Best Seller)" : "Best Sellers"}
                    </option>
                    <option value="discount">
                      {lang === "ms" ? "Harga Promosi / Diskaun" : "On Sale / Discount"}
                    </option>
                    <option value="featured">
                      {lang === "ms" ? "Produk Pilihan" : "Featured"}
                    </option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Results Count & Active Reset Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p
              aria-live="polite"
              className="text-[14px] font-medium text-slate tabular-nums"
            >
              {lang === "ms"
                ? `Menunjukkan ${catalogResult.items.length} daripada ${catalogResult.totalItems} produk`
                : `Showing ${catalogResult.items.length} of ${catalogResult.totalItems} products`}
            </p>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-control-gray/70"
              >
                {lang === "ms" ? "Set semula semua penapis" : "Reset all filters"}
              </button>
            )}
          </div>

          {/* Empty / No Search Results State */}
          {catalogResult.items.length === 0 ? (
            <div className="mt-6 rounded-[28px] border border-hairline-silver bg-gallery-white px-6 py-14 text-center sm:px-10">
              <p className="text-[20px] font-semibold tracking-[-0.015em] text-ink">
                {savedOnly
                  ? lang === "ms"
                    ? "Senarai hajat anda masih kosong"
                    : "Your wishlist is empty"
                  : pickText(copy.states.emptyTitle, lang)}
              </p>
              <p className="mx-auto mt-2 max-w-[46ch] text-[15px] text-slate">
                {savedOnly
                  ? lang === "ms"
                    ? "Tekan ikon hati pada mana-mana produk untuk menyimpannya di sini."
                    : "Tap the heart button on any product card to save items for later."
                  : pickText(copy.states.emptyBody, lang)}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-ink px-6 text-[14px] font-medium text-gallery-white transition-opacity hover:opacity-85"
                >
                  {lang === "ms" ? "Lihat Semua Produk" : "Browse All Products"}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Modern Mobile-First Product Grid */}
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
                {catalogResult.items.map((product) => {
                  const firstVar = getActiveVariants(product)[0] ?? null;
                  const avail = evaluateProductAvailability(product, firstVar);
                  const discountPct = computeDiscountPercentage(
                    avail.effectivePriceSen,
                    avail.effectiveCompareAtPriceSen
                  );
                  const saved = prefsHydrated && isWishlisted(product.id);
                  const catName = getCategoryLabel(
                    categories,
                    product.categoryId,
                    lang
                  );
                  const subName = product.subcategoryId
                    ? getCategoryLabel(categories, product.subcategoryId, lang)
                    : "";
                  const isOutOfStock = avail.state === "out_of_stock";

                  return (
                    <article
                      key={product.id}
                      className="group flex flex-col justify-between overflow-hidden rounded-[24px] border border-hairline-silver bg-gallery-white transition-colors hover:border-steel"
                    >
                      <div>
                        {/* Product Photography Frame */}
                        <div className="relative overflow-hidden bg-studio-mist">
                          <Link
                            href={`/products/${product.slug}`}
                            onClick={() => recordRecentlyViewed(product.id)}
                            className="block"
                          >
                            <img
                              src={product.image}
                              alt={pickText(product.imageAlt, lang)}
                              width={product.imageWidth}
                              height={product.imageHeight}
                              loading="lazy"
                              decoding="async"
                              className={`block aspect-[4/3] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02] ${
                                product.imagePosition ?? "object-center"
                              } ${isOutOfStock ? "opacity-65" : ""}`}
                            />
                          </Link>

                          {/* Top-Left Clean Editorial Badges */}
                          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
                            {isOutOfStock && (
                              <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold text-gallery-white">
                                {lang === "ms" ? "Stok Habis" : "Out of Stock"}
                              </span>
                            )}
                            {!isOutOfStock && product.newArrival && (
                              <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold text-gallery-white">
                                {lang === "ms" ? "Terbaharu" : "New Arrival"}
                              </span>
                            )}
                            {!isOutOfStock && product.bestSeller && (
                              <span className="rounded-full border border-hairline-silver bg-gallery-white px-2.5 py-1 text-[11px] font-semibold text-launch-orange">
                                {lang === "ms" ? "Terlaris" : "Best Seller"}
                              </span>
                            )}
                            {discountPct !== null && (
                              <span className="rounded-full bg-pricing-blue px-2.5 py-1 text-[11px] font-semibold tabular-nums text-gallery-white">
                                {`-${discountPct}%`}
                              </span>
                            )}
                          </div>

                          {/* Top-Right Wishlist Button */}
                          <button
                            type="button"
                            onClick={() => toggleWishlist(product.id)}
                            aria-pressed={saved}
                            aria-label={
                              saved
                                ? lang === "ms"
                                  ? `Buang ${product.nameMs} daripada senarai hajat`
                                  : `Remove ${product.nameEn} from wishlist`
                                : lang === "ms"
                                  ? `Simpan ${product.nameMs} ke senarai hajat`
                                  : `Save ${product.nameEn} to wishlist`
                            }
                            className={`absolute right-2.5 top-2.5 inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border transition-colors ${
                              saved
                                ? "border-ink bg-ink text-gallery-white"
                                : "border-hairline-silver bg-gallery-white/95 text-ink hover:bg-studio-mist"
                            }`}
                          >
                            <HeartIcon filled={saved} />
                          </button>
                        </div>

                        {/* Product Card Body */}
                        <div className="p-5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-slate">
                            <span className="font-medium text-ink/80">{catName}</span>
                            {subName && (
                              <>
                                <span aria-hidden="true">/</span>
                                <span>{subName}</span>
                              </>
                            )}
                          </div>

                          <h2 className="mt-1.5 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink">
                            <Link
                              href={`/products/${product.slug}`}
                              onClick={() => recordRecentlyViewed(product.id)}
                              className="transition-colors hover:text-apple-blue"
                            >
                              {pickText(product.name, lang)}
                            </Link>
                          </h2>

                          {/* Price Display */}
                          <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
                            {avail.effectivePriceSen !== null ? (
                              <>
                                <p className="text-[19px] font-semibold tabular-nums text-ink">
                                  {formatSenToMyr(avail.effectivePriceSen)}
                                </p>
                                {avail.effectiveCompareAtPriceSen !== null && (
                                  <p className="text-[13px] tabular-nums text-slate line-through">
                                    {formatSenToMyr(avail.effectiveCompareAtPriceSen)}
                                  </p>
                                )}
                              </>
                            ) : (
                              <p className="text-[15px] font-semibold text-ink">
                                {pickText(product.price, lang)}
                              </p>
                            )}
                          </div>

                          {/* Availability & Channel Line */}
                          <p
                            className={`mt-1.5 text-[12px] font-medium ${
                              isOutOfStock
                                ? "text-launch-orange"
                                : avail.state === "low_stock"
                                  ? "text-launch-orange"
                                  : "text-slate"
                            }`}
                          >
                            {avail.state === "live_only"
                              ? lang === "ms"
                                ? "Tempahan Studio"
                                : "Studio Inquiry"
                              : avail.state === "in_stock"
                                ? lang === "ms"
                                  ? `Stok tersedia (${avail.effectiveStockQuantity})`
                                  : `In stock (${avail.effectiveStockQuantity})`
                                : avail.state === "low_stock"
                                  ? lang === "ms"
                                    ? `Stok terhad (${avail.effectiveStockQuantity} tinggal)`
                                    : `Low stock (${avail.effectiveStockQuantity} left)`
                                  : avail.state === "out_of_stock"
                                    ? lang === "ms"
                                      ? "Stok habis"
                                      : "Out of stock"
                                    : lang === "ms"
                                      ? "Harga belum ditetapkan"
                                      : "Price not set yet"}
                          </p>
                        </div>
                      </div>

                      {/* Card Actions */}
                      <div className="flex items-center gap-2 border-t border-hairline-silver px-5 py-3.5">
                        <Link
                          href={`/products/${product.slug}`}
                          onClick={() => recordRecentlyViewed(product.id)}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white transition-opacity hover:opacity-85"
                        >
                          {lang === "ms" ? "Lihat Produk" : "View Details"}
                        </Link>
                        <button
                          type="button"
                          onClick={(e) => openQuickView(product, e.currentTarget)}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                        >
                          {lang === "ms" ? "Pratonton" : "Quick View"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Pagination Controls */}
              {catalogResult.totalPages > 1 && (
                <nav
                  aria-label={lang === "ms" ? "Navigasi halaman katalog" : "Catalog pagination"}
                  className="mt-10 flex flex-wrap items-center justify-center gap-2"
                >
                  <button
                    type="button"
                    disabled={catalogResult.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {lang === "ms" ? "Sebelumnya" : "Previous"}
                  </button>

                  {Array.from(
                    { length: catalogResult.totalPages },
                    (_, i) => i + 1
                  ).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      aria-current={pageNum === catalogResult.page ? "page" : undefined}
                      onClick={() => setPage(pageNum)}
                      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[13px] font-medium tabular-nums transition-colors ${
                        pageNum === catalogResult.page
                          ? "bg-ink text-gallery-white"
                          : "border border-hairline-silver bg-gallery-white text-ink hover:bg-studio-mist"
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={catalogResult.page >= catalogResult.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(catalogResult.totalPages, p + 1))
                    }
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {lang === "ms" ? "Seterusnya" : "Next"}
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </section>

      {/* Recently Viewed Products Strip */}
      {recentlyViewedProducts.length > 0 && (
        <section
          aria-labelledby="catalog-recent-heading"
          className="border-t border-hairline-silver bg-gallery-white py-12 sm:py-14"
        >
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            <h2
              id="catalog-recent-heading"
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

      {/* Quick View Modal */}
      {activeProduct && quickViewAvailability && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            tabIndex={-1}
            aria-label={pickText(copy.closeModal, lang)}
            onClick={() => setActiveProduct(null)}
            className="fixed inset-0 border-0 bg-ink/45 p-0"
          />
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-view-title"
            data-lenis-prevent
            className="relative z-10 max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-[28px] border border-hairline-silver bg-gallery-white p-5 sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[12px] font-medium text-slate">
                  {getCategoryLabel(categories, activeProduct.categoryId, lang)}
                  {activeProduct.subcategoryId
                    ? ` / ${getCategoryLabel(categories, activeProduct.subcategoryId, lang)}`
                    : ""}
                </p>
                <h2
                  id="quick-view-title"
                  className="mt-1 text-[22px] font-semibold tracking-[-0.015em] text-ink sm:text-[26px]"
                >
                  {pickText(activeProduct.name, lang)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                aria-label={pickText(copy.closeModal, lang)}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-steel bg-gallery-white text-ink transition-colors hover:bg-studio-mist"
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
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-3">
                <div className="overflow-hidden rounded-[20px] bg-studio-mist">
                  {(() => {
                    const img =
                      activeProduct.images[quickViewImgIdx] ??
                      activeProduct.images[0];
                    if (!img) return null;
                    return (
                      <img
                        src={img.url}
                        alt={
                          (lang === "ms" ? img.altMs : img.altEn) ||
                          (lang === "ms" ? activeProduct.nameMs : activeProduct.nameEn)
                        }
                        width={img.width}
                        height={img.height}
                        className={`block aspect-[4/3] w-full object-cover ${
                          img.position ?? "object-center"
                        }`}
                      />
                    );
                  })()}
                </div>
                {activeProduct.images.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {activeProduct.images.map((img, idx) => (
                      <button
                        key={`${img.url}-${idx}`}
                        type="button"
                        aria-label={
                          lang === "ms"
                            ? `Papar gambar ${idx + 1} daripada ${activeProduct.images.length}`
                            : `Show image ${idx + 1} of ${activeProduct.images.length}`
                        }
                        aria-pressed={idx === quickViewImgIdx}
                        onClick={() => setQuickViewImgIdx(idx)}
                        className={`overflow-hidden rounded-[8px] border-2 p-0.5 ${
                          idx === quickViewImgIdx
                            ? "border-ink"
                            : "border-hairline-silver"
                        }`}
                      >
                        <img
                          src={img.url}
                          alt=""
                          aria-hidden="true"
                          width={64}
                          height={48}
                          className="block h-11 w-14 rounded-[6px] object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    {quickViewAvailability.effectivePriceSen !== null ? (
                      <>
                        <p className="text-[24px] font-semibold tabular-nums text-ink">
                          {formatSenToMyr(quickViewAvailability.effectivePriceSen)}
                        </p>
                        {quickViewAvailability.effectiveCompareAtPriceSen !== null && (
                          <p className="text-[14px] tabular-nums text-slate line-through">
                            {formatSenToMyr(
                              quickViewAvailability.effectiveCompareAtPriceSen
                            )}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-[18px] font-semibold text-ink">
                        {pickText(activeProduct.price, lang)}
                      </p>
                    )}
                  </div>

                  <p className="mt-3 text-[14px] leading-relaxed text-slate">
                    {pickText(activeProduct.summary, lang)}
                  </p>

                  <dl className="mt-4 space-y-2 border-t border-hairline-silver pt-3 text-[13px]">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate">SKU</dt>
                      <dd className="font-medium tabular-nums text-ink">
                        {quickViewAvailability.effectiveSku}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate">
                        {pickText(copy.specsLabels.material, lang)}
                      </dt>
                      <dd className="text-right font-medium text-ink">
                        {pickText(activeProduct.specs.material, lang)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate">
                        {pickText(copy.specsLabels.minimumOrder, lang)}
                      </dt>
                      <dd className="text-right font-medium text-ink">
                        {pickText(activeProduct.specs.minimumOrder, lang)}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex flex-col gap-2.5 pt-2">
                  {quickViewAvailability.websitePurchasable &&
                    activeProduct.customOptions.length === 0 && (
                      <button
                        type="button"
                        onClick={() => handleQuickAdd(activeProduct)}
                        className="inline-flex min-h-[46px] w-full items-center justify-center rounded-full bg-pricing-blue px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue"
                      >
                        {lang === "ms" ? "Tambah ke Troli" : "Add to Bag"}
                      </button>
                    )}

                  <Link
                    href={`/products/${activeProduct.slug}`}
                    onClick={() => setActiveProduct(null)}
                    className="inline-flex min-h-[46px] w-full items-center justify-center rounded-full bg-ink px-5 text-[14px] font-medium text-gallery-white transition-opacity hover:opacity-85"
                  >
                    {lang === "ms"
                      ? "Lihat Butiran Penuh & Pilihan"
                      : "View Full Details & Options"}
                  </Link>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => toggleWishlist(activeProduct.id)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
                    >
                      <HeartIcon
                        filled={prefsHydrated && isWishlisted(activeProduct.id)}
                      />
                      <span>
                        {prefsHydrated && isWishlisted(activeProduct.id)
                          ? lang === "ms"
                            ? "Disimpan"
                            : "Saved"
                          : lang === "ms"
                            ? "Simpan"
                            : "Save"}
                      </span>
                    </button>

                    {activeProduct.purchaseMode === "live_only" && (
                      <Link
                        href={`/contact?product=${encodeURIComponent(
                          lang === "ms" ? activeProduct.nameMs : activeProduct.nameEn
                        )}`}
                        onClick={() => setActiveProduct(null)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
                      >
                        {pickText(copy.buyLiveButton, lang)}
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
