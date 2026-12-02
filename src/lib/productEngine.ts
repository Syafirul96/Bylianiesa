export type Locale = "ms" | "en";

export type BuiltInProductCategory = "charms" | "keychain" | "diy-hardware" | "custom";
export type ProductCategory = string;

export type ProductPurchaseMode = "direct_buy" | "live_only" | "both";

export type ProductStatus = "active" | "draft" | "inactive";

export type CustomOptionType = "custom_name" | "instructions" | "text";

export interface BilingualText {
  ms: string;
  en: string;
}

export interface ProductImage {
  url: string;
  altMs: string;
  altEn: string;
  width: number;
  height: number;
  position?: string;
}

export interface ProductVariant {
  variantId: string;
  variantNameMs: string;
  variantNameEn: string;
  sku: string;
  priceAdjustmentSen: number;
  stockQuantity: number;
  sizeLabel?: string | null;
  colorLabel?: string | null;
  colorHex?: string | null;
  active: boolean;
}

export interface ProductCustomOption {
  optionId: string;
  type: CustomOptionType;
  labelMs: string;
  labelEn: string;
  placeholderMs: string;
  placeholderEn: string;
  maxLength: number;
  required: boolean;
}

export interface ProductSpecs {
  material: BilingualText;
  minimumOrder: BilingualText;
  suitableFor: BilingualText;
}

export interface StructuredProduct {
  id: string;
  slug: string;
  sku: string;
  nameMs: string;
  nameEn: string;
  descriptionMs: string;
  descriptionEn: string;
  priceSen: number | null;
  compareAtPriceSen: number | null;
  stockQuantity: number;
  lowStockThreshold: number;
  purchaseMode: ProductPurchaseMode;
  status: ProductStatus;
  categoryId: ProductCategory;
  subcategoryId?: string | null;
  images: ProductImage[];
  variants: ProductVariant[];
  customOptions: ProductCustomOption[];
  featured: boolean;
  newArrival?: boolean;
  bestSeller?: boolean;
  popularityScore?: number;
  archivedAt?: string | null;
  weightKg?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  createdAt: string;
  updatedAt: string;

  // Backward-compatible storefront & editorial fields kept synchronized with structured fields
  category: ProductCategory;
  launchTag?: BilingualText;
  name: BilingualText;
  price: BilingualText;
  unit: BilingualText;
  image: string;
  imageWidth: number;
  imageHeight: number;
  imagePosition?: string;
  imageAlt: BilingualText;
  summary: BilingualText;
  details: {
    ms: string[];
    en: string[];
  };
  specs: ProductSpecs;
}

export interface LegacyProductSeed {
  id: string;
  category: ProductCategory;
  subcategoryId?: string | null;
  featured?: boolean;
  newArrival?: boolean;
  bestSeller?: boolean;
  popularityScore?: number;
  archivedAt?: string | null;
  weightKg?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  launchTag?: BilingualText;
  name: BilingualText;
  price: BilingualText;
  unit: BilingualText;
  image: string;
  imageWidth: number;
  imageHeight: number;
  imagePosition?: string;
  imageAlt: BilingualText;
  summary: BilingualText;
  details: {
    ms: string[];
    en: string[];
  };
  specs: ProductSpecs;
  slug?: string;
  sku?: string;
  priceSen?: number | null;
  compareAtPriceSen?: number | null;
  stockQuantity?: number;
  lowStockThreshold?: number;
  purchaseMode?: ProductPurchaseMode;
  status?: ProductStatus;
  images?: ProductImage[];
  variants?: ProductVariant[];
  customOptions?: ProductCustomOption[];
  createdAt?: string;
  updatedAt?: string;
}

export const VALID_PRODUCT_CATEGORIES = new Set<BuiltInProductCategory>([
  "charms",
  "keychain",
  "diy-hardware",
  "custom",
]);

export const CATEGORY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const COLOR_HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

/**
 * Computes integer discount percentage (e.g. compareAt 2000, price 1500 -> 25).
 * Returns null when there is no valid promotional discount.
 */
export function computeDiscountPercentage(
  priceSen: number | null,
  compareAtPriceSen: number | null
): number | null {
  if (
    priceSen === null ||
    compareAtPriceSen === null ||
    !Number.isSafeInteger(priceSen) ||
    !Number.isSafeInteger(compareAtPriceSen) ||
    priceSen <= 0 ||
    compareAtPriceSen <= priceSen
  ) {
    return null;
  }
  const pct = Math.round(((compareAtPriceSen - priceSen) * 100) / compareAtPriceSen);
  return pct >= 1 && pct <= 99 ? pct : null;
}

export const VALID_PURCHASE_MODES = new Set<ProductPurchaseMode>([
  "direct_buy",
  "live_only",
  "both",
]);

export const VALID_PRODUCT_STATUSES = new Set<ProductStatus>([
  "active",
  "draft",
  "inactive",
]);

export const VALID_CUSTOM_OPTION_TYPES = new Set<CustomOptionType>([
  "custom_name",
  "instructions",
  "text",
]);

export const ALLOWED_IMAGE_POSITIONS = new Set([
  "object-center",
  "object-top",
  "object-bottom",
  "object-left",
  "object-right",
]);

export const MAX_PRICE_SEN = 100_000_000; // RM 1,000,000.00 safety ceiling
export const MAX_STOCK_QUANTITY = 1_000_000;
export const MAX_CUSTOM_OPTION_LENGTH = 500;
export const DEFAULT_LOW_STOCK_THRESHOLD = 5;
export const DEFAULT_LEGACY_TIMESTAMP = "2026-11-26T00:00:00.000Z";

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SKU_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,63}$/;

export function isSafeProductAssetUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !/[\r\n\0]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function normalizeSku(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 64);
}

export function buildLegacySkuFromId(id: string): string {
  const cleaned = normalizeSku(id);
  const prefixed = cleaned.startsWith("BYL-") ? cleaned : `BYL-${cleaned || "ITEM"}`;
  return prefixed.slice(0, 64);
}

/**
 * Parses a MYR decimal string (e.g. "10.90", "RM 10.90", "10", "-2.50") into exact
 * integer sen without floating-point arithmetic.
 * Returns null for empty input, or { ok: false } for invalid syntax.
 */
