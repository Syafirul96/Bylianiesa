import {
  computeEffectiveCompareAtPriceSen,
  computeEffectivePriceSen,
  getActiveVariants,
  validateCustomOptionValues,
  type BilingualText,
  type StructuredProduct,
} from "./productEngine.ts";

export const CART_STORAGE_KEY = "bylianiesa_cart_v1";
export const MAX_CART_LINE_ITEMS = 50;
export const MAX_ITEM_QUANTITY = 99;

/**
 * Only identifiers, selected options, and quantities are persisted in localStorage.
 * Prices, discounts, stock, and totals are never stored or trusted from the client.
 */
export interface StoredCartItem {
  itemKey: string;
  productId: string;
  variantId: string | null;
  customOptions: Record<string, string>;
  quantity: number;
}

export type CartItemIssueCode =
  | "PRODUCT_NOT_FOUND"
  | "PRODUCT_INACTIVE"
  | "LIVE_ONLY_NOT_PURCHASABLE"
  | "PRICE_UNSET"
  | "VARIANT_REQUIRED"
  | "VARIANT_UNAVAILABLE"
  | "CUSTOM_OPTION_INVALID"
  | "INVALID_QUANTITY"
  | "OUT_OF_STOCK"
  | "INSUFFICIENT_STOCK";

export interface CartItemIssue {
  code: CartItemIssueCode;
  messageMs: string;
  messageEn: string;
  maxAvailableStock?: number;
}

export interface ValidatedCartLineItem {
  itemKey: string;
  productId: string;
  slug: string | null;
  sku: string | null;
  nameMs: string;
  nameEn: string;
  variantId: string | null;
  variantNameMs: string | null;
  variantNameEn: string | null;
  customOptions: Record<string, string>;
  customOptionLabels: Array<{
    optionId: string;
    labelMs: string;
    labelEn: string;
    value: string;
  }>;
  image: string | null;
  imageWidth: number;
  imageHeight: number;
  imageAlt: BilingualText;
  quantity: number;
  availableStock: number;
  unitPriceSen: number | null;
  compareAtUnitPriceSen: number | null;
  lineSubtotalSen: number;
  weightKg?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  valid: boolean;
  issues: CartItemIssue[];
}

export interface CartValidationResult {
  valid: boolean;
  items: ValidatedCartLineItem[];
  validItemCount: number;
  totalQuantity: number;
  subtotalSen: number;
  currency: "MYR";
  hasInvalidItems: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeCustomOptionsMap(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {};
  const result: Record<string, string> = {};
  const keys = Object.keys(raw).sort().slice(0, 12);
  for (const key of keys) {
    const cleanKey = key.trim().slice(0, 64);
    const val = raw[key];
    if (!cleanKey || typeof val !== "string") continue;
    const cleanVal = val
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .trim()
      .slice(0, 500);
    if (cleanVal) {
      result[cleanKey] = cleanVal;
    }
  }
  return result;
}

/**
 * Deterministic key combining productId, optional variantId, and sorted custom options
 * so identical selections merge cleanly while distinct custom names stay separate lines.
 */
export function buildCartItemKey(
  productId: string,
  variantId: string | null,
  customOptions: Record<string, string>
): string {
  const cleanOptions = sanitizeCustomOptionsMap(customOptions);
  const serializedOpts = Object.keys(cleanOptions)
    .sort()
    .map((k) => `${k}=${cleanOptions[k]}`)
    .join("&");
  return `${productId.trim().toLowerCase()}::${variantId ? variantId.trim().toLowerCase() : "_"}::${serializedOpts}`;
}

export function normalizeStoredCartItems(raw: unknown): StoredCartItem[] {
  if (!Array.isArray(raw)) return [];
  const merged = new Map<string, StoredCartItem>();

  for (const entry of raw.slice(0, MAX_CART_LINE_ITEMS)) {
    if (!isRecord(entry)) continue;
    const productId =
      typeof entry.productId === "string" ? entry.productId.trim().slice(0, 64) : "";
    if (!productId) continue;

    const variantId =
      typeof entry.variantId === "string" && entry.variantId.trim() !== ""
        ? entry.variantId.trim().slice(0, 64)
        : null;
    const customOptions = sanitizeCustomOptionsMap(entry.customOptions);
    const rawQty = Number(entry.quantity);
    const quantity = Number.isInteger(rawQty)
      ? Math.max(1, Math.min(MAX_ITEM_QUANTITY, rawQty))
      : 1;

    const itemKey = buildCartItemKey(productId, variantId, customOptions);
    const existing = merged.get(itemKey);
    if (existing) {
      existing.quantity = Math.min(MAX_ITEM_QUANTITY, existing.quantity + quantity);
    } else {
      merged.set(itemKey, {
        itemKey,
        productId,
        variantId,
        customOptions,
        quantity,
      });
    }
  }

  return Array.from(merged.values());
}

export function parseStoredCartJson(rawJson: string | null): StoredCartItem[] {
  if (!rawJson || !rawJson.trim()) return [];
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (isRecord(parsed) && Array.isArray(parsed.items)) {
      return normalizeStoredCartItems(parsed.items);
    }
    return normalizeStoredCartItems(parsed);
  } catch {
    return [];
  }
}

