"use client";

import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import type {
  CustomOptionType,
  ProductCategory,
  ProductCustomOption,
  ProductImage,
  ProductItem,
  ProductPurchaseMode,
  ProductStatus,
  ProductVariant,
} from "@/data/products";
import type { CmsContent } from "@/lib/cmsTypes";
import {
  buildLegacySkuFromId,
  computeEffectivePriceSen,
  DEFAULT_LOW_STOCK_THRESHOLD,
  formatSenToDecimalInput,
  formatSenToMyr,
  getProductTotalStock,
  isProductLowStockForAdmin,
  isProductOutOfStockForAdmin,
  normalizeSku,
  normalizeSlug,
  parseMyrStringToSen,
  syncProductAliases,
  validateStructuredProductCatalog,
} from "@/lib/productEngine";
import {
  buildDefaultCatalogCategories,
  getSubcategoriesFor,
  getTopLevelCategories,
  type CatalogCategoryRecord,
} from "@/lib/categoryEngine";
import {
  BilingualListField,
  BilingualTextField,
  ConfirmDialog,
  ImageUploadField,
  SectionCard,
} from "./AdminFieldPrimitives";

const CATEGORY_OPTIONS: ProductCategory[] = [
  "charms",
  "keychain",
  "diy-hardware",
  "custom",
];

const STATUS_OPTIONS: Array<{ value: ProductStatus; label: string }> = [
  { value: "active", label: "Active (Visible on storefront)" },
  { value: "draft", label: "Draft (Hidden from storefront)" },
  { value: "inactive", label: "Inactive (Hidden from storefront)" },
];

const PURCHASE_MODE_OPTIONS: Array<{ value: ProductPurchaseMode; label: string }> = [
  { value: "direct_buy", label: "Website Direct Buy" },
  { value: "both", label: "Hybrid (Website + Studio Inquiry)" },
  { value: "live_only", label: "Studio Inquiry Only" },
];

const CUSTOM_OPTION_TYPE_OPTIONS: Array<{ value: CustomOptionType; label: string }> = [
  { value: "custom_name", label: "Custom Name Text" },
  { value: "instructions", label: "Customer Instructions" },
  { value: "text", label: "Short Text Field" },
];

const PRODUCT_IMAGE_PRESETS = [
  { label: "Custom Keychain", url: "/images/products/custom-keychain.jpg" },
  { label: "Cartoon Charms", url: "/images/products/charms-pack.jpg" },
  { label: "Lobster Clasp", url: "/images/products/lobster-clasps.jpg" },
  { label: "Beads & DIY", url: "/images/products/diy-beads-kit.jpg" },
  { label: "Craft Studio", url: "/images/products/craft-atelier.jpg" },
];

const IMAGE_POSITIONS = [
  { value: "object-center", label: "Center (Default)" },
  { value: "object-right", label: "Right" },
  { value: "object-left", label: "Left" },
  { value: "object-top", label: "Top" },
  { value: "object-bottom", label: "Bottom" },
];