export function parseMyrStringToSen(
  raw: string,
  options?: { allowNegative?: boolean; allowZero?: boolean }
): { ok: true; value: number | null } | { ok: false; error: string } {
  const cleaned = raw.trim().replace(/^RM\s*/i, "").replace(/,/g, "").trim();
  if (cleaned === "") {
    return { ok: true, value: null };
  }

  const allowNegative = Boolean(options?.allowNegative);
  const allowZero = Boolean(options?.allowZero);
  const pattern = allowNegative
    ? /^([+-])?(\d+)(?:\.(\d{1,2}))?$/
    : /^(\+)?(\d+)(?:\.(\d{1,2}))?$/;

  const match = cleaned.match(pattern);
  if (!match) {
    return {
      ok: false,
      error: "Enter a valid MYR amount with up to 2 decimal places (for example, 10.90).",
    };
  }

  const sign = match[1] === "-" ? -1 : 1;
  const ringgitStr = match[2];
  const senStr = (match[3] ?? "").padEnd(2, "0");

  if (ringgitStr.length > 8) {
    return { ok: false, error: "MYR amount exceeds the maximum allowed limit." };
  }

  const ringgit = Number.parseInt(ringgitStr, 10);
  const sen = Number.parseInt(senStr, 10);
  const totalSen = sign * (ringgit * 100 + sen);

  if (!Number.isSafeInteger(totalSen) || Math.abs(totalSen) > MAX_PRICE_SEN) {
    return { ok: false, error: "MYR amount exceeds the maximum allowed limit." };
  }

  if (!allowNegative && totalSen < 0) {
    return { ok: false, error: "Price cannot be negative." };
  }

  if (!allowZero && totalSen === 0) {
    return { ok: false, error: "Price must be greater than RM 0.00." };
  }

  return { ok: true, value: totalSen };
}

/**
 * Formats integer sen into MYR string using pure integer math (e.g. 1090 -> "RM 10.90").
 */
export function formatSenToMyr(
  sen: number,
  options?: { prefix?: string; signed?: boolean }
): string {
  if (!Number.isSafeInteger(sen)) {
    throw new Error(`Expected integer sen value, received: ${String(sen)}`);
  }
  const prefix = options?.prefix ?? "RM ";
  const isNeg = sen < 0;
  const abs = Math.abs(sen);
  const ringgit = Math.trunc(abs / 100);
  const remainder = String(abs % 100).padStart(2, "0");
  const formattedRinggit = ringgit.toLocaleString("en-MY");
  if (isNeg) {
    return `-${prefix}${formattedRinggit}.${remainder}`;
  }
  if (options?.signed && sen > 0) {
    return `+${prefix}${formattedRinggit}.${remainder}`;
  }
  return `${prefix}${formattedRinggit}.${remainder}`;
}

/**
 * Converts integer sen to plain editable decimal string without currency prefix (e.g. 1090 -> "10.90").
 */
export function formatSenToDecimalInput(sen: number | null | undefined): string {
  if (sen === null || sen === undefined || !Number.isSafeInteger(sen)) {
    return "";
  }
  const isNeg = sen < 0;
  const abs = Math.abs(sen);
  const ringgit = Math.trunc(abs / 100);
  const remainder = String(abs % 100).padStart(2, "0");
  return `${isNeg ? "-" : ""}${ringgit}.${remainder}`;
}

/**
 * Computes effective integer sen price after applying an optional variant adjustment.
 * Returns null if base price is unset or resulting price is non-positive.
 */
export function computeEffectivePriceSen(
  basePriceSen: number | null,
  variantAdjustmentSen = 0
): number | null {
  if (basePriceSen === null) return null;
  if (!Number.isSafeInteger(basePriceSen) || !Number.isSafeInteger(variantAdjustmentSen)) {
    return null;
  }
  const effective = basePriceSen + variantAdjustmentSen;
  if (!Number.isSafeInteger(effective) || effective <= 0 || effective > MAX_PRICE_SEN) {
    return null;
  }
  return effective;
}

export function computeEffectiveCompareAtPriceSen(
  compareAtPriceSen: number | null,
  effectivePriceSen: number | null,
  variantAdjustmentSen = 0
): number | null {
  if (compareAtPriceSen === null || effectivePriceSen === null) return null;
  if (!Number.isSafeInteger(compareAtPriceSen) || !Number.isSafeInteger(variantAdjustmentSen)) {
    return null;
  }
  const adjusted = compareAtPriceSen + variantAdjustmentSen;
  if (!Number.isSafeInteger(adjusted) || adjusted <= effectivePriceSen) {
    return null;
  }
  return adjusted;
}

export type StockDisplayState =
  | "live_only"
  | "inactive"
  | "price_unset"
  | "out_of_stock"
  | "low_stock"
  | "in_stock";

export interface ProductAvailabilitySummary {
  state: StockDisplayState;
  websitePurchasable: boolean;
  tiktokLiveAvailable: boolean;
  effectivePriceSen: number | null;
  effectiveCompareAtPriceSen: number | null;
  effectiveStockQuantity: number;
  effectiveSku: string;
  isLowStock: boolean;
}

export function getActiveVariants(product: StructuredProduct): ProductVariant[] {
  return product.variants.filter((v) => v.active);
}

export function evaluateProductAvailability(
  product: StructuredProduct,
  selectedVariant?: ProductVariant | null
): ProductAvailabilitySummary {
  const activeVariants = getActiveVariants(product);
  const variant =
    selectedVariant && selectedVariant.active
      ? selectedVariant
      : activeVariants.length > 0
        ? activeVariants[0]
        : null;

  const adjustment = variant ? variant.priceAdjustmentSen : 0;
  const effectivePriceSen = computeEffectivePriceSen(product.priceSen, adjustment);
  const effectiveCompareAtPriceSen = computeEffectiveCompareAtPriceSen(
    product.compareAtPriceSen,
    effectivePriceSen,
    adjustment
  );
  const effectiveStockQuantity = variant ? variant.stockQuantity : product.stockQuantity;
  const effectiveSku = variant ? variant.sku : product.sku;
  const tiktokLiveAvailable =
    product.status === "active" &&
    (product.purchaseMode === "live_only" || product.purchaseMode === "both");

  if (product.status !== "active") {
    return {
      state: "inactive",
      websitePurchasable: false,
      tiktokLiveAvailable: false,
      effectivePriceSen,
      effectiveCompareAtPriceSen,
      effectiveStockQuantity,
      effectiveSku,
      isLowStock: false,
    };
  }

  if (product.purchaseMode === "live_only") {
    return {
      state: "live_only",
      websitePurchasable: false,
      tiktokLiveAvailable: true,
      effectivePriceSen,
      effectiveCompareAtPriceSen,
      effectiveStockQuantity,
      effectiveSku,
      isLowStock: false,
    };
  }

  if (effectivePriceSen === null) {
    return {
      state: "price_unset",
      websitePurchasable: false,
      tiktokLiveAvailable,
      effectivePriceSen: null,
      effectiveCompareAtPriceSen: null,
      effectiveStockQuantity,
      effectiveSku,
      isLowStock:
        effectiveStockQuantity > 0 && effectiveStockQuantity <= product.lowStockThreshold,
    };
  }

  if (effectiveStockQuantity <= 0) {
    return {
      state: "out_of_stock",
      websitePurchasable: false,
      tiktokLiveAvailable,
      effectivePriceSen,
      effectiveCompareAtPriceSen,
      effectiveStockQuantity: 0,
      effectiveSku,
      isLowStock: false,
    };
  }

  const isLowStock = effectiveStockQuantity <= product.lowStockThreshold;
  return {
    state: isLowStock ? "low_stock" : "in_stock",
    websitePurchasable: true,
    tiktokLiveAvailable,
    effectivePriceSen,
    effectiveCompareAtPriceSen,
    effectiveStockQuantity,
    effectiveSku,
    isLowStock,
  };
}