export function serializeStoredCart(items: StoredCartItem[]): string {
  const clean = normalizeStoredCartItems(items);
  return JSON.stringify({ version: 1, items: clean });
}

export function addOrMergeCartItem(
  current: StoredCartItem[],
  addition: {
    productId: string;
    variantId?: string | null;
    customOptions?: Record<string, string>;
    quantity?: number;
    maxStock?: number;
  }
): { items: StoredCartItem[]; itemKey: string; clamped: boolean } {
  const cleanOptions = sanitizeCustomOptionsMap(addition.customOptions ?? {});
  const variantId = addition.variantId ? addition.variantId.trim() : null;
  const itemKey = buildCartItemKey(addition.productId, variantId, cleanOptions);
  const addQty = Number.isInteger(addition.quantity)
    ? Math.max(1, Math.min(MAX_ITEM_QUANTITY, addition.quantity!))
    : 1;
  const stockCap =
    typeof addition.maxStock === "number" &&
    Number.isInteger(addition.maxStock) &&
    addition.maxStock > 0
      ? Math.min(MAX_ITEM_QUANTITY, addition.maxStock)
      : MAX_ITEM_QUANTITY;

  const existingIdx = current.findIndex((item) => item.itemKey === itemKey);
  if (existingIdx >= 0) {
    const next = [...current];
    const desired = next[existingIdx].quantity + addQty;
    const clampedQty = Math.min(stockCap, desired);
    next[existingIdx] = { ...next[existingIdx], quantity: clampedQty };
    return { items: next, itemKey, clamped: clampedQty < desired };
  }

  if (current.length >= MAX_CART_LINE_ITEMS) {
    return { items: current, itemKey, clamped: true };
  }

  const clampedQty = Math.min(stockCap, addQty);
  return {
    items: [
      ...current,
      {
        itemKey,
        productId: addition.productId.trim(),
        variantId,
        customOptions: cleanOptions,
        quantity: clampedQty,
      },
    ],
    itemKey,
    clamped: clampedQty < addQty,
  };
}

export function updateCartItemQuantity(
  current: StoredCartItem[],
  itemKey: string,
  nextQuantity: number,
  maxStock?: number
): StoredCartItem[] {
  if (!Number.isFinite(nextQuantity) || nextQuantity <= 0) {
    return current.filter((item) => item.itemKey !== itemKey);
  }
  const cap =
    typeof maxStock === "number" && Number.isInteger(maxStock) && maxStock > 0
      ? Math.min(MAX_ITEM_QUANTITY, maxStock)
      : MAX_ITEM_QUANTITY;
  const safeQty = Math.max(1, Math.min(cap, Math.trunc(nextQuantity)));
  return current.map((item) =>
    item.itemKey === itemKey ? { ...item, quantity: safeQty } : item
  );
}

export function removeCartItem(
  current: StoredCartItem[],
  itemKey: string
): StoredCartItem[] {
  return current.filter((item) => item.itemKey !== itemKey);
}

/**
 * Authoritative server-side cart validation against Neon catalog products.
 * Never trusts client-submitted prices, discounts, stock, or totals.
 */