function MyrSenInput({
  label,
  valueSen,
  onChangeSen,
  allowNegative = false,
  allowZero = false,
  placeholder = "e.g. 10.90",
  hint,
}: {
  label: string;
  valueSen: number | null;
  onChangeSen: (nextSen: number | null) => void;
  allowNegative?: boolean;
  allowZero?: boolean;
  placeholder?: string;
  hint?: string;
}) {
  const inputId = useId();
  const [text, setText] = useState(() => formatSenToDecimalInput(valueSen));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const parsed = parseMyrStringToSen(text, { allowNegative, allowZero });
    if (!parsed.ok || parsed.value !== valueSen) {
      setText(formatSenToDecimalInput(valueSen));
      setError(null);
    }
  }, [valueSen, allowNegative, allowZero]);

  const handleChange = (raw: string) => {
    setText(raw);
    if (raw.trim() === "") {
      setError(null);
      onChangeSen(allowZero ? 0 : null);
      return;
    }
    const parsed = parseMyrStringToSen(raw, { allowNegative, allowZero });
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    onChangeSen(parsed.value);
  };

  const handleBlur = () => {
    if (text.trim() === "") {
      setText(allowZero ? "0.00" : "");
      setError(null);
      return;
    }
    const parsed = parseMyrStringToSen(text, { allowNegative, allowZero });
    if (parsed.ok) {
      setText(formatSenToDecimalInput(parsed.value));
      setError(null);
    }
  };

  return (
    <div className="min-w-0">
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-[13px] font-medium text-ink"
      >
        {label}
      </label>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[13px] font-medium text-slate"
        >
          RM
        </span>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-err` : undefined}
          className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white pl-11 pr-3.5 text-[14px] tabular-nums text-ink placeholder:text-slate"
        />
      </div>
      {error ? (
        <p
          id={`${inputId}-err`}
          role="alert"
          className="mt-1 text-[12px] font-medium text-launch-orange"
        >
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[12px] text-slate">{hint}</p>
      ) : null}
    </div>
  );
}

function purchaseModeShortLabel(mode: ProductPurchaseMode): string {
  if (mode === "direct_buy") return "Direct Buy";
  if (mode === "both") return "Hybrid";
  return "Inquiry Only";
}

export function AdminProductsSection({
  draft,
  onChange,
  initialCategories,
  canEditContent = true,
}: {
  draft: CmsContent;
  onChange: (next: CmsContent) => void;
  initialCategories?: CatalogCategoryRecord[];
  canEditContent?: boolean;
}) {
  const [viewMode, setViewMode] = useState<"catalog" | "page-copy">("catalog");
  const categories = useMemo(
    () =>
      initialCategories && initialCategories.length > 0
        ? initialCategories
        : buildDefaultCatalogCategories(),
    [initialCategories]
  );
  const topCategories = useMemo(
    () => getTopLevelCategories(categories, false),
    [categories]
  );
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState<"all" | ProductCategory>("all");
  const [filterStatus, setFilterStatus] = useState<"all" | ProductStatus>("all");
  const [editingId, setEditingId] = useState<string | null>(
    draft.products[0]?.id ?? null
  );
  const [pendingDelete, setPendingDelete] = useState<ProductItem | null>(null);

  const catalogValidation = useMemo(
    () => validateStructuredProductCatalog(draft.products, draft.products),
    [draft.products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return draft.products.filter((item) => {
      if (filterCat !== "all" && item.categoryId !== filterCat) return false;
      if (filterStatus !== "all" && item.status !== filterStatus) return false;
      if (!q) return true;
      return (
        item.nameEn.toLowerCase().includes(q) ||
        item.nameMs.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [draft.products, filterCat, filterStatus, search]);

  const activeProduct =
    draft.products.find((p) => p.id === editingId) ?? null;

  const updateProduct = (updated: ProductItem) => {
    const synced = syncProductAliases({
      ...updated,
      updatedAt: new Date().toISOString(),
    });
    onChange({
      ...draft,
      products: draft.products.map((p) => (p.id === synced.id ? synced : p)),
    });
  };

  const addProduct = () => {
    const stamp = Date.now().toString(36);
    const newId = `product-${stamp}`;
    const newSku = buildLegacySkuFromId(newId);
    const nowIso = new Date().toISOString();
    const newItem: ProductItem = syncProductAliases({
      id: newId,
      slug: newId,
      sku: newSku,
      nameMs: "",
      nameEn: "New Product",
      descriptionMs: "",
      descriptionEn:
        "Short description of this item featured in Bylianiesa store.",
      priceSen: null,
      compareAtPriceSen: null,
      stockQuantity: 0,
      lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
      purchaseMode: "live_only",
      status: "draft",
      categoryId: "charms",
      images: [
        {
          url: "/images/products/charms-pack.jpg",
          altMs: "",
          altEn: "Bylianiesa product photo",
          width: 1200,
          height: 896,
          position: "object-center",
        },
      ],
      variants: [],
      customOptions: [],
      featured: draft.products.length === 0,
      createdAt: nowIso,
      updatedAt: nowIso,

      category: "charms",
      launchTag: { en: "New Stock", ms: "" },
      name: { en: "New Product", ms: "" },
      price: { en: "Contact Studio for Price", ms: "" },
      unit: { en: "Per piece or selected pack", ms: "" },
      image: "/images/products/charms-pack.jpg",
      imageWidth: 1200,
      imageHeight: 896,
      imagePosition: "object-center",
      imageAlt: { en: "Bylianiesa product photo", ms: "" },
      summary: {
        en: "Short description of this item featured in Bylianiesa store.",
        ms: "",
      },
      details: {
        en: ["Inspected and packed at the Bylianiesa studio"],
        ms: [""],
      },
      specs: {
        material: { en: "Selected resin / alloy", ms: "" },
        minimumOrder: { en: "1 unit / pack", ms: "" },
        suitableFor: { en: "DIY crafts, keychains, and gifts", ms: "" },
      },
    });
    onChange({
      ...draft,
      products: [...draft.products, newItem],
    });
    setEditingId(newId);
    setFilterStatus("all");
    setFilterCat("all");
    setViewMode("catalog");
  };

  const moveProduct = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= draft.products.length) return;
    const next = [...draft.products];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    onChange({ ...draft, products: next });
  };

  const setFeaturedProduct = (id: string) => {
    onChange({
      ...draft,
      products: draft.products.map((p) => ({
        ...p,
        featured: p.id === id ? !p.featured : false,
      })),
    });
  };

  const confirmDeleteProduct = () => {
    if (!pendingDelete) return;
    const remaining = draft.products.filter((p) => p.id !== pendingDelete.id);
    onChange({ ...draft, products: remaining });
    if (editingId === pendingDelete.id) {
      setEditingId(remaining[0]?.id ?? null);
    }
    setPendingDelete(null);
  };

  const addVariant = (product: ProductItem) => {
    const nextNum = product.variants.length + 1;
    const varId = `${product.id}-v${nextNum}-${Date.now().toString(36).slice(-3)}`.slice(
      0,
      64
    );
    const varSku = `${product.sku.slice(0, 56)}-V${nextNum}`;
    const nextVariant: ProductVariant = {
      variantId: varId,
      variantNameEn: `Option ${nextNum}`,
      variantNameMs: "",
      sku: varSku,
      priceAdjustmentSen: 0,
      stockQuantity: 0,
      active: true,
    };
    updateProduct({
      ...product,
      variants: [...product.variants, nextVariant],
    });
  };

  const updateVariant = (
    product: ProductItem,
    index: number,
    patch: Partial<ProductVariant>
  ) => {
    const nextVariants = product.variants.map((v, idx) =>
      idx === index ? { ...v, ...patch } : v
    );
    updateProduct({ ...product, variants: nextVariants });
  };

  const removeVariant = (product: ProductItem, index: number) => {
    updateProduct({
      ...product,
      variants: product.variants.filter((_, idx) => idx !== index),
    });
  };

  const addCustomOption = (product: ProductItem) => {
    const nextNum = product.customOptions.length + 1;
    const optId = `${product.id}-opt-${nextNum}-${Date.now().toString(36).slice(-3)}`.slice(
      0,
      64
    );
    const nextOption: ProductCustomOption = {
      optionId: optId,
      type: nextNum === 1 ? "custom_name" : "instructions",
      labelEn: nextNum === 1 ? "Custom Name" : "Order Notes",
      labelMs: nextNum === 1 ? "Nama Custom" : "Nota Tambahan",
      placeholderEn:
        nextNum === 1
          ? "Enter name spelling"
          : "Color preference or extra request",
      placeholderMs:
        nextNum === 1
          ? "Masukkan ejaan nama"
          : "Pilihan warna atau nota tambahan",
      maxLength: nextNum === 1 ? 24 : 160,
      required: false,
    };
    updateProduct({
      ...product,
      customOptions: [...product.customOptions, nextOption],
    });
  };

  const updateCustomOption = (
    product: ProductItem,
    index: number,
    patch: Partial<ProductCustomOption>
  ) => {
    const nextOptions = product.customOptions.map((o, idx) =>
      idx === index ? { ...o, ...patch } : o
    );
    updateProduct({ ...product, customOptions: nextOptions });
  };

  const removeCustomOption = (product: ProductItem, index: number) => {
    updateProduct({
      ...product,
      customOptions: product.customOptions.filter((_, idx) => idx !== index),
    });
  };

  const addGalleryImage = (product: ProductItem) => {
    if (product.images.length >= 8) return;
    const nextImg: ProductImage = {
      url: "/images/products/charms-pack.jpg",
      altMs: product.nameMs,
      altEn: product.nameEn,
      width: 1200,
      height: 896,
      position: "object-center",
    };
    updateProduct({
      ...product,
      images: [...product.images, nextImg],
    });
  };

  const updateGalleryImage = (
    product: ProductItem,
    index: number,
    patch: Partial<ProductImage>
  ) => {
    const nextImages = product.images.map((img, idx) =>
      idx === index ? { ...img, ...patch } : img
    );
    updateProduct({
      ...product,
      images: nextImages,
    });
  };

  const removeGalleryImage = (product: ProductItem, index: number) => {
    if (index === 0 || product.images.length <= 1) return;
    updateProduct({
      ...product,
      images: product.images.filter((_, idx) => idx !== index),
    });
  };

  const handleModeKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      event.key === "ArrowRight" ||
      event.key === "ArrowLeft" ||
      event.key === "Home" ||
      event.key === "End"
    ) {
      event.preventDefault();
      const modes: Array<"catalog" | "page-copy"> = canEditContent
        ? ["catalog", "page-copy"]
        : ["catalog"];
      const idx = modes.indexOf(viewMode);
      const nextMode =
        event.key === "Home"
          ? modes[0]
          : event.key === "End"
            ? modes[modes.length - 1]
            : event.key === "ArrowRight"
              ? modes[(idx + 1) % modes.length]
              : modes[(idx - 1 + modes.length) % modes.length];
      setViewMode(nextMode);
      document.getElementById(`products-tab-${nextMode}`)?.focus();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Products views" className="flex flex-wrap gap-2">
          <button
            id="products-tab-catalog"
            type="button"
            role="tab"
            aria-selected={viewMode === "catalog"}
            aria-controls="products-panel-catalog"
            tabIndex={viewMode === "catalog" ? 0 : -1}
            onClick={() => setViewMode("catalog")}
            onKeyDown={handleModeKeyDown}
            className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium transition-colors ${
              viewMode === "catalog"
                ? "bg-ink text-gallery-white"
                : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
            }`}
          >
            {`Product Catalog (${draft.products.length})`}
          </button>
          {canEditContent && (
            <button
              id="products-tab-page-copy"
              type="button"
              role="tab"
              aria-selected={viewMode === "page-copy"}
              aria-controls="products-panel-page-copy"
              tabIndex={viewMode === "page-copy" ? 0 : -1}
              onClick={() => setViewMode("page-copy")}
              onKeyDown={handleModeKeyDown}
              className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium transition-colors ${
                viewMode === "page-copy"
                  ? "bg-ink text-gallery-white"
                  : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
              }`}
            >
              Products Page Copy
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={addProduct}
          className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue"
        >
          + Add Product
        </button>
      </div>

      {!catalogValidation.ok && (
        <div
          role="alert"
          className="rounded-[20px] border border-launch-orange bg-gallery-white px-5 py-3.5 text-[14px] font-medium text-launch-orange"
        >
          {`Validation required before saving: ${catalogValidation.error}`}
        </div>
      )}

      {viewMode === "page-copy" && canEditContent ? (
        <div
          id="products-panel-page-copy"
          role="tabpanel"
          aria-labelledby="products-tab-page-copy"
        >
          <SectionCard
            title="/products Page Copy"
            description="Edit the page heading, intro, postage note, and category labels."
          >
            <BilingualTextField
              label="Kicker"
              value={draft.siteCopy.productsPage.kicker}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    productsPage: { ...draft.siteCopy.productsPage, kicker: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Main Heading"
              value={draft.siteCopy.productsPage.heading}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    productsPage: { ...draft.siteCopy.productsPage, heading: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Intro"
              multiline
              rows={2}
              value={draft.siteCopy.productsPage.intro}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    productsPage: { ...draft.siteCopy.productsPage, intro: val },
                  },
                })
              }
            />
            <BilingualTextField
              label="Postage Note"
              value={draft.siteCopy.productsPage.postageNote}
              onChange={(val) =>
                onChange({
                  ...draft,
                  siteCopy: {
                    ...draft.siteCopy,
                    productsPage: { ...draft.siteCopy.productsPage, postageNote: val },
                  },
                })
              }
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {(["all", ...CATEGORY_OPTIONS] as const).map((catKey) => (
                <BilingualTextField
                  key={catKey}
                  label={`Category (${catKey})`}
                  value={draft.siteCopy.productsPage.categories[catKey]}
                  onChange={(val) =>
                    onChange({
                      ...draft,
                      siteCopy: {
                        ...draft.siteCopy,
                        productsPage: {
                          ...draft.siteCopy.productsPage,
                          categories: {
                            ...draft.siteCopy.productsPage.categories,
                            [catKey]: val,
                          },
                        },
                      },
                    })
                  }
                />
              ))}
            </div>
          </SectionCard>
        </div>
      ) : (
        <div
          id="products-panel-catalog"
          role="tabpanel"
          aria-labelledby="products-tab-catalog"
          className="grid grid-cols-1 gap-6 xl:grid-cols-12"
        >
          <div className="space-y-4 xl:col-span-5">
            <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-5">
              <label
                htmlFor="admin-product-search"
                className="mb-1.5 block text-[13px] font-medium text-ink"
              >
                Search products by name, SKU, or slug
              </label>
              <input
                id="admin-product-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Type a product name, SKU, or slug..."
                className="min-h-[44px] w-full rounded-[980px] border border-steel bg-gallery-white px-4 text-[14px] text-ink placeholder:text-slate"
              />

              <div className="mt-3 flex flex-wrap gap-2">
                {(["all", "active", "draft", "inactive"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={filterStatus === st}
                    onClick={() => setFilterStatus(st)}
                    className={`min-h-[44px] rounded-full px-3.5 text-[12px] font-medium capitalize transition-colors ${
                      filterStatus === st
                        ? "bg-ink text-gallery-white"
                        : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray"
                    }`}
                  >
                    {st === "all" ? "All Statuses" : st}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                {(["all", ...CATEGORY_OPTIONS] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={filterCat === cat}
                    onClick={() => setFilterCat(cat)}
                    className={`min-h-[44px] rounded-full px-3.5 text-[12px] font-medium transition-colors ${
                      filterCat === cat
                        ? "bg-ink text-gallery-white"
                        : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray"
                    }`}
                  >
                    {draft.siteCopy.productsPage.categories[cat].en ||
                      draft.siteCopy.productsPage.categories[cat].ms}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-2.5">
                {draft.products.length === 0 ? (
                  <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-6 text-center">
                    <p className="text-[14px] font-medium text-ink">
                      No products in the catalog yet.
                    </p>
                    <button
                      type="button"
                      onClick={addProduct}
                      className="mt-3 min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white"
                    >
                      Add first product
                    </button>
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <p className="rounded-[20px] bg-studio-mist p-4 text-center text-[13px] text-slate">
                    No products match this filter.
                  </p>
                ) : (
                  filteredProducts.map((item) => {
                    const globalIndex = draft.products.findIndex(
                      (p) => p.id === item.id
                    );
                    const isSelected = editingId === item.id;
                    const displayName = item.nameEn || item.nameMs;
                    const totalStock = getProductTotalStock(item);
                    const isLowStock = isProductLowStockForAdmin(item);
                    const isOutOfStock = isProductOutOfStockForAdmin(item);

                    return (
                      <div
                        key={item.id}
                        className={`rounded-[20px] border p-3.5 transition-colors ${
                          isSelected
                            ? "border-ink bg-paper-frost"
                            : "border-hairline-silver bg-gallery-white"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={item.image}
                            alt={item.imageAlt.en || item.imageAlt.ms}
                            width={80}
                            height={60}
                            className="h-[54px] w-[72px] shrink-0 rounded-[10px] bg-studio-mist object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold">
                              <span className="text-slate">
                                {purchaseModeShortLabel(item.purchaseMode)}
                              </span>
                              {item.status !== "active" && (
                                <span className="text-launch-orange capitalize">
                                  {item.status}
                                </span>
                              )}
                              {item.featured && (
                                <span className="text-launch-orange">
                                  Spotlight
                                </span>
                              )}
                              {isOutOfStock && (
                                <span className="text-launch-orange">
                                  Out of stock
                                </span>
                              )}
                              {isLowStock && !isOutOfStock && (
                                <span className="text-launch-orange">
                                  {`Low stock (${totalStock})`}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditingId(item.id)}
                              className="flex min-h-[44px] w-full items-center py-1 text-left text-[14px] font-semibold text-ink hover:text-apple-blue"
                            >
                              {displayName}
                            </button>
                            <p className="truncate text-[12px] text-slate tabular-nums">
                              {`${item.sku} · ${
                                item.priceSen !== null
                                  ? formatSenToMyr(item.priceSen)
                                  : "Price not set"
                              }${
                                item.purchaseMode !== "live_only"
                                  ? ` · Stock: ${totalStock}`
                                  : ""
                              }`}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline-silver pt-2.5">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={globalIndex <= 0}
                              onClick={() => moveProduct(globalIndex, -1)}
                              aria-label={`Move ${displayName} up`}
                              className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
                            >
                              Up
                            </button>
                            <button
                              type="button"
                              disabled={globalIndex >= draft.products.length - 1}
                              onClick={() => moveProduct(globalIndex, 1)}
                              aria-label={`Move ${displayName} down`}
                              className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
                            >
                              Down
                            </button>
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(item.id)}
                              className="min-h-[44px] rounded-full border border-steel px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(item)}
                              className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="xl:col-span-7">
            {activeProduct ? (
              <SectionCard
                title={activeProduct.nameEn || activeProduct.nameMs}
                description={`ID: ${activeProduct.id} · Route: /products/${activeProduct.slug}`}
                actions={
                  <>
                    {activeProduct.status === "active" && (
                      <Link
                        href={`/products/${activeProduct.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-apple-blue transition-colors hover:bg-studio-mist"
                      >
                        View Page
                      </Link>
                    )}
                    <button
                      type="button"
                      aria-pressed={Boolean(activeProduct.featured)}
                      onClick={() => setFeaturedProduct(activeProduct.id)}
                      className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium transition-colors ${
                        activeProduct.featured
                          ? "bg-ink text-gallery-white"
                          : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
                      }`}
                    >
                      {activeProduct.featured ? "Spotlight Active" : "Set as Spotlight"}
                    </button>
                  </>
                }
              >
                {/* Status, Purchase Mode, Category & Identifiers */}
                <div className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5 space-y-4">
                  <p className="text-[13px] font-semibold text-ink">
                    Catalog Settings &amp; Sales Channel
                  </p>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="edit-prod-status"
                        className="mb-1.5 block text-[13px] font-medium text-ink"
                      >
                        Status
                      </label>
                      <select
                        id="edit-prod-status"
                        value={activeProduct.status}
                        onChange={(e) =>
                          updateProduct({
                            ...activeProduct,
                            status: e.target.value as ProductStatus,
                          })
                        }
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="edit-prod-purchase-mode"
                        className="mb-1.5 block text-[13px] font-medium text-ink"
                      >
                        Purchase Mode
                      </label>
                      <select
                        id="edit-prod-purchase-mode"
                        value={activeProduct.purchaseMode}
                        onChange={(e) =>
                          updateProduct({
                            ...activeProduct,
                            purchaseMode: e.target.value as ProductPurchaseMode,
                          })
                        }
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                      >
                        {PURCHASE_MODE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="edit-prod-category"
                        className="mb-1.5 block text-[13px] font-medium text-ink"
                      >
                        Category
                      </label>
                      <select
                        id="edit-prod-category"
                        value={activeProduct.categoryId}
                        onChange={(e) =>
                          updateProduct({
                            ...activeProduct,
                            categoryId: e.target.value as ProductCategory,
                            subcategoryId: null,
                          })
                        }
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                      >
                        {topCategories.map((cat) => (
                          <option key={cat.categoryId} value={cat.categoryId}>
                            {cat.nameEn || cat.nameMs}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Subcategory + Catalog 2.0 Badges + Safe Archive */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="edit-prod-subcategory"
                        className="mb-1.5 block text-[13px] font-medium text-ink"
                      >
                        Subcategory (optional)
                      </label>
                      <select
                        id="edit-prod-subcategory"
                        value={activeProduct.subcategoryId ?? ""}
                        onChange={(e) =>
                          updateProduct({
                            ...activeProduct,
                            subcategoryId: e.target.value || null,
                          })
                        }
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                      >
                        <option value="">None</option>
                        {getSubcategoriesFor(
                          categories,
                          activeProduct.categoryId,
                          false
                        ).map((sub) => (
                          <option key={sub.categoryId} value={sub.categoryId}>
                            {sub.nameEn || sub.nameMs}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-end gap-4 pt-1">
                      <label className="inline-flex min-h-[44px] items-center gap-2 text-[13px] font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={Boolean(activeProduct.newArrival)}
                          onChange={(e) =>
                            updateProduct({
                              ...activeProduct,
                              newArrival: e.target.checked,
                            })
                          }
                          className="h-4 w-4 accent-ink"
                        />
                        New Arrival
                      </label>

                      <label className="inline-flex min-h-[44px] items-center gap-2 text-[13px] font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={Boolean(activeProduct.bestSeller)}
                          onChange={(e) =>
                            updateProduct({
                              ...activeProduct,
                              bestSeller: e.target.checked,
                            })
                          }
                          className="h-4 w-4 accent-ink"
                        />
                        Best Seller
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          updateProduct({
                            ...activeProduct,
                            status: activeProduct.archivedAt ? "active" : "inactive",
                            archivedAt: activeProduct.archivedAt
                              ? null
                              : new Date().toISOString(),
                          })
                        }
                        className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
                      >
                        {activeProduct.archivedAt
                          ? "Restore from Archive"
                          : "Archive Safely"}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label
                          htmlFor="edit-prod-slug"
                          className="text-[13px] font-medium text-ink"
                        >
                          URL Slug (unique)
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateProduct({
                              ...activeProduct,
                              slug:
                                normalizeSlug(
                                  activeProduct.nameEn || activeProduct.id
                                ) || activeProduct.id,
                            })
                          }
                          className="text-[12px] font-medium text-apple-blue hover:underline"
                        >
                          Generate from name
                        </button>
                      </div>
                      <input
                        id="edit-prod-slug"
                        type="text"
                        value={activeProduct.slug}
                        onChange={(e) =>
                          updateProduct({
                            ...activeProduct,
                            slug: e.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9-]+/g, "-"),
                          })
                        }
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-prod-sku"
                        className="mb-1.5 block text-[13px] font-medium text-ink"
                      >
                        SKU (unique)
                      </label>
                      <input
                        id="edit-prod-sku"
                        type="text"
                        value={activeProduct.sku}
                        onChange={(e) =>
                          updateProduct({
                            ...activeProduct,
                            sku: e.target.value
                              .toUpperCase()
                              .replace(/[^A-Z0-9_-]+/g, ""),
                          })
                        }
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] uppercase text-ink"
                      />
                    </div>
                  </div>
                </div>

                {/* MYR Pricing & Inventory */}
                <div className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[13px] font-semibold text-ink">
                      MYR Pricing &amp; Inventory
                    </p>
                    <p className="text-[12px] text-slate tabular-nums">
                      {activeProduct.priceSen !== null
                        ? `Stored: ${activeProduct.priceSen} sen (${formatSenToMyr(activeProduct.priceSen)})`
                        : "Price not set yet"}
                    </p>
                  </div>

                  {activeProduct.purchaseMode !== "live_only" &&
                    activeProduct.priceSen === null && (
                      <p
                        role="status"
                        className="rounded-[10px] border border-launch-orange bg-gallery-white px-3.5 py-2.5 text-[13px] font-medium text-launch-orange"
                      >
                        Website purchasing stays disabled for this item until a valid MYR price is entered.
                      </p>
                    )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <MyrSenInput
                      key={`${activeProduct.id}-price`}
                      label="Price (MYR)"
                      valueSen={activeProduct.priceSen}
                      onChangeSen={(nextSen) =>
                        updateProduct({ ...activeProduct, priceSen: nextSen })
                      }
                      placeholder="Leave blank if Live only"
                      hint="Stored as exact integer sen (RM 10.90 = 1090 sen)."
                    />

                    <MyrSenInput
                      key={`${activeProduct.id}-compare`}
                      label="Compare-at Price (MYR, optional)"
                      valueSen={activeProduct.compareAtPriceSen}
                      onChangeSen={(nextSen) =>
                        updateProduct({
                          ...activeProduct,
                          compareAtPriceSen: nextSen,
                        })
                      }
                      placeholder="Optional higher price"
                      hint="Must be higher than regular price when set."
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="edit-prod-stock"
                        className="mb-1.5 block text-[13px] font-medium text-ink"
                      >
                        Base Stock Quantity
                      </label>
                      <input
                        id="edit-prod-stock"
                        type="number"
                        min={0}
                        step={1}
                        value={activeProduct.stockQuantity}
                        onChange={(e) => {
                          const parsed = Number.parseInt(e.target.value, 10);
                          updateProduct({
                            ...activeProduct,
                            stockQuantity:
                              Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                          });
                        }}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] tabular-nums text-ink"
                      />
                      <p className="mt-1 text-[12px] text-slate">
                        {activeProduct.variants.some((v) => v.active)
                          ? "Active variants manage their own stock counts below."
                          : "Non-negative whole number."}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="edit-prod-low-stock"
                        className="mb-1.5 block text-[13px] font-medium text-ink"
                      >
                        Low Stock Threshold
                      </label>
                      <input
                        id="edit-prod-low-stock"
                        type="number"
                        min={0}
                        step={1}
                        value={activeProduct.lowStockThreshold}
                        onChange={(e) => {
                          const parsed = Number.parseInt(e.target.value, 10);
                          updateProduct({
                            ...activeProduct,
                            lowStockThreshold:
                              Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                          });
                        }}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] tabular-nums text-ink"
                      />
                      <p className="mt-1 text-[12px] text-slate">
                        Admin low-stock warning triggers at or below this count.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Optional Parcel Weight & Dimensions (EasyParcel Live Quoting) */}
                <div className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-ink">
                        Parcel Weight &amp; Dimensions (Optional, EasyParcel)
                      </p>
                      <p className="mt-0.5 text-[12px] text-slate">
                        Used to calculate actual and volumetric shipping weight. Leave blank to use Admin fallback parcel defaults.
                      </p>
                    </div>
                    {(!activeProduct.weightKg ||
                      !activeProduct.lengthCm ||
                      !activeProduct.widthCm ||
                      !activeProduct.heightCm) && (
                      <span className="rounded-full border border-hairline-silver bg-gallery-white px-2.5 py-0.5 text-[11px] font-medium text-slate">
                        Using Fallback Defaults
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label
                        htmlFor="edit-prod-weight-kg"
                        className="mb-1.5 block text-[12px] font-medium text-ink"
                      >
                        Weight (kg)
                      </label>
                      <input
                        id="edit-prod-weight-kg"
                        type="number"
                        min={0.01}
                        max={200}
                        step={0.01}
                        value={
                          typeof activeProduct.weightKg === "number"
                            ? activeProduct.weightKg
                            : ""
                        }
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (!raw) {
                            updateProduct({ ...activeProduct, weightKg: null });
                            return;
                          }
                          const parsed = Number(raw);
                          updateProduct({
                            ...activeProduct,
                            weightKg:
                              Number.isFinite(parsed) && parsed > 0
                                ? Math.round(parsed * 1000) / 1000
                                : null,
                          });
                        }}
                        placeholder="Fallback"
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink placeholder:text-slate"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-prod-length-cm"
                        className="mb-1.5 block text-[12px] font-medium text-ink"
                      >
                        Length (cm)
                      </label>
                      <input
                        id="edit-prod-length-cm"
                        type="number"
                        min={1}
                        max={200}
                        step={0.5}
                        value={
                          typeof activeProduct.lengthCm === "number"
                            ? activeProduct.lengthCm
                            : ""
                        }
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (!raw) {
                            updateProduct({ ...activeProduct, lengthCm: null });
                            return;
                          }
                          const parsed = Number(raw);
                          updateProduct({
                            ...activeProduct,
                            lengthCm:
                              Number.isFinite(parsed) && parsed > 0
                                ? Math.round(parsed * 100) / 100
                                : null,
                          });
                        }}
                        placeholder="Fallback"
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink placeholder:text-slate"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-prod-width-cm"
                        className="mb-1.5 block text-[12px] font-medium text-ink"
                      >
                        Width (cm)
                      </label>
                      <input
                        id="edit-prod-width-cm"
                        type="number"
                        min={1}
                        max={200}
                        step={0.5}
                        value={
                          typeof activeProduct.widthCm === "number"
                            ? activeProduct.widthCm
                            : ""
                        }
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (!raw) {
                            updateProduct({ ...activeProduct, widthCm: null });
                            return;
                          }
                          const parsed = Number(raw);
                          updateProduct({
                            ...activeProduct,
                            widthCm:
                              Number.isFinite(parsed) && parsed > 0
                                ? Math.round(parsed * 100) / 100
                                : null,
                          });
                        }}
                        placeholder="Fallback"
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink placeholder:text-slate"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-prod-height-cm"
                        className="mb-1.5 block text-[12px] font-medium text-ink"
                      >
                        Height (cm)
                      </label>
                      <input
                        id="edit-prod-height-cm"
                        type="number"
                        min={0.5}
                        max={200}
                        step={0.5}
                        value={
                          typeof activeProduct.heightCm === "number"
                            ? activeProduct.heightCm
                            : ""
                        }
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (!raw) {
                            updateProduct({ ...activeProduct, heightCm: null });
                            return;
                          }
                          const parsed = Number(raw);
                          updateProduct({
                            ...activeProduct,
                            heightCm:
                              Number.isFinite(parsed) && parsed > 0
                                ? Math.round(parsed * 100) / 100
                                : null,
                          });
                        }}
                        placeholder="Fallback"
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink placeholder:text-slate"
                      />
                    </div>
                  </div>
                </div>

                {/* Variants Manager (optional) */}
                <div className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-ink">
                        {`Product Variants (${activeProduct.variants.length})`}
                      </p>
                      <p className="mt-0.5 text-[12px] text-slate">
                        Optional pack sizes (50 / 100 / 200 pcs), clasp colors, or product options.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addVariant(activeProduct)}
                      className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
                    >
                      + Add Variant
                    </button>
                  </div>

                  {activeProduct.variants.length > 0 && (
                    <div className="space-y-3">
                      {activeProduct.variants.map((variant, vIdx) => {
                        const effectiveSen = computeEffectivePriceSen(
                          activeProduct.priceSen,
                          variant.priceAdjustmentSen
                        );
                        return (
                          <div
                            key={variant.variantId}
                            className="rounded-[10px] border border-hairline-silver bg-gallery-white p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[12px] font-semibold text-slate">
                                {`Variant #${vIdx + 1}${
                                  effectiveSen !== null
                                    ? ` · Effective price: ${formatSenToMyr(effectiveSen)}`
                                    : ""
                                }`}
                              </span>
                              <div className="flex items-center gap-3">
                                <label className="inline-flex min-h-[44px] items-center gap-2 text-[13px] font-medium text-ink">
                                  <input
                                    type="checkbox"
                                    checked={variant.active}
                                    onChange={(e) =>
                                      updateVariant(activeProduct, vIdx, {
                                        active: e.target.checked,
                                      })
                                    }
                                    className="h-4 w-4 accent-ink"
                                  />
                                  Active
                                </label>
                                <button
                                  type="button"
                                  onClick={() => removeVariant(activeProduct, vIdx)}
                                  className="min-h-[44px] rounded-full px-3 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <BilingualTextField
                                label="Variant Name"
                                value={{
                                  en: variant.variantNameEn,
                                  ms: variant.variantNameMs,
                                }}
                                onChange={(val) =>
                                  updateVariant(activeProduct, vIdx, {
                                    variantNameEn: val.en,
                                    variantNameMs: val.ms,
                                  })
                                }
                              />
                              <div>
                                <label
                                  htmlFor={`var-sku-${variant.variantId}`}
                                  className="mb-1.5 block text-[13px] font-medium text-ink"
                                >
                                  Variant SKU (unique)
                                </label>
                                <input
                                  id={`var-sku-${variant.variantId}`}
                                  type="text"
                                  value={variant.sku}
                                  onChange={(e) =>
                                    updateVariant(activeProduct, vIdx, {
                                      sku: normalizeSku(e.target.value),
                                    })
                                  }
                                  className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] uppercase text-ink"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <MyrSenInput
                                key={`${variant.variantId}-adj`}
                                label="Price Adjustment (MYR)"
                                valueSen={variant.priceAdjustmentSen}
                                allowNegative
                                allowZero
                                placeholder="0.00"
                                onChangeSen={(nextAdj) =>
                                  updateVariant(activeProduct, vIdx, {
                                    priceAdjustmentSen: nextAdj ?? 0,
                                  })
                                }
                                hint="Added to base price (use 0.00, 5.00, or -2.00)."
                              />

                              <div>
                                <label
                                  htmlFor={`var-stock-${variant.variantId}`}
                                  className="mb-1.5 block text-[13px] font-medium text-ink"
                                >
                                  Variant Stock
                                </label>
                                <input
                                  id={`var-stock-${variant.variantId}`}
                                  type="number"
                                  min={0}
                                  step={1}
                                  value={variant.stockQuantity}
                                  onChange={(e) => {
                                    const parsed = Number.parseInt(e.target.value, 10);
                                    updateVariant(activeProduct, vIdx, {
                                      stockQuantity:
                                        Number.isFinite(parsed) && parsed >= 0
                                          ? parsed
                                          : 0,
                                    });
                                  }}
                                  className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] tabular-nums text-ink"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              <div>
                                <label
                                  htmlFor={`var-size-${variant.variantId}`}
                                  className="mb-1.5 block text-[12px] font-medium text-slate"
                                >
                                  Size Label (optional)
                                </label>
                                <input
                                  id={`var-size-${variant.variantId}`}
                                  type="text"
                                  value={variant.sizeLabel ?? ""}
                                  onChange={(e) =>
                                    updateVariant(activeProduct, vIdx, {
                                      sizeLabel: e.target.value || null,
                                    })
                                  }
                                  placeholder="e.g. 50 pcs, M"
                                  className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink placeholder:text-slate"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor={`var-color-${variant.variantId}`}
                                  className="mb-1.5 block text-[12px] font-medium text-slate"
                                >
                                  Colour Label (optional)
                                </label>
                                <input
                                  id={`var-color-${variant.variantId}`}
                                  type="text"
                                  value={variant.colorLabel ?? ""}
                                  onChange={(e) =>
                                    updateVariant(activeProduct, vIdx, {
                                      colorLabel: e.target.value || null,
                                    })
                                  }
                                  placeholder="e.g. Pastel Pink"
                                  className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink placeholder:text-slate"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor={`var-hex-${variant.variantId}`}
                                  className="mb-1.5 block text-[12px] font-medium text-slate"
                                >
                                  Colour Hex (optional)
                                </label>
                                <input
                                  id={`var-hex-${variant.variantId}`}
                                  type="text"
                                  value={variant.colorHex ?? ""}
                                  onChange={(e) =>
                                    updateVariant(activeProduct, vIdx, {
                                      colorHex: e.target.value.trim() || null,
                                    })
                                  }
                                  placeholder="#F4C2C2"
                                  className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] uppercase text-ink placeholder:text-slate"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Custom Options Manager (optional) */}
                <div className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-ink">
                        {`Custom Options (${activeProduct.customOptions.length})`}
                      </p>
                      <p className="mt-0.5 text-[12px] text-slate">
                        Optional custom name engraving or buyer instruction inputs on the product page.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addCustomOption(activeProduct)}
                      className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist"
                    >
                      + Add Custom Option
                    </button>
                  </div>

                  {activeProduct.customOptions.length > 0 && (
                    <div className="space-y-3">
                      {activeProduct.customOptions.map((opt, oIdx) => (
                        <div
                          key={opt.optionId}
                          className="rounded-[10px] border border-hairline-silver bg-gallery-white p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold text-slate">
                              {`Custom Option #${oIdx + 1}`}
                            </span>
                            <div className="flex items-center gap-3">
                              <label className="inline-flex min-h-[44px] items-center gap-2 text-[13px] font-medium text-ink">
                                <input
                                  type="checkbox"
                                  checked={opt.required}
                                  onChange={(e) =>
                                    updateCustomOption(activeProduct, oIdx, {
                                      required: e.target.checked,
                                    })
                                  }
                                  className="h-4 w-4 accent-ink"
                                />
                                Required
                              </label>
                              <button
                                type="button"
                                onClick={() => removeCustomOption(activeProduct, oIdx)}
                                className="min-h-[44px] rounded-full px-3 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor={`opt-type-${opt.optionId}`}
                                className="mb-1.5 block text-[13px] font-medium text-ink"
                              >
                                Field Type
                              </label>
                              <select
                                id={`opt-type-${opt.optionId}`}
                                value={opt.type}
                                onChange={(e) =>
                                  updateCustomOption(activeProduct, oIdx, {
                                    type: e.target.value as CustomOptionType,
                                  })
                                }
                                className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                              >
                                {CUSTOM_OPTION_TYPE_OPTIONS.map((t) => (
                                  <option key={t.value} value={t.value}>
                                    {t.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor={`opt-max-${opt.optionId}`}
                                className="mb-1.5 block text-[13px] font-medium text-ink"
                              >
                                Character Limit (1 to 500)
                              </label>
                              <input
                                id={`opt-max-${opt.optionId}`}
                                type="number"
                                min={1}
                                max={500}
                                step={1}
                                value={opt.maxLength}
                                onChange={(e) => {
                                  const parsed = Number.parseInt(e.target.value, 10);
                                  updateCustomOption(activeProduct, oIdx, {
                                    maxLength:
                                      Number.isFinite(parsed) && parsed >= 1
                                        ? Math.min(500, parsed)
                                        : 1,
                                  });
                                }}
                                className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] tabular-nums text-ink"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <BilingualTextField
                              label="Option Label"
                              value={{ en: opt.labelEn, ms: opt.labelMs }}
                              onChange={(val) =>
                                updateCustomOption(activeProduct, oIdx, {
                                  labelEn: val.en,
                                  labelMs: val.ms,
                                })
                              }
                            />
                            <BilingualTextField
                              label="Placeholder Text"
                              value={{
                                en: opt.placeholderEn,
                                ms: opt.placeholderMs,
                              }}
                              onChange={(val) =>
                                updateCustomOption(activeProduct, oIdx, {
                                  placeholderEn: val.en,
                                  placeholderMs: val.ms,
                                })
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Primary & Gallery Images */}
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="edit-prod-pos"
                        className="mb-1.5 block text-[13px] font-medium text-ink"
                      >
                        Primary Image Focus Position
                      </label>
                      <select
                        id="edit-prod-pos"
                        value={activeProduct.imagePosition ?? "object-center"}
                        onChange={(e) => {
                          const nextImages = activeProduct.images.map((img, i) =>
                            i === 0 ? { ...img, position: e.target.value } : img
                          );
                          updateProduct({
                            ...activeProduct,
                            imagePosition: e.target.value,
                            images: nextImages,
                          });
                        }}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                      >
                        {IMAGE_POSITIONS.map((pos) => (
                          <option key={pos.value} value={pos.value}>
                            {pos.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <ImageUploadField
                    label="Primary Product Image"
                    value={activeProduct.image}
                    onChange={(url) => {
                      const nextImages =
                        activeProduct.images.length > 0
                          ? activeProduct.images.map((img, i) =>
                              i === 0 ? { ...img, url } : img
                            )
                          : [
                              {
                                url,
                                altMs: activeProduct.nameMs,
                                altEn: activeProduct.nameEn,
                                width: 1200,
                                height: 896,
                              },
                            ];
                      updateProduct({
                        ...activeProduct,
                        image: url,
                        images: nextImages,
                      });
                    }}
                    prefix={activeProduct.id}
                    presets={PRODUCT_IMAGE_PRESETS}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13px] font-medium text-ink">
                      {`Additional Gallery Images (${Math.max(0, activeProduct.images.length - 1)})`}
                    </p>
                    {activeProduct.images.length < 8 && (
                      <button
                        type="button"
                        onClick={() => addGalleryImage(activeProduct)}
                        className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[12px] font-medium text-ink hover:bg-studio-mist"
                      >
                        + Add Gallery Image
                      </button>
                    )}
                  </div>

                  {activeProduct.images.slice(1).map((img, offsetIdx) => {
                    const realIdx = offsetIdx + 1;
                    return (
                      <div key={`gallery-${realIdx}`} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-semibold text-slate">
                            {`Gallery Image #${realIdx + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              removeGalleryImage(activeProduct, realIdx)
                            }
                            className="min-h-[44px] rounded-full px-3 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                          >
                            Remove Image
                          </button>
                        </div>
                        <ImageUploadField
                          label={`Image #${realIdx + 1}`}
                          value={img.url}
                          onChange={(url) =>
                            updateGalleryImage(activeProduct, realIdx, { url })
                          }
                          prefix={`${activeProduct.id}-g${realIdx}`}
                          presets={PRODUCT_IMAGE_PRESETS}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Bilingual Product Content */}
                <BilingualTextField
                  label="Product Name"
                  value={activeProduct.name}
                  onChange={(val) =>
                    updateProduct({
                      ...activeProduct,
                      name: val,
                      nameEn: val.en,
                      nameMs: val.ms,
                    })
                  }
                />

                <BilingualTextField
                  label="Status Label (optional, leave empty for none)"
                  value={activeProduct.launchTag ?? { ms: "", en: "" }}
                  onChange={(val) =>
                    updateProduct({
                      ...activeProduct,
                      launchTag: val.en.trim() || val.ms.trim() ? val : undefined,
                    })
                  }
                />

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <BilingualTextField
                    label="Fallback Price Display Text"
                    value={activeProduct.price}
                    onChange={(val) =>
                      updateProduct({ ...activeProduct, price: val })
                    }
                    hint="Shown when Purchase Mode is Studio Inquiry Only or MYR price is not set."
                  />
                  <BilingualTextField
                    label="Unit / Pack Note"
                    value={activeProduct.unit}
                    onChange={(val) =>
                      updateProduct({ ...activeProduct, unit: val })
                    }
                  />
                </div>

                <BilingualTextField
                  label="Product Description"
                  multiline
                  rows={3}
                  value={activeProduct.summary}
                  onChange={(val) =>
                    updateProduct({
                      ...activeProduct,
                      summary: val,
                      descriptionEn: val.en,
                      descriptionMs: val.ms,
                    })
                  }
                />

                <BilingualListField
                  label="Product Details (Detail Page & Modal)"
                  value={activeProduct.details}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, details: val })
                  }
                  itemLabel="Detail"
                />

                <div className="space-y-4">
                  <BilingualTextField
                    label={
                      draft.siteCopy.productsPage.specsLabels.material.en ||
                      "Material"
                    }
                    value={activeProduct.specs.material}
                    onChange={(val) =>
                      updateProduct({
                        ...activeProduct,
                        specs: { ...activeProduct.specs, material: val },
                      })
                    }
                  />
                  <BilingualTextField
                    label={
                      draft.siteCopy.productsPage.specsLabels.minimumOrder.en ||
                      "Minimum Order"
                    }
                    value={activeProduct.specs.minimumOrder}
                    onChange={(val) =>
                      updateProduct({
                        ...activeProduct,
                        specs: { ...activeProduct.specs, minimumOrder: val },
                      })
                    }
                  />
                  <BilingualTextField
                    label={
                      draft.siteCopy.productsPage.specsLabels.suitableFor.en ||
                      "Suitable For"
                    }
                    value={activeProduct.specs.suitableFor}
                    onChange={(val) =>
                      updateProduct({
                        ...activeProduct,
                        specs: { ...activeProduct.specs, suitableFor: val },
                      })
                    }
                  />
                </div>

                <BilingualTextField
                  label="Primary Image Alt Text"
                  value={activeProduct.imageAlt}
                  onChange={(val) => {
                    const nextImages = activeProduct.images.map((img, i) =>
                      i === 0 ? { ...img, altEn: val.en, altMs: val.ms } : img
                    );
                    updateProduct({
                      ...activeProduct,
                      imageAlt: val,
                      images: nextImages,
                    });
                  }}
                />
              </SectionCard>
            ) : (
              <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-10 text-center">
                <p className="text-[15px] font-medium text-slate">
                  Select a product on the left to edit, or add a new product.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this product?"
        description={
          pendingDelete
            ? `"${pendingDelete.nameEn || pendingDelete.nameMs}" will be removed from your draft. Save changes to update the live storefront.`
            : ""
        }
        confirmLabel="Yes, Delete"
        cancelLabel="Cancel"
        onConfirm={confirmDeleteProduct}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