/**
 * Computes total stock across active variants (if any) or base stock for admin overview.
 */
export function getProductTotalStock(product: StructuredProduct): number {
  const activeVariants = getActiveVariants(product);
  if (activeVariants.length > 0) {
    return activeVariants.reduce((sum, v) => sum + v.stockQuantity, 0);
  }
  return product.stockQuantity;
}

export function isProductLowStockForAdmin(product: StructuredProduct): boolean {
  if (product.purchaseMode === "live_only" || product.status !== "active") {
    return false;
  }
  const activeVariants = getActiveVariants(product);
  if (activeVariants.length > 0) {
    return activeVariants.some(
      (v) => v.stockQuantity > 0 && v.stockQuantity <= product.lowStockThreshold
    );
  }
  return product.stockQuantity > 0 && product.stockQuantity <= product.lowStockThreshold;
}

export function isProductOutOfStockForAdmin(product: StructuredProduct): boolean {
  if (product.purchaseMode === "live_only" || product.status !== "active") {
    return false;
  }
  return getProductTotalStock(product) <= 0;
}

/**
 * Safely migrates a legacy ProductItem record into a full StructuredProduct without
 * inventing prices or inventory counts.
 */
export function migrateLegacyProduct(seed: LegacyProductSeed): StructuredProduct {
  const slug = seed.slug ? normalizeSlug(seed.slug) : normalizeSlug(seed.id);
  const sku = seed.sku ? normalizeSku(seed.sku) : buildLegacySkuFromId(seed.id);
  const primaryImage: ProductImage = {
    url: seed.image,
    altMs: seed.imageAlt.ms,
    altEn: seed.imageAlt.en,
    width: seed.imageWidth || 1200,
    height: seed.imageHeight || 896,
    ...(seed.imagePosition ? { position: seed.imagePosition } : {}),
  };
  const images =
    Array.isArray(seed.images) && seed.images.length > 0
      ? seed.images
      : [primaryImage];
  const firstImg = images[0] ?? primaryImage;

  return {
    id: seed.id,
    slug: slug || seed.id,
    sku,
    nameMs: seed.name.ms,
    nameEn: seed.name.en,
    descriptionMs: seed.summary.ms,
    descriptionEn: seed.summary.en,
    priceSen: seed.priceSen ?? null,
    compareAtPriceSen: seed.compareAtPriceSen ?? null,
    stockQuantity: seed.stockQuantity ?? 0,
    lowStockThreshold: seed.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD,
    purchaseMode: seed.purchaseMode ?? "live_only",
    status: seed.status ?? "active",
    categoryId: seed.category,
    subcategoryId: seed.subcategoryId ?? null,
    images,
    variants: seed.variants ?? [],
    customOptions: seed.customOptions ?? [],
    featured: Boolean(seed.featured),
    newArrival: Boolean(seed.newArrival),
    bestSeller: Boolean(seed.bestSeller),
    popularityScore: seed.popularityScore ?? 0,
    archivedAt: seed.archivedAt ?? null,
    createdAt: seed.createdAt ?? DEFAULT_LEGACY_TIMESTAMP,
    updatedAt: seed.updatedAt ?? DEFAULT_LEGACY_TIMESTAMP,

    category: seed.category,
    ...(seed.launchTag ? { launchTag: { ...seed.launchTag } } : {}),
    name: { ms: seed.name.ms, en: seed.name.en },
    price: { ...seed.price },
    unit: { ...seed.unit },
    image: firstImg.url,
    imageWidth: firstImg.width,
    imageHeight: firstImg.height,
    ...(firstImg.position ? { imagePosition: firstImg.position } : {}),
    imageAlt: { ms: firstImg.altMs, en: firstImg.altEn },
    summary: { ms: seed.summary.ms, en: seed.summary.en },
    details: {
      ms: [...seed.details.ms],
      en: [...seed.details.en],
    },
    specs: {
      material: { ...seed.specs.material },
      minimumOrder: { ...seed.specs.minimumOrder },
      suitableFor: { ...seed.specs.suitableFor },
    },
  };
}

/**
 * Keeps structured fields (`nameMs`/`nameEn`, `descriptionMs`/`descriptionEn`, `categoryId`, `images[0]`)
 * and legacy compatibility fields (`name`, `summary`, `category`, `image`, `imageAlt`) in lockstep.
 */
export function syncProductAliases(product: StructuredProduct): StructuredProduct {
  const firstImg = product.images[0] ?? {
    url: product.image,
    altMs: product.imageAlt.ms,
    altEn: product.imageAlt.en,
    width: product.imageWidth || 1200,
    height: product.imageHeight || 896,
    ...(product.imagePosition ? { position: product.imagePosition } : {}),
  };

  return {
    ...product,
    category: product.categoryId,
    name: { ms: product.nameMs, en: product.nameEn },
    summary: { ms: product.descriptionMs, en: product.descriptionEn },
    image: firstImg.url,
    imageWidth: firstImg.width,
    imageHeight: firstImg.height,
    ...(firstImg.position ? { imagePosition: firstImg.position } : {}),
    imageAlt: { ms: firstImg.altMs, en: firstImg.altEn },
  };
}

export interface CustomOptionValidationResult {
  ok: boolean;
  sanitized: Record<string, string>;
  errors: Record<string, { ms: string; en: string }>;
}

/**
 * Validates customer-provided values for a product's customOptions (usable both server-side and client-side).
 */