export function validateCartAgainstCatalog(
  rawItems: unknown,
  authoritativeCatalog: StructuredProduct[]
): { ok: true; cart: CartValidationResult } | { ok: false; error: string } {
  if (!Array.isArray(rawItems)) {
    return { ok: false, error: "Cart items must be provided as an array." };
  }
  if (rawItems.length > MAX_CART_LINE_ITEMS) {
    return {
      ok: false,
      error: `Cart cannot exceed ${MAX_CART_LINE_ITEMS} line items.`,
    };
  }

  const productById = new Map<string, StructuredProduct>();
  const productBySlug = new Map<string, StructuredProduct>();
  for (const product of authoritativeCatalog) {
    productById.set(product.id.toLowerCase(), product);
    productBySlug.set(product.slug.toLowerCase(), product);
  }

  // Track cumulative quantity per (productId, variantId) across separate custom-option lines
  const cumulativeBySkuKey = new Map<string, number>();
  const validatedItems: ValidatedCartLineItem[] = [];
  let subtotalSen = 0;
  let validItemCount = 0;
  let totalQuantity = 0;

  for (let i = 0; i < rawItems.length; i += 1) {
    const raw = rawItems[i];
    if (!isRecord(raw)) {
      return { ok: false, error: `Cart item #${i + 1} is malformed.` };
    }

    const productId =
      typeof raw.productId === "string" ? raw.productId.trim().slice(0, 64) : "";
    if (!productId) {
      return { ok: false, error: `Cart item #${i + 1} is missing productId.` };
    }

    const variantId =
      typeof raw.variantId === "string" && raw.variantId.trim() !== ""
        ? raw.variantId.trim().slice(0, 64)
        : null;
    const customOptions = sanitizeCustomOptionsMap(raw.customOptions);
    const itemKey =
      typeof raw.itemKey === "string" && raw.itemKey.trim() !== ""
        ? raw.itemKey.trim().slice(0, 300)
        : buildCartItemKey(productId, variantId, customOptions);

    const rawQty = raw.quantity;
    const quantityValid =
      typeof rawQty === "number" &&
      Number.isInteger(rawQty) &&
      rawQty >= 1 &&
      rawQty <= MAX_ITEM_QUANTITY;
    const quantity = quantityValid ? rawQty : 0;

    const product =
      productById.get(productId.toLowerCase()) ??
      productBySlug.get(productId.toLowerCase()) ??
      null;

    if (!product) {
      validatedItems.push({
        itemKey,
        productId,
        slug: null,
        sku: null,
        nameMs: "Produk tidak lagi ditemui",
        nameEn: "Product no longer available",
        variantId,
        variantNameMs: null,
        variantNameEn: null,
        customOptions,
        customOptionLabels: [],
        image: null,
        imageWidth: 1200,
        imageHeight: 896,
        imageAlt: { ms: "Produk tidak tersedia", en: "Unavailable product" },
        quantity: quantityValid ? quantity : 1,
        availableStock: 0,
        unitPriceSen: null,
        compareAtUnitPriceSen: null,
        lineSubtotalSen: 0,
        valid: false,
        issues: [
          {
            code: "PRODUCT_NOT_FOUND",
            messageMs: "Produk ini telah dikeluarkan daripada katalog. Sila buang daripada troli.",
            messageEn: "This product is no longer in the catalog. Please remove it from your bag.",
          },
        ],
      });
      continue;
    }

    const issues: CartItemIssue[] = [];

    if (!quantityValid) {
      issues.push({
        code: "INVALID_QUANTITY",
        messageMs: `Kuantiti mesti nombor bulat antara 1 hingga ${MAX_ITEM_QUANTITY}.`,
        messageEn: `Quantity must be a whole number between 1 and ${MAX_ITEM_QUANTITY}.`,
      });
    }

    if (product.status !== "active" || product.archivedAt) {
      issues.push({
        code: "PRODUCT_INACTIVE",
        messageMs: "Produk ini tidak aktif buat masa ini dan tidak boleh dibeli.",
        messageEn: "This product is currently inactive and unavailable for purchase.",
      });
    }

    if (product.purchaseMode === "live_only") {
      issues.push({
        code: "LIVE_ONLY_NOT_PURCHASABLE",
        messageMs: "Produk ini hanya tersedia melalui tempahan studio dan tidak boleh dibeli terus di troli laman web.",
        messageEn: "This item is available by studio inquiry only and cannot be purchased in the website cart.",
      });
    }

    const activeVariants = getActiveVariants(product);
    let matchedVariant = null;
    if (activeVariants.length > 0) {
      if (!variantId) {
        issues.push({
          code: "VARIANT_REQUIRED",
          messageMs: "Sila pilih variasi produk sebelum membeli.",
          messageEn: "Please select a product variant before purchasing.",
        });
      } else {
        matchedVariant =
          activeVariants.find((v) => v.variantId === variantId) ?? null;
        if (!matchedVariant) {
          issues.push({
            code: "VARIANT_UNAVAILABLE",
            messageMs: "Variasi yang dipilih tidak lagi tersedia.",
            messageEn: "The selected variant is no longer available.",
          });
        }
      }
    } else if (variantId) {
      issues.push({
        code: "VARIANT_UNAVAILABLE",
        messageMs: "Variasi yang dipilih tidak sepadan dengan produk ini.",
        messageEn: "The selected variant does not match this product.",
      });
    }

    const adjustment = matchedVariant ? matchedVariant.priceAdjustmentSen : 0;
    const unitPriceSen = computeEffectivePriceSen(product.priceSen, adjustment);
    const compareAtUnitPriceSen = computeEffectiveCompareAtPriceSen(
      product.compareAtPriceSen,
      unitPriceSen,
      adjustment
    );

    if (product.purchaseMode !== "live_only" && unitPriceSen === null) {
      issues.push({
        code: "PRICE_UNSET",
        messageMs: "Harga MYR bagi produk ini belum ditetapkan oleh admin.",
        messageEn: "MYR pricing has not been configured for this product yet.",
      });
    }

    // Validate custom options
    const customCheck = validateCustomOptionValues(
      product.customOptions,
      customOptions
    );
    if (!customCheck.ok) {
      const firstErr = Object.values(customCheck.errors)[0];
      issues.push({
        code: "CUSTOM_OPTION_INVALID",
        messageMs: firstErr?.ms ?? "Pilihan custom tidak sah.",
        messageEn: firstErr?.en ?? "Invalid custom option value.",
      });
    }

    const customOptionLabels = product.customOptions
      .map((opt) => ({
        optionId: opt.optionId,
        labelMs: opt.labelMs,
        labelEn: opt.labelEn,
        value: customCheck.sanitized[opt.optionId] ?? "",
      }))
      .filter((entry) => entry.value.length > 0);

    // Stock check (including cumulative quantity across lines sharing the same SKU)
    const availableStock = matchedVariant
      ? matchedVariant.stockQuantity
      : product.stockQuantity;
    const skuBucketKey = `${product.id}::${matchedVariant ? matchedVariant.variantId : "_"}`;
    const priorRequested = cumulativeBySkuKey.get(skuBucketKey) ?? 0;
    const totalRequestedForSku = priorRequested + quantity;

    if (product.status === "active" && product.purchaseMode !== "live_only") {
      if (availableStock <= 0) {
        issues.push({
          code: "OUT_OF_STOCK",
          messageMs: "Stok produk ini telah habis buat sementara waktu.",
          messageEn: "This item is currently out of stock.",
          maxAvailableStock: 0,
        });
      } else if (quantityValid && totalRequestedForSku > availableStock) {
        const remainingForLine = Math.max(0, availableStock - priorRequested);
        issues.push({
          code: "INSUFFICIENT_STOCK",
          messageMs: `Hanya ${availableStock} unit tersedia dalam stok.`,
          messageEn: `Only ${availableStock} left in stock.`,
          maxAvailableStock: remainingForLine,
        });
      }
    }

    const lineValid = issues.length === 0 && unitPriceSen !== null && quantityValid;
    const lineSubtotalSen = lineValid ? unitPriceSen * quantity : 0;

    if (lineValid) {
      cumulativeBySkuKey.set(skuBucketKey, totalRequestedForSku);
      subtotalSen += lineSubtotalSen;
      validItemCount += 1;
      totalQuantity += quantity;
    }

    validatedItems.push({
      itemKey,
      productId: product.id,
      slug: product.slug,
      sku: matchedVariant ? matchedVariant.sku : product.sku,
      nameMs: product.nameMs,
      nameEn: product.nameEn,
      variantId: matchedVariant ? matchedVariant.variantId : variantId,
      variantNameMs: matchedVariant ? matchedVariant.variantNameMs : null,
      variantNameEn: matchedVariant ? matchedVariant.variantNameEn : null,
      customOptions: customCheck.sanitized,
      customOptionLabels,
      image: product.image,
      imageWidth: product.imageWidth,
      imageHeight: product.imageHeight,
      imageAlt: product.imageAlt,
      quantity: quantityValid ? quantity : 1,
      availableStock,
      unitPriceSen,
      compareAtUnitPriceSen,
      lineSubtotalSen,
      weightKg: product.weightKg ?? null,
      lengthCm: product.lengthCm ?? null,
      widthCm: product.widthCm ?? null,
      heightCm: product.heightCm ?? null,
      valid: lineValid,
      issues,
    });
  }

  const hasInvalidItems = validatedItems.some((item) => !item.valid);
  return {
    ok: true,
    cart: {
      valid: !hasInvalidItems,
      items: validatedItems,
      validItemCount,
      totalQuantity,
      subtotalSen,
      currency: "MYR",
      hasInvalidItems,
    },
  };
}
