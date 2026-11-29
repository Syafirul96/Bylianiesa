import {
  computeDiscountPercentage,
  evaluateProductAvailability,
  getActiveVariants,
  parseMyrStringToSen,
  type StructuredProduct,
} from "./productEngine.ts";
import { type CatalogCategoryRecord } from "./categoryEngine.ts";

export type CatalogAvailabilityFilter =
  | "all"
  | "in_stock"
  | "out_of_stock"
  | "website_buy"
  | "live_only";

export type CatalogSortOption =
  | "featured"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "popularity";

export type CatalogBadgeFilter =
  | "all"
  | "new_arrival"
  | "best_seller"
  | "discount"
  | "featured";

export interface CatalogQueryParams {
  q: string;
  category: string;
  subcategory: string;
  minPriceSen: number | null;
  maxPriceSen: number | null;
  availability: CatalogAvailabilityFilter;
  badge: CatalogBadgeFilter;
  sort: CatalogSortOption;
  page: number;
  pageSize: number;
  wishlistIds?: string[] | null;
}

export interface CatalogQueryResult {
  items: StructuredProduct[];
  totalItems: number;
  totalPages: number;
  page: number;
  pageSize: number;
  applied: CatalogQueryParams;
}

export const DEFAULT_CATALOG_PAGE_SIZE = 12;
export const MAX_CATALOG_PAGE_SIZE = 48;

const VALID_AVAILABILITY = new Set<CatalogAvailabilityFilter>([
  "all",
  "in_stock",
  "out_of_stock",
  "website_buy",
  "live_only",
]);

const VALID_SORT = new Set<CatalogSortOption>([
  "featured",
  "newest",
  "price_asc",
  "price_desc",
  "popularity",
]);

const VALID_BADGE = new Set<CatalogBadgeFilter>([
  "all",
  "new_arrival",
  "best_seller",
  "discount",
  "featured",
]);

function readSingleParam(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
  key: string
): string {
  if (input instanceof URLSearchParams) {
    return (input.get(key) ?? "").trim();
  }
  const raw = input[key];
  if (Array.isArray(raw)) return (raw[0] ?? "").trim();
  return typeof raw === "string" ? raw.trim() : "";
}

/**
 * Parses URL search parameters into validated, normalized CatalogQueryParams.
 */