export function validateCustomOptionValues(
  options: ProductCustomOption[],
  submitted: Record<string, unknown>
): CustomOptionValidationResult {
  const sanitized: Record<string, string> = {};
  const errors: Record<string, { ms: string; en: string }> = {};

  for (const opt of options) {
    const raw = submitted[opt.optionId];
    const value =
      typeof raw === "string"
        ? raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim()
        : "";

    if (opt.required && value.length === 0) {
      errors[opt.optionId] = {
        ms: `Sila isi ${opt.labelMs || opt.labelEn}.`,
        en: `Please enter ${opt.labelEn || opt.labelMs}.`,
      };
      continue;
    }

    if (value.length > opt.maxLength) {
      errors[opt.optionId] = {
        ms: `${opt.labelMs || opt.labelEn} mesti tidak melebihi ${opt.maxLength} aksara.`,
        en: `${opt.labelEn || opt.labelMs} must be ${opt.maxLength} characters or fewer.`,
      };
      continue;
    }

    sanitized[opt.optionId] = value;
  }

  return {
    ok: Object.keys(errors).length === 0,
    sanitized,
    errors,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\u0000/g, "").trim().slice(0, maxLen);
}

function parseOptionalIntSen(
  raw: unknown,
  fieldLabel: string,
  opts?: { allowZero?: boolean; allowNegative?: boolean }
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, value: null };
  }
  if (typeof raw !== "number" || !Number.isFinite(raw) || !Number.isInteger(raw)) {
    return {
      ok: false,
      error: `${fieldLabel} must be stored as an integer sen value.`,
    };
  }
  if (!opts?.allowNegative && raw < 0) {
    return { ok: false, error: `${fieldLabel} cannot be negative.` };
  }
  if (!opts?.allowZero && raw === 0) {
    return { ok: false, error: `${fieldLabel} must be greater than RM 0.00.` };
  }
  if (Math.abs(raw) > MAX_PRICE_SEN) {
    return { ok: false, error: `${fieldLabel} exceeds the allowed price limit.` };
  }
  return { ok: true, value: raw };
}

function parseNonNegativeInt(
  raw: unknown,
  fallback: number,
  fieldLabel: string,
  maxValue: number
): { ok: true; value: number } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, value: fallback };
  }
  if (typeof raw !== "number" || !Number.isFinite(raw) || !Number.isInteger(raw)) {
    return { ok: false, error: `${fieldLabel} must be a whole number.` };
  }
  if (raw < 0) {
    return { ok: false, error: `${fieldLabel} cannot be negative.` };
  }
  if (raw > maxValue) {
    return { ok: false, error: `${fieldLabel} cannot exceed ${maxValue}.` };
  }
  return { ok: true, value: raw };
}

function readBilingualField(
  structuredMs: unknown,
  structuredEn: unknown,
  legacyObj: unknown,
  fallback: BilingualText,
  maxLen: number
): BilingualText {
  const legacyRec = isRecord(legacyObj) ? legacyObj : {};
  const legacyMs = cleanText(legacyRec.ms, maxLen);
  const legacyEn = cleanText(legacyRec.en, maxLen);
  const rawMs = cleanText(structuredMs, maxLen);
  const rawEn = cleanText(structuredEn, maxLen);

  // Prefer legacy bilingual pair if updated by existing Admin UI fields, falling back to structured fields
  const resolvedMs = legacyMs || rawMs || legacyEn || rawEn || fallback.ms;
  const resolvedEn = legacyEn || rawEn || legacyMs || rawMs || fallback.en;
  return { ms: resolvedMs, en: resolvedEn };
}

