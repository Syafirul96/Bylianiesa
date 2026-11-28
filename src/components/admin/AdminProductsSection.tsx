"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import type { ProductCategory, ProductItem } from "@/data/products";
import type { CmsContent } from "@/lib/cmsTypes";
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

const PRODUCT_IMAGE_PRESETS = [
  { label: "Custom Keychain", url: "/images/products/custom-keychain.jpg" },
  { label: "Cartoon Charms", url: "/images/products/charms-pack.jpg" },
  { label: "Lobster Clasp", url: "/images/products/lobster-clasps.jpg" },
  { label: "Beads & DIY", url: "/images/products/diy-beads-kit.jpg" },
  { label: "Ready Keychains", url: "/images/products/craft-atelier.jpg" },
  { label: "Live Studio", url: "/images/products/tiktok-live-studio.jpg" },
];

const IMAGE_POSITIONS = [
  { value: "object-center", label: "Center (Default)" },
  { value: "object-right", label: "Right" },
  { value: "object-left", label: "Left" },
  { value: "object-top", label: "Top" },
  { value: "object-bottom", label: "Bottom" },
];

export function AdminProductsSection({
  draft,
  onChange,
}: {
  draft: CmsContent;
  onChange: (next: CmsContent) => void;
}) {
  const [viewMode, setViewMode] = useState<"catalog" | "page-copy">("catalog");
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState<"all" | ProductCategory>("all");
  const [editingId, setEditingId] = useState<string | null>(
    draft.products[0]?.id ?? null
  );
  const [pendingDelete, setPendingDelete] = useState<ProductItem | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return draft.products.filter((item) => {
      if (filterCat !== "all" && item.category !== filterCat) return false;
      if (!q) return true;
      return (
        item.name.en.toLowerCase().includes(q) ||
        item.name.ms.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [draft.products, filterCat, search]);

  const activeProduct =
    draft.products.find((p) => p.id === editingId) ?? null;

  const updateProduct = (updated: ProductItem) => {
    onChange({
      ...draft,
      products: draft.products.map((p) => (p.id === updated.id ? updated : p)),
    });
  };

  const addProduct = () => {
    const newId = `product-${Date.now()}`;
    const newItem: ProductItem = {
      id: newId,
      category: "charms",
      featured: draft.products.length === 0,
      launchTag: { en: "New Stock", ms: "" },
      name: { en: "New Product", ms: "" },
      price: { en: "Live pricing on TikTok Live", ms: "" },
      unit: {
        en: "Choose designs during TikTok Live",
        ms: "",
      },
      image: "/images/products/charms-pack.jpg",
      imageWidth: 1200,
      imageHeight: 896,
      imagePosition: "object-center",
      imageAlt: {
        en: "Bylianiesa product photo",
        ms: "",
      },
      summary: {
        en: "Short description of this item featured during Bylianiesa TikTok Live.",
        ms: "",
      },
      details: {
        en: ["Shown up close on camera during TikTok Live"],
        ms: [""],
      },
      specs: {
        material: { en: "Selected resin / alloy", ms: "" },
        minimumOrder: { en: "1 unit / pack on Live", ms: "" },
        suitableFor: {
          en: "DIY crafts, keychains, and gifts",
          ms: "",
        },
      },
    };
    onChange({
      ...draft,
      products: [...draft.products, newItem],
    });
    setEditingId(newId);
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

  const handleModeKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      event.key === "ArrowRight" ||
      event.key === "ArrowLeft" ||
      event.key === "Home" ||
      event.key === "End"
    ) {
      event.preventDefault();
      const nextMode =
        event.key === "Home"
          ? "catalog"
          : event.key === "End"
            ? "page-copy"
            : viewMode === "catalog"
              ? "page-copy"
              : "catalog";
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
            {`Product List (${draft.products.length})`}
          </button>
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
        </div>

        <button
          type="button"
          onClick={addProduct}
          className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue"
        >
          + Add Product
        </button>
      </div>

      {viewMode === "page-copy" ? (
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
                Search products
              </label>
              <input
                id="admin-product-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Type a product name..."
                className="min-h-[44px] w-full rounded-[980px] border border-steel bg-gallery-white px-4 text-[14px] text-ink placeholder:text-slate"
              />

              <div className="mt-3 flex flex-wrap gap-2">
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
                    const displayName = item.name.en || item.name.ms;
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
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-semibold text-slate">
                                {draft.siteCopy.productsPage.categories[item.category].en ||
                                  draft.siteCopy.productsPage.categories[item.category].ms}
                              </span>
                              {item.featured && (
                                <span className="text-[11px] font-semibold text-launch-orange">
                                  Spotlight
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
                title={activeProduct.name.en || activeProduct.name.ms}
                description={`Product ID: ${activeProduct.id}`}
                actions={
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
                }
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit-prod-category"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Category
                    </label>
                    <select
                      id="edit-prod-category"
                      value={activeProduct.category}
                      onChange={(e) =>
                        updateProduct({
                          ...activeProduct,
                          category: e.target.value as ProductCategory,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                    >
                      {CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat} value={cat}>
                          {draft.siteCopy.productsPage.categories[cat].en ||
                            draft.siteCopy.productsPage.categories[cat].ms}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-prod-pos"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Image Focus Position
                    </label>
                    <select
                      id="edit-prod-pos"
                      value={activeProduct.imagePosition ?? "object-center"}
                      onChange={(e) =>
                        updateProduct({
                          ...activeProduct,
                          imagePosition: e.target.value,
                        })
                      }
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
                  label="Product Image"
                  value={activeProduct.image}
                  onChange={(url) =>
                    updateProduct({ ...activeProduct, image: url })
                  }
                  prefix={activeProduct.id}
                  presets={PRODUCT_IMAGE_PRESETS}
                />

                <BilingualTextField
                  label="Product Name"
                  value={activeProduct.name}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, name: val })
                  }
                />

                <BilingualTextField
                  label="Status Label (optional, leave empty for none)"
                  value={activeProduct.launchTag ?? { ms: "", en: "" }}
                  onChange={(val) =>
                    updateProduct({
                      ...activeProduct,
                      launchTag: val.en.trim() ? val : undefined,
                    })
                  }
                />

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <BilingualTextField
                    label="Price / Live Display"
                    value={activeProduct.price}
                    onChange={(val) =>
                      updateProduct({ ...activeProduct, price: val })
                    }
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
                  label="Product Summary"
                  multiline
                  rows={3}
                  value={activeProduct.summary}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, summary: val })
                  }
                />

                <BilingualListField
                  label="Product Details (Modal)"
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
                  label="Image Alt Text"
                  value={activeProduct.imageAlt}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, imageAlt: val })
                  }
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
            ? `"${pendingDelete.name.en || pendingDelete.name.ms}" will be removed from your draft. Save changes to update the live storefront.`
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