export function parseCatalogSearchParams(
  input: URLSearchParams | Record<string, string | string[] | undefined>
): CatalogQueryParams {
  const q = readSingleParam(input, "q").slice(0, 120);
  const category = readSingleParam(input, "category").toLowerCase() || "all";
  const subcategory = readSingleParam(input, "subcategory").toLowerCase() || "all";

  const minRaw = readSingleParam(input, "minPrice");
  const maxRaw = readSingleParam(input, "maxPrice");
  const minParsed = minRaw
    ? parseMyrStringToSen(minRaw, { allowZero: true })
    : { ok: true as const, value: null };
  const maxParsed = maxRaw
    ? parseMyrStringToSen(maxRaw, { allowZero: true })
    : { ok: true as const, value: null };

  const minPriceSen = minParsed.ok ? minParsed.value : null;
  const maxPriceSen = maxParsed.ok ? maxParsed.value : null;

  const rawAvail = readSingleParam(input, "availability") as CatalogAvailabilityFilter;
  const availability: CatalogAvailabilityFilter = VALID_AVAILABILITY.has(rawAvail)
    ? rawAvail
    : "all";

  const rawBadge = readSingleParam(input, "badge") as CatalogBadgeFilter;
  const badge: CatalogBadgeFilter = VALID_BADGE.has(rawBadge) ? rawBadge : "all";

  const rawSort = readSingleParam(input, "sort") as CatalogSortOption;
  const sort: CatalogSortOption = VALID_SORT.has(rawSort) ? rawSort : "featured";

  const rawPage = Number.parseInt(readSingleParam(input, "page"), 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawPageSize = Number.parseInt(readSingleParam(input, "pageSize"), 10);
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.min(MAX_CATALOG_PAGE_SIZE, rawPageSize)
      : DEFAULT_CATALOG_PAGE_SIZE;

  return {
    q,
    category,
    subcategory: category === "all" ? "all" : subcategory,
    minPriceSen,
    maxPriceSen,
    availability,
    badge,
    sort,
    page,
    pageSize,
  };
}

/**
 * Serializes CatalogQueryParams back into clean, shareable URL search params.
 */
export function buildCatalogSearchParams(params: Partial<CatalogQueryParams>): URLSearchParams {
  const sp = new URLSearchParams();
  if (params.q && params.q.trim()) sp.set("q", params.q.trim());
  if (params.category && params.category !== "all") sp.set("category", params.category);
  if (
    params.category &&
    params.category !== "all" &&
    params.subcategory &&
    params.subcategory !== "all"
  ) {
    sp.set("subcategory", params.subcategory);
  }
  if (typeof params.minPriceSen === "number" && params.minPriceSen >= 0) {
    sp.set("minPrice", (params.minPriceSen / 100).toFixed(2).replace(/\.00$/, ""));
  }
  if (typeof params.maxPriceSen === "number" && params.maxPriceSen >= 0) {
    sp.set("maxPrice", (params.maxPriceSen / 100).toFixed(2).replace(/\.00$/, ""));
  }
  if (params.availability && params.availability !== "all") {
    sp.set("availability", params.availability);
  }
  if (params.badge && params.badge !== "all") {
    sp.set("badge", params.badge);
  }
  if (params.sort && params.sort !== "featured") {
    sp.set("sort", params.sort);
  }
  if (params.page && params.page > 1) {
    sp.set("page", String(params.page));
  }
  return sp;
}

function getEffectiveLowestPriceSen(product: StructuredProduct): number | null {
  if (product.priceSen === null) return null;
  const activeVariants = getActiveVariants(product);
  if (activeVariants.length === 0) return product.priceSen;
  let minSen: number | null = null;
  for (const variant of activeVariants) {
    const candidate = product.priceSen + variant.priceAdjustmentSen;
    if (candidate > 0 && (minSen === null || candidate < minSen)) {
      minSen = candidate;
    }
  }
  return minSen ?? product.priceSen;
}

function matchesAvailability(
  product: StructuredProduct,
  filter: CatalogAvailabilityFilter
): boolean {
  if (filter === "all") return true;
  const activeVariants = getActiveVariants(product);
  const availability = evaluateProductAvailability(product, activeVariants[0] ?? null);
  const anyVariantInStock =
    activeVariants.length > 0
      ? activeVariants.some((v) => v.stockQuantity > 0)
      : product.stockQuantity > 0;

  if (filter === "live_only") {
    return product.purchaseMode === "live_only";
  }
  if (filter === "website_buy") {
    return (
      (product.purchaseMode === "direct_buy" || product.purchaseMode === "both") &&
      product.priceSen !== null &&
      anyVariantInStock
    );
  }
  if (filter === "in_stock") {
    if (product.purchaseMode === "live_only") return true;
    return anyVariantInStock && availability.state !== "out_of_stock";
  }
  if (filter === "out_of_stock") {
    if (product.purchaseMode === "live_only") return false;
    return !anyVariantInStock;
  }
  return true;
}

function matchesBadge(product: StructuredProduct, badge: CatalogBadgeFilter): boolean {
  if (badge === "all") return true;
  if (badge === "new_arrival") return Boolean(product.newArrival);
  if (badge === "best_seller") return Boolean(product.bestSeller);
  if (badge === "featured") return Boolean(product.featured);
  if (badge === "discount") {
    return computeDiscountPercentage(product.priceSen, product.compareAtPriceSen) !== null;
  }
  return true;
}

/**
 * Pure server/client catalog search, filter, sort, and pagination engine.
 */
export function queryCatalogProducts(
  allProducts: StructuredProduct[],
  params: CatalogQueryParams,
  categories: CatalogCategoryRecord[] = []
): CatalogQueryResult {
  const categoryMap = new Map(categories.map((c) => [c.categoryId, c]));
  const queryLower = params.q.trim().toLowerCase();
  const wishlistSet =
    Array.isArray(params.wishlistIds) ? new Set(params.wishlistIds) : null;

  const filtered = allProducts.filter((product) => {
    if (product.status !== "active" || product.archivedAt) return false;

    if (wishlistSet && !wishlistSet.has(product.id)) {
      return false;
    }

    if (params.category !== "all" && product.categoryId !== params.category) {
      return false;
    }

    if (
      params.subcategory !== "all" &&
      (product.subcategoryId ?? "") !== params.subcategory
    ) {
      return false;
    }

    if (!matchesAvailability(product, params.availability)) {
      return false;
    }

    if (!matchesBadge(product, params.badge)) {
      return false;
    }

    // Price range filter (applies strictly against real integer MYR sen prices)
    if (params.minPriceSen !== null || params.maxPriceSen !== null) {
      const effectivePrice = getEffectiveLowestPriceSen(product);
      if (effectivePrice === null) return false;
      if (params.minPriceSen !== null && effectivePrice < params.minPriceSen) {
        return false;
      }
      if (params.maxPriceSen !== null && effectivePrice > params.maxPriceSen) {
        return false;
      }
    }

    if (queryLower) {
      const catRec = categoryMap.get(product.categoryId);
      const subRec = product.subcategoryId
        ? categoryMap.get(product.subcategoryId)
        : undefined;
      const variantText = product.variants
        .filter((v) => v.active)
        .map((v) =>
          [v.variantNameMs, v.variantNameEn, v.sizeLabel ?? "", v.colorLabel ?? "", v.sku].join(" ")
        )
        .join(" ");

      const haystack = [
        product.nameMs,
        product.nameEn,
        product.sku,
        product.descriptionMs,
        product.descriptionEn,
        product.categoryId,
        product.subcategoryId ?? "",
        catRec?.nameMs ?? "",
        catRec?.nameEn ?? "",
        subRec?.nameMs ?? "",
        subRec?.nameEn ?? "",
        product.unit.ms,
        product.unit.en,
        product.launchTag?.ms ?? "",
        product.launchTag?.en ?? "",
        product.specs.material.ms,
        product.specs.material.en,
        product.specs.suitableFor.ms,
        product.specs.suitableFor.en,
        variantText,
      ]
        .join(" ")
        .toLowerCase();

      if (!haystack.includes(queryLower)) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (params.sort) {
      case "newest": {
        const tA = Date.parse(a.createdAt) || 0;
        const tB = Date.parse(b.createdAt) || 0;
        if (tB !== tA) return tB - tA;
        if (Boolean(b.newArrival) !== Boolean(a.newArrival)) {
          return Number(Boolean(b.newArrival)) - Number(Boolean(a.newArrival));
        }
        return a.nameEn.localeCompare(b.nameEn);
      }
      case "price_asc": {
        const pA = getEffectiveLowestPriceSen(a);
        const pB = getEffectiveLowestPriceSen(b);
        if (pA === null && pB === null) return a.nameEn.localeCompare(b.nameEn);
        if (pA === null) return 1;
        if (pB === null) return -1;
        if (pA !== pB) return pA - pB;
        return a.nameEn.localeCompare(b.nameEn);
      }
      case "price_desc": {
        const pA = getEffectiveLowestPriceSen(a);
        const pB = getEffectiveLowestPriceSen(b);
        if (pA === null && pB === null) return a.nameEn.localeCompare(b.nameEn);
        if (pA === null) return 1;
        if (pB === null) return -1;
        if (pA !== pB) return pB - pA;
        return a.nameEn.localeCompare(b.nameEn);
      }
      case "popularity": {
        const popA = (a.popularityScore ?? 0) + (a.bestSeller ? 1000 : 0) + (a.featured ? 100 : 0);
        const popB = (b.popularityScore ?? 0) + (b.bestSeller ? 1000 : 0) + (b.featured ? 100 : 0);
        if (popB !== popA) return popB - popA;
        return a.nameEn.localeCompare(b.nameEn);
      }
      case "featured":
      default: {
        if (Boolean(b.featured) !== Boolean(a.featured)) {
          return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
        }
        if (Boolean(b.bestSeller) !== Boolean(a.bestSeller)) {
          return Number(Boolean(b.bestSeller)) - Number(Boolean(a.bestSeller));
        }
        return 0;
      }
    }
  });

  const totalItems = sorted.length;
  const pageSize = Math.max(1, Math.min(MAX_CATALOG_PAGE_SIZE, params.pageSize));
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, params.page), totalPages);
  const start = (safePage - 1) * pageSize;
  const items = sorted.slice(start, start + pageSize);

  return {
    items,
    totalItems,
    totalPages,
    page: safePage,
    pageSize,
    applied: {
      ...params,
      page: safePage,
      pageSize,
    },
  };
}