function cleanStringArray(val: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === "string")
    .map((s) => s.replace(/\u0000/g, "").trim().slice(0, maxLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
}

/**
 * Validates and normalizes an entire structured product catalog strictly on the server.
 * Enforces unique slugs, unique SKUs across products and variants, integer MYR sen pricing,
 * non-negative stock, valid purchase modes, statuses, variants, and custom options.
 */
export function validateStructuredProductCatalog(
  rawProducts: unknown,
  fallbackSeeds: StructuredProduct[]
): { ok: true; products: StructuredProduct[] } | { ok: false; error: string } {
  if (!Array.isArray(rawProducts)) {
    return { ok: false, error: "Products payload must be an array." };
  }
  if (rawProducts.length > 80) {
    return { ok: false, error: "Maximum 80 products are allowed." };
  }

  const seenIds = new Set<string>();
  const seenSlugs = new Map<string, string>();
  const seenSkus = new Map<string, string>();
  const validated: StructuredProduct[] = [];
  const nowIso = new Date().toISOString();

  for (let i = 0; i < rawProducts.length; i += 1) {
    const raw = rawProducts[i];
    if (!isRecord(raw)) {
      return { ok: false, error: `Product #${i + 1} must be an object.` };
    }

    const seed = fallbackSeeds[i] ?? fallbackSeeds[0];
    const label = `Product #${i + 1}`;

    // ID
    const rawId = cleanText(raw.id, 64);
    const id =
      rawId
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .replace(/^-+|-+$/g, "") || `product-${i + 1}`;
    if (seenIds.has(id)) {
      return {
        ok: false,
        error: `Duplicate product ID "${id}" at ${label}.`,
      };
    }
    seenIds.add(id);

    // Category & Subcategory (slug-validated to support both built-in and admin-created categories)
    const rawCat = raw.categoryId ?? raw.category;
    let categoryId: ProductCategory = seed?.categoryId ?? "charms";
    if (rawCat !== undefined) {
      const cleanedCat = typeof rawCat === "string" ? rawCat.trim().toLowerCase() : "";
      if (!cleanedCat || cleanedCat.length > 64 || !CATEGORY_SLUG_PATTERN.test(cleanedCat)) {
        return { ok: false, error: `Invalid category for ${label}.` };
      }
      categoryId = cleanedCat;
    }

    let subcategoryId: string | null = null;
    if (raw.subcategoryId !== undefined && raw.subcategoryId !== null && raw.subcategoryId !== "") {
      const cleanedSub =
        typeof raw.subcategoryId === "string" ? raw.subcategoryId.trim().toLowerCase() : "";
      if (!cleanedSub || cleanedSub.length > 64 || !CATEGORY_SLUG_PATTERN.test(cleanedSub)) {
        return { ok: false, error: `Invalid subcategory for ${label}.` };
      }
      subcategoryId = cleanedSub;
    }

    // Purchase mode
    let purchaseMode: ProductPurchaseMode = "live_only";
    if (raw.purchaseMode !== undefined) {
      if (
        typeof raw.purchaseMode !== "string" ||
        !VALID_PURCHASE_MODES.has(raw.purchaseMode as ProductPurchaseMode)
      ) {
        return {
          ok: false,
          error: `Invalid purchase mode "${String(raw.purchaseMode)}" for ${label}. Must be direct_buy, live_only, or both.`,
        };
      }
      purchaseMode = raw.purchaseMode as ProductPurchaseMode;
    }

    // Status
    let status: ProductStatus = "active";
    if (raw.status !== undefined) {
      if (
        typeof raw.status !== "string" ||
        !VALID_PRODUCT_STATUSES.has(raw.status as ProductStatus)
      ) {
        return {
          ok: false,
          error: `Invalid status "${String(raw.status)}" for ${label}. Must be active, draft, or inactive.`,
        };
      }
      status = raw.status as ProductStatus;
    }

    // Name & Description
    const namePair = readBilingualField(
      raw.nameMs,
      raw.nameEn,
      raw.name,
      seed?.name ?? { ms: "Produk Baharu", en: "New Product" },
      180
    );
    const descPair = readBilingualField(
      raw.descriptionMs,
      raw.descriptionEn,
      raw.summary,
      seed?.summary ?? { ms: "Maklumat produk Bylianiesa.", en: "Bylianiesa product details." },
      2000
    );

    // Slug (unique, URL-safe)
    const rawSlugInput =
      typeof raw.slug === "string" && raw.slug.trim() !== ""
        ? raw.slug.trim().toLowerCase()
        : normalizeSlug(id);
    if (!SLUG_PATTERN.test(rawSlugInput) || rawSlugInput.length > 80) {
      return {
        ok: false,
        error: `Invalid slug "${rawSlugInput}" for "${namePair.en}". Use lowercase letters, numbers, and hyphens only.`,
      };
    }
    if (seenSlugs.has(rawSlugInput)) {
      return {
        ok: false,
        error: `Duplicate slug "${rawSlugInput}" used by "${namePair.en}" and "${seenSlugs.get(rawSlugInput)}". Slugs must be unique.`,
      };
    }
    seenSlugs.set(rawSlugInput, namePair.en);

    // SKU (unique across all products AND variants)
    const rawSkuInput =
      typeof raw.sku === "string" && raw.sku.trim() !== ""
        ? raw.sku.trim().toUpperCase()
        : buildLegacySkuFromId(id);
    if (!SKU_PATTERN.test(rawSkuInput)) {
      return {
        ok: false,
        error: `Invalid SKU "${rawSkuInput}" for "${namePair.en}". Use 2 to 64 uppercase letters, numbers, hyphens, or underscores.`,
      };
    }
    const skuKey = rawSkuInput.toLowerCase();
    if (seenSkus.has(skuKey)) {
      return {
        ok: false,
        error: `Duplicate SKU "${rawSkuInput}" used by "${namePair.en}" and "${seenSkus.get(skuKey)}". SKUs must be unique.`,
      };
    }
    seenSkus.set(skuKey, namePair.en);

    // Pricing (integer sen)
    const priceCheck = parseOptionalIntSen(raw.priceSen, `Price for "${namePair.en}"`);
    if (!priceCheck.ok) return priceCheck;
    const priceSen = priceCheck.value;

    const compareCheck = parseOptionalIntSen(
      raw.compareAtPriceSen,
      `Compare-at price for "${namePair.en}"`
    );
    if (!compareCheck.ok) return compareCheck;
    const compareAtPriceSen = compareCheck.value;

    if (compareAtPriceSen !== null) {
      if (priceSen === null) {
        return {
          ok: false,
          error: `Set a regular MYR price for "${namePair.en}" before setting a compare-at price.`,
        };
      }
      if (compareAtPriceSen <= priceSen) {
        return {
          ok: false,
          error: `Compare-at price for "${namePair.en}" must be higher than the regular MYR price.`,
        };
      }
    }

    // Inventory
    const stockCheck = parseNonNegativeInt(
      raw.stockQuantity,
      0,
      `Stock quantity for "${namePair.en}"`,
      MAX_STOCK_QUANTITY
    );
    if (!stockCheck.ok) return stockCheck;
    const stockQuantity = stockCheck.value;

    const thresholdCheck = parseNonNegativeInt(
      raw.lowStockThreshold,
      DEFAULT_LOW_STOCK_THRESHOLD,
      `Low stock threshold for "${namePair.en}"`,
      MAX_STOCK_QUANTITY
    );
    if (!thresholdCheck.ok) return thresholdCheck;
    const lowStockThreshold = thresholdCheck.value;

    // Images (preserve single primary image + optional multi-image array)
    const primaryUrlCandidate =
      typeof raw.image === "string" && raw.image.trim() !== ""
        ? raw.image.trim()
        : Array.isArray(raw.images) &&
            raw.images.length > 0 &&
            isRecord(raw.images[0]) &&
            typeof raw.images[0].url === "string"
          ? raw.images[0].url.trim()
          : seed?.image ?? "/images/products/charms-pack.jpg";

    if (!isSafeProductAssetUrl(primaryUrlCandidate)) {
      return {
        ok: false,
        error: `Invalid primary image URL for "${namePair.en}". Use a /... path or a valid https:// URL.`,
      };
    }

    const primaryWidth =
      typeof raw.imageWidth === "number" &&
      Number.isFinite(raw.imageWidth) &&
      raw.imageWidth >= 100 &&
      raw.imageWidth <= 4096
        ? Math.round(raw.imageWidth)
        : 1200;
    const primaryHeight =
      typeof raw.imageHeight === "number" &&
      Number.isFinite(raw.imageHeight) &&
      raw.imageHeight >= 100 &&
      raw.imageHeight <= 4096
        ? Math.round(raw.imageHeight)
        : 896;
    const primaryPosition =
      typeof raw.imagePosition === "string" && ALLOWED_IMAGE_POSITIONS.has(raw.imagePosition)
        ? raw.imagePosition
        : undefined;
    const primaryAlt = readBilingualField(
      undefined,
      undefined,
      raw.imageAlt,
      seed?.imageAlt ?? { ms: namePair.ms, en: namePair.en },
      400
    );

    const images: ProductImage[] = [];
    if (Array.isArray(raw.images) && raw.images.length > 0) {
      const sliced = raw.images.slice(0, 8);
      for (let imgIdx = 0; imgIdx < sliced.length; imgIdx += 1) {
        const rawImg = sliced[imgIdx];
        if (!isRecord(rawImg) || typeof rawImg.url !== "string") {
          return {
            ok: false,
            error: `Invalid image entry #${imgIdx + 1} for "${namePair.en}".`,
          };
        }
        const imgUrl = imgIdx === 0 && typeof raw.image === "string" && raw.image.trim()
          ? raw.image.trim()
          : rawImg.url.trim();
        if (!isSafeProductAssetUrl(imgUrl)) {
          return {
            ok: false,
            error: `Invalid image URL #${imgIdx + 1} for "${namePair.en}". Use a /... path or a valid https:// URL.`,
          };
        }
        const imgWidth =
          typeof rawImg.width === "number" &&
          Number.isFinite(rawImg.width) &&
          rawImg.width >= 100 &&
          rawImg.width <= 4096
            ? Math.round(rawImg.width)
            : primaryWidth;
        const imgHeight =
          typeof rawImg.height === "number" &&
          Number.isFinite(rawImg.height) &&
          rawImg.height >= 100 &&
          rawImg.height <= 4096
            ? Math.round(rawImg.height)
            : primaryHeight;
        const imgPos =
          imgIdx === 0 && primaryPosition
            ? primaryPosition
            : typeof rawImg.position === "string" && ALLOWED_IMAGE_POSITIONS.has(rawImg.position)
              ? rawImg.position
              : undefined;
        const altMs =
          imgIdx === 0 && isRecord(raw.imageAlt) && cleanText(raw.imageAlt.ms, 400)
            ? cleanText(raw.imageAlt.ms, 400)
            : cleanText(rawImg.altMs, 400) || cleanText(rawImg.altEn, 400) || primaryAlt.ms;
        const altEn =
          imgIdx === 0 && isRecord(raw.imageAlt) && cleanText(raw.imageAlt.en, 400)
            ? cleanText(raw.imageAlt.en, 400)
            : cleanText(rawImg.altEn, 400) || cleanText(rawImg.altMs, 400) || primaryAlt.en;

        images.push({
          url: imgUrl,
          altMs,
          altEn,
          width: imgWidth,
          height: imgHeight,
          ...(imgPos ? { position: imgPos } : {}),
        });
      }
    } else {
      images.push({
        url: primaryUrlCandidate,
        altMs: primaryAlt.ms,
        altEn: primaryAlt.en,
        width: primaryWidth,
        height: primaryHeight,
        ...(primaryPosition ? { position: primaryPosition } : {}),
      });
    }

    // Variants (optional)
    const variants: ProductVariant[] = [];
    if (raw.variants !== undefined) {
      if (!Array.isArray(raw.variants)) {
        return { ok: false, error: `Variants for "${namePair.en}" must be an array.` };
      }
      if (raw.variants.length > 40) {
        return {
          ok: false,
          error: `Maximum 40 variants are allowed for "${namePair.en}".`,
        };
      }
      const seenVariantIds = new Set<string>();
      for (let vIdx = 0; vIdx < raw.variants.length; vIdx += 1) {
        const rawVar = raw.variants[vIdx];
        if (!isRecord(rawVar)) {
          return {
            ok: false,
            error: `Variant #${vIdx + 1} for "${namePair.en}" must be an object.`,
          };
        }

        const vNameEn = cleanText(rawVar.variantNameEn, 120);
        const vNameMs = cleanText(rawVar.variantNameMs, 120);
        const resolvedVEn = vNameEn || vNameMs;
        const resolvedVMs = vNameMs || vNameEn;
        if (!resolvedVEn) {
          return {
            ok: false,
            error: `Variant #${vIdx + 1} for "${namePair.en}" requires a variant name.`,
          };
        }

        const rawVarId = cleanText(rawVar.variantId, 64);
        const variantId =
          rawVarId
            .toLowerCase()
            .replace(/[^a-z0-9-_]+/g, "-")
            .replace(/^-+|-+$/g, "") || `${id}-v${vIdx + 1}`;
        if (seenVariantIds.has(variantId)) {
          return {
            ok: false,
            error: `Duplicate variant ID "${variantId}" in "${namePair.en}".`,
          };
        }
        seenVariantIds.add(variantId);

        const rawVarSku = cleanText(rawVar.sku, 64).toUpperCase();
        if (!rawVarSku || !SKU_PATTERN.test(rawVarSku)) {
          return {
            ok: false,
            error: `Invalid SKU "${rawVarSku}" on variant "${resolvedVEn}" of "${namePair.en}". Use 2 to 64 uppercase letters, numbers, hyphens, or underscores.`,
          };
        }
        const varSkuKey = rawVarSku.toLowerCase();
        if (seenSkus.has(varSkuKey)) {
          return {
            ok: false,
            error: `Duplicate SKU "${rawVarSku}" on variant "${resolvedVEn}" (already used by "${seenSkus.get(varSkuKey)}"). SKUs must be unique.`,
          };
        }
        seenSkus.set(varSkuKey, `${namePair.en} / ${resolvedVEn}`);

        const adjCheck = parseOptionalIntSen(
          rawVar.priceAdjustmentSen ?? 0,
          `Price adjustment for variant "${resolvedVEn}"`,
          { allowZero: true, allowNegative: true }
        );
        if (!adjCheck.ok) return adjCheck;
        const priceAdjustmentSen = adjCheck.value ?? 0;

        if (priceSen !== null && priceSen + priceAdjustmentSen <= 0) {
          return {
            ok: false,
            error: `Variant "${resolvedVEn}" price adjustment results in a non-positive price for "${namePair.en}".`,
          };
        }

        const varStockCheck = parseNonNegativeInt(
          rawVar.stockQuantity,
          0,
          `Stock quantity for variant "${resolvedVEn}"`,
          MAX_STOCK_QUANTITY
        );
        if (!varStockCheck.ok) return varStockCheck;

        const sizeLabel = cleanText(rawVar.sizeLabel, 60) || null;
        const colorLabel = cleanText(rawVar.colorLabel, 60) || null;
        const rawColorHex = cleanText(rawVar.colorHex, 16);
        let colorHex: string | null = null;
        if (rawColorHex) {
          if (!COLOR_HEX_PATTERN.test(rawColorHex)) {
            return {
              ok: false,
              error: `Invalid colour hex "${rawColorHex}" on variant "${resolvedVEn}" of "${namePair.en}". Use #RRGGBB format.`,
            };
          }
          colorHex = rawColorHex.toUpperCase();
        }

        variants.push({
          variantId,
          variantNameMs: resolvedVMs,
          variantNameEn: resolvedVEn,
          sku: rawVarSku,
          priceAdjustmentSen,
          stockQuantity: varStockCheck.value,
          ...(sizeLabel ? { sizeLabel } : { sizeLabel: null }),
          ...(colorLabel ? { colorLabel } : { colorLabel: null }),
          ...(colorHex ? { colorHex } : { colorHex: null }),
          active: rawVar.active !== false,
        });
      }
    }

    // Custom options (optional)
    const customOptions: ProductCustomOption[] = [];
    if (raw.customOptions !== undefined) {
      if (!Array.isArray(raw.customOptions)) {
        return {
          ok: false,
          error: `Custom options for "${namePair.en}" must be an array.`,
        };
      }
      if (raw.customOptions.length > 10) {
        return {
          ok: false,
          error: `Maximum 10 custom options are allowed for "${namePair.en}".`,
        };
      }
      const seenOptionIds = new Set<string>();
      for (let oIdx = 0; oIdx < raw.customOptions.length; oIdx += 1) {
        const rawOpt = raw.customOptions[oIdx];
        if (!isRecord(rawOpt)) {
          return {
            ok: false,
            error: `Custom option #${oIdx + 1} for "${namePair.en}" must be an object.`,
          };
        }
        const optType: CustomOptionType =
          typeof rawOpt.type === "string" &&
          VALID_CUSTOM_OPTION_TYPES.has(rawOpt.type as CustomOptionType)
            ? (rawOpt.type as CustomOptionType)
            : "text";

        const labelEn = cleanText(rawOpt.labelEn, 120);
        const labelMs = cleanText(rawOpt.labelMs, 120);
        const resolvedLabelEn = labelEn || labelMs;
        const resolvedLabelMs = labelMs || labelEn;
        if (!resolvedLabelEn) {
          return {
            ok: false,
            error: `Custom option #${oIdx + 1} for "${namePair.en}" requires a label.`,
          };
        }

        const rawOptId = cleanText(rawOpt.optionId, 64);
        const optionId =
          rawOptId
            .toLowerCase()
            .replace(/[^a-z0-9-_]+/g, "-")
            .replace(/^-+|-+$/g, "") || `${id}-opt-${oIdx + 1}`;
        if (seenOptionIds.has(optionId)) {
          return {
            ok: false,
            error: `Duplicate custom option ID "${optionId}" in "${namePair.en}".`,
          };
        }
        seenOptionIds.add(optionId);

        const maxLenCheck = parseNonNegativeInt(
          rawOpt.maxLength,
          60,
          `Max length for custom option "${resolvedLabelEn}"`,
          MAX_CUSTOM_OPTION_LENGTH
        );
        if (!maxLenCheck.ok) return maxLenCheck;
        if (maxLenCheck.value < 1) {
          return {
            ok: false,
            error: `Max length for custom option "${resolvedLabelEn}" must be at least 1 character.`,
          };
        }

        const phEn = cleanText(rawOpt.placeholderEn, 180);
        const phMs = cleanText(rawOpt.placeholderMs, 180);

        customOptions.push({
          optionId,
          type: optType,
          labelMs: resolvedLabelMs,
          labelEn: resolvedLabelEn,
          placeholderMs: phMs || phEn,
          placeholderEn: phEn || phMs,
          maxLength: maxLenCheck.value,
          required: Boolean(rawOpt.required),
        });
      }
    }

    // Editorial fields preserved
    let launchTag: BilingualText | undefined;
    if (isRecord(raw.launchTag)) {
      const msTag = cleanText(raw.launchTag.ms, 80);
      const enTag = cleanText(raw.launchTag.en, 80);
      if (msTag || enTag) {
        launchTag = { ms: msTag || enTag, en: enTag || msTag };
      }
    }

    const priceDisplay = readBilingualField(
      undefined,
      undefined,
      raw.price,
      seed?.price ?? { ms: "Hubungi Studio untuk Harga", en: "Contact Studio for Price" },
      120
    );
    const unitPair = readBilingualField(
      undefined,
      undefined,
      raw.unit,
      seed?.unit ?? {
        ms: "Tempahan melalui studio",
        en: "Available by studio inquiry",
      },
      160
    );

    const rawDetails = isRecord(raw.details) ? raw.details : {};
    const detailsEn = cleanStringArray(rawDetails.en, 10, 400);
    const detailsMs = cleanStringArray(rawDetails.ms, 10, 400);
    const details =
      detailsEn.length === 0 && detailsMs.length === 0
        ? {
            ms: [...(seed?.details.ms ?? ["Hubungi studio untuk maklumat stok dan pilihan corak"])],
            en: [...(seed?.details.en ?? ["Contact the studio for current stock and design options"])],
          }
        : {
            en: detailsEn.length > 0 ? detailsEn : [...detailsMs],
            ms: detailsMs.length > 0 ? detailsMs : [...detailsEn],
          };

    const rawSpecs = isRecord(raw.specs) ? raw.specs : {};
    const specs: ProductSpecs = {
      material: readBilingualField(
        undefined,
        undefined,
        rawSpecs.material,
        seed?.specs.material ?? { ms: "Resin & aloi logam", en: "Resin & metal alloy" },
        240
      ),
      minimumOrder: readBilingualField(
        undefined,
        undefined,
        rawSpecs.minimumOrder,
        seed?.specs.minimumOrder ?? { ms: "1 unit", en: "1 piece" },
        240
      ),
      suitableFor: readBilingualField(
        undefined,
        undefined,
        rawSpecs.suitableFor,
        seed?.specs.suitableFor ?? { ms: "Kraf DIY & hadiah", en: "DIY craft & gifts" },
        240
      ),
    };

    const createdAt =
      typeof raw.createdAt === "string" && !Number.isNaN(Date.parse(raw.createdAt))
        ? raw.createdAt
        : seed?.createdAt ?? nowIso;
    const updatedAt =
      typeof raw.updatedAt === "string" && !Number.isNaN(Date.parse(raw.updatedAt))
        ? raw.updatedAt
        : nowIso;

    const popularityCheck = parseNonNegativeInt(
      raw.popularityScore,
      0,
      `Popularity score for "${namePair.en}"`,
      100_000_000
    );
    if (!popularityCheck.ok) return popularityCheck;

    const archivedAt =
      typeof raw.archivedAt === "string" && !Number.isNaN(Date.parse(raw.archivedAt))
        ? raw.archivedAt
        : null;

    const parseOptionalParcelMetric = (
      val: unknown,
      min: number,
      max: number,
      precision: number,
      fieldLabel: string
    ): { ok: true; value: number | null } | { ok: false; error: string } => {
      if (val === undefined || val === null || val === "") {
        return { ok: true, value: null };
      }
      const n = Number(val);
      if (!Number.isFinite(n) || n < min || n > max) {
        return {
          ok: false,
          error: `${fieldLabel} for "${namePair.en}" must be between ${min} and ${max}.`,
        };
      }
      const factor = 10 ** precision;
      return { ok: true, value: Math.round(n * factor) / factor };
    };

    const weightCheck = parseOptionalParcelMetric(
      raw.weightKg,
      0.005,
      50,
      3,
      "Weight (kg)"
    );
    if (!weightCheck.ok) return weightCheck;
    const lengthCheck = parseOptionalParcelMetric(
      raw.lengthCm,
      1,
      200,
      2,
      "Length (cm)"
    );
    if (!lengthCheck.ok) return lengthCheck;
    const widthCheck = parseOptionalParcelMetric(
      raw.widthCm,
      1,
      200,
      2,
      "Width (cm)"
    );
    if (!widthCheck.ok) return widthCheck;
    const heightCheck = parseOptionalParcelMetric(
      raw.heightCm,
      0.5,
      200,
      2,
      "Height (cm)"
    );
    if (!heightCheck.ok) return heightCheck;

    const firstImg = images[0];
    validated.push({
      id,
      slug: rawSlugInput,
      sku: rawSkuInput,
      nameMs: namePair.ms,
      nameEn: namePair.en,
      descriptionMs: descPair.ms,
      descriptionEn: descPair.en,
      priceSen,
      compareAtPriceSen,
      stockQuantity,
      lowStockThreshold,
      purchaseMode,
      status,
      categoryId,
      subcategoryId,
      images,
      variants,
      customOptions,
      featured: Boolean(raw.featured),
      newArrival: Boolean(raw.newArrival),
      bestSeller: Boolean(raw.bestSeller),
      popularityScore: popularityCheck.value,
      archivedAt,
      weightKg: weightCheck.value,
      lengthCm: lengthCheck.value,
      widthCm: widthCheck.value,
      heightCm: heightCheck.value,
      createdAt,
      updatedAt,

      category: categoryId,
      ...(launchTag ? { launchTag } : {}),
      name: namePair,
      price: priceDisplay,
      unit: unitPair,
      image: firstImg.url,
      imageWidth: firstImg.width,
      imageHeight: firstImg.height,
      ...(firstImg.position ? { imagePosition: firstImg.position } : {}),
      imageAlt: { ms: firstImg.altMs, en: firstImg.altEn },
      summary: descPair,
      details,
      specs,
    });
  }

  return { ok: true, products: validated };
}

const PRODUCT_TIKTOK_RE = /tiktok/i;

function cleanLegacyProductPhrase(raw: string, fallback: string, lang: "ms" | "en"): string {
  if (!PRODUCT_TIKTOK_RE.test(raw)) return raw;
  if (fallback && !PRODUCT_TIKTOK_RE.test(fallback)) return fallback;
  const cleaned = raw
    .replace(/\s*serta dipilih terus semasa sesi TikTok Live\.?/gi, ".")
    .replace(/\s*Masuk TikTok Live untuk lihat corak semasa dan buat belian\.?/gi, "")
    .replace(/\s*semasa sesi TikTok Live\.?/gi, " di studio Bylianiesa.")
    .replace(/\s*semasa TikTok Live\.?/gi, " melalui kedai dalam talian.")
    .replace(/\s*dalam sesi TikTok Live\.?/gi, " di katalog dalam talian.")
    .replace(/\s*dalam TikTok Live\.?/gi, " di katalog dalam talian.")
    .replace(/\s*di TikTok Live\.?/gi, " di laman web.")
    .replace(/,?\s*picked directly during TikTok Live\.?/gi, ".")
    .replace(/\s*Join TikTok Live to inspect current designs and buy\.?/gi, "")
    .replace(/\s*during TikTok Live sessions?\.?/gi, " through our online store.")
    .replace(/\s*during TikTok Live\.?/gi, " in our online catalog.")
    .replace(/\s*in TikTok Live\.?/gi, " online.")
    .replace(/\s*on TikTok Live\.?/gi, " online.")
    .replace(/TikTok Live/gi, lang === "ms" ? "katalog dalam talian" : "online catalog")
    .replace(/TikTok/gi, "Bylianiesa")
    .replace(/\s{2,}/g, " ")
    .replace(/\.\./g, ".")
    .trim();
  return cleaned || (lang === "ms" ? "Tersedia di kedai dalam talian Bylianiesa." : "Available in the Bylianiesa online store.");
}

/**
 * Strips legacy TikTok Live promotional phrasing from hydrated product records
 * without mutating underlying database rows.
 */
export function sanitizeProductTikTokCopy(
  product: StructuredProduct,
  cleanSeed?: StructuredProduct
): StructuredProduct {
  const descriptionMs = cleanLegacyProductPhrase(
    product.descriptionMs,
    cleanSeed?.descriptionMs ?? "",
    "ms"
  );
  const descriptionEn = cleanLegacyProductPhrase(
    product.descriptionEn,
    cleanSeed?.descriptionEn ?? "",
    "en"
  );
  const priceMs = PRODUCT_TIKTOK_RE.test(product.price.ms)
    ? cleanSeed?.price.ms ?? "Hubungi Studio untuk Harga"
    : product.price.ms;
  const priceEn = PRODUCT_TIKTOK_RE.test(product.price.en)
    ? cleanSeed?.price.en ?? "Contact Studio for Price"
    : product.price.en;
  const unitMs = cleanLegacyProductPhrase(
    product.unit.ms,
    cleanSeed?.unit.ms ?? "Tempahan melalui studio",
    "ms"
  );
  const unitEn = cleanLegacyProductPhrase(
    product.unit.en,
    cleanSeed?.unit.en ?? "Available by studio inquiry",
    "en"
  );

  const detailsMs = product.details.ms.map((line, idx) =>
    cleanLegacyProductPhrase(line, cleanSeed?.details.ms[idx] ?? "", "ms")
  );
  const detailsEn = product.details.en.map((line, idx) =>
    cleanLegacyProductPhrase(line, cleanSeed?.details.en[idx] ?? "", "en")
  );

  const minOrderMs = cleanLegacyProductPhrase(
    product.specs.minimumOrder.ms,
    cleanSeed?.specs.minimumOrder.ms ?? "1 unit",
    "ms"
  );
  const minOrderEn = cleanLegacyProductPhrase(
    product.specs.minimumOrder.en,
    cleanSeed?.specs.minimumOrder.en ?? "1 piece",
    "en"
  );

  return {
    ...product,
    descriptionMs,
    descriptionEn,
    summary: { ms: descriptionMs, en: descriptionEn },
    price: { ms: priceMs, en: priceEn },
    unit: { ms: unitMs, en: unitEn },
    details: { ms: detailsMs, en: detailsEn },
    specs: {
      ...product.specs,
      minimumOrder: { ms: minOrderMs, en: minOrderEn },
    },
  };
}
