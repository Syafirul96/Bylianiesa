"use client";

import { useMemo, useState } from "react";
import type { Locale, ProductCategory, ProductItem } from "@/data/products";
import type { CmsContent } from "@/lib/cmsTypes";
import {
  BilingualListField,
  BilingualTextField,
  ConfirmDialog,
  ImageUploadField,
  SectionCard,
  SingleTextField,
} from "./AdminFieldPrimitives";

const CATEGORY_OPTIONS: ProductCategory[] = [
  "charms",
  "keychain",
  "diy-hardware",
  "custom",
];

const PRODUCT_IMAGE_PRESETS = [
  { label: "Keychain Custom", url: "/images/products/custom-keychain.jpg" },
  { label: "Charm Kartun", url: "/images/products/charms-pack.jpg" },
  { label: "Lobster Clasp", url: "/images/products/lobster-clasps.jpg" },
  { label: "Manik & DIY", url: "/images/products/diy-beads-kit.jpg" },
  { label: "Keychain Siap", url: "/images/products/craft-atelier.jpg" },
  { label: "Studio Live", url: "/images/products/tiktok-live-studio.jpg" },
];

const IMAGE_POSITIONS = [
  { value: "object-center", ms: "Tengah (Default)", en: "Center (Default)" },
  { value: "object-right", ms: "Kanan", en: "Right" },
  { value: "object-left", ms: "Kiri", en: "Left" },
  { value: "object-top", ms: "Atas", en: "Top" },
  { value: "object-bottom", ms: "Bawah", en: "Bottom" },
];

export function AdminProductsSection({
  draft,
  lang,
  onChange,
}: {
  draft: CmsContent;
  lang: Locale;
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
        item.name.ms.toLowerCase().includes(q) ||
        item.name.en.toLowerCase().includes(q) ||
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
    const newId = `produk-${Date.now()}`;
    const newItem: ProductItem = {
      id: newId,
      category: "charms",
      featured: draft.products.length === 0,
      launchTag: { ms: "Stok Baharu", en: "New Stock" },
      name: { ms: "Produk Baharu", en: "New Product" },
      price: { ms: "Harga di TikTok Live", en: "Live Price on TikTok" },
      unit: {
        ms: "Pilih corak semasa TikTok Live",
        en: "Pick designs during TikTok Live",
      },
      image: "/images/products/charms-pack.jpg",
      imageWidth: 1200,
      imageHeight: 896,
      imagePosition: "object-center",
      imageAlt: {
        ms: "Gambar produk Bylianiesa",
        en: "Bylianiesa product photograph",
      },
      summary: {
        ms: "Penerangan ringkas produk yang tersedia dalam sesi TikTok Live Bylianiesa.",
        en: "Short overview of this item featured during Bylianiesa TikTok Live sessions.",
      },
      details: {
        ms: ["Boleh dilihat secara langsung di depan kamera TikTok Live"],
        en: ["Inspected up close on camera during TikTok Live"],
      },
      specs: {
        material: { ms: "Resin / Aloi pilihan", en: "Selected resin / alloy" },
        minimumOrder: { ms: "1 unit / pek di Live", en: "1 piece / pack in Live" },
        suitableFor: {
          ms: "Projek DIY, keychain, dan hadiah",
          en: "DIY builds, keychains, and gifts",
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="flex flex-wrap gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "catalog"}
            onClick={() => setViewMode("catalog")}
            className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium transition-colors ${
              viewMode === "catalog"
                ? "bg-ink text-gallery-white"
                : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
            }`}
          >
            {lang === "ms"
              ? `Senarai Produk (${draft.products.length})`
              : `Product Catalog (${draft.products.length})`}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "page-copy"}
            onClick={() => setViewMode("page-copy")}
            className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium transition-colors ${
              viewMode === "page-copy"
                ? "bg-ink text-gallery-white"
                : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
            }`}
          >
            {lang === "ms" ? "Teks Halaman Produk" : "Products Page Copy"}
          </button>
        </div>

        <button
          type="button"
          onClick={addProduct}
          className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue"
        >
          {lang === "ms" ? "+ Tambah Produk" : "+ Add Product"}
        </button>
      </div>

      {viewMode === "page-copy" ? (
        <SectionCard
          title={lang === "ms" ? "Teks Halaman /products" : "/products Page Copy"}
          description={
            lang === "ms"
              ? "Sunting tajuk utama, pengenalan, nota postage, dan nama kategori."
              : "Edit page heading, intro, postage note, and category labels."
          }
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
            label={lang === "ms" ? "Tajuk Utama" : "Heading"}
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
            label={lang === "ms" ? "Pengenalan" : "Introduction"}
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
            label={lang === "ms" ? "Nota Postage" : "Postage Note"}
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
                label={`${lang === "ms" ? "Kategori" : "Category"}: ${catKey}`}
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
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-5">
            <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-5">
              <label
                htmlFor="admin-product-search"
                className="mb-1.5 block text-[13px] font-medium text-ink"
              >
                {lang === "ms" ? "Cari produk" : "Search products"}
              </label>
              <input
                id="admin-product-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  lang === "ms" ? "Taip nama produk..." : "Type product name..."
                }
                className="min-h-[44px] w-full rounded-[980px] border border-steel bg-gallery-white px-4 text-[14px] text-ink placeholder:text-slate"
              />

              <div className="mt-3 flex flex-wrap gap-1.5">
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
                    {draft.siteCopy.productsPage.categories[cat][lang]}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-2.5">
                {draft.products.length === 0 ? (
                  <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-6 text-center">
                    <p className="text-[14px] font-medium text-ink">
                      {lang === "ms"
                        ? "Belum ada produk dalam katalog."
                        : "No products in catalog yet."}
                    </p>
                    <button
                      type="button"
                      onClick={addProduct}
                      className="mt-3 min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white"
                    >
                      {lang === "ms" ? "Tambah produk pertama" : "Add first product"}
                    </button>
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <p className="rounded-[20px] bg-studio-mist p-4 text-center text-[13px] text-slate">
                    {lang === "ms"
                      ? "Tiada produk sepadan dengan penapis ini."
                      : "No products match that filter."}
                  </p>
                ) : (
                  filteredProducts.map((item) => {
                    const globalIndex = draft.products.findIndex(
                      (p) => p.id === item.id
                    );
                    const isSelected = editingId === item.id;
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
                            alt={item.imageAlt[lang]}
                            width={80}
                            height={60}
                            className="h-14 w-18 shrink-0 rounded-[10px] bg-studio-mist object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-semibold text-slate">
                                {draft.siteCopy.productsPage.categories[item.category][lang]}
                              </span>
                              {item.featured && (
                                <span className="text-[11px] font-semibold text-launch-orange">
                                  {lang === "ms" ? "Spotlight" : "Featured"}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditingId(item.id)}
                              className="mt-0.5 block w-full text-left text-[14px] font-semibold text-ink hover:text-apple-blue"
                            >
                              {item.name[lang]}
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline-silver pt-2.5">
                          <div className="flex gap-1">
                            <button
                              type="button"
                              disabled={globalIndex <= 0}
                              onClick={() => moveProduct(globalIndex, -1)}
                              aria-label={lang === "ms" ? "Naikkan urutan" : "Move up"}
                              className="min-h-[44px] rounded-full border border-hairline-silver px-3 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
                            >
                              {lang === "ms" ? "Naik" : "Up"}
                            </button>
                            <button
                              type="button"
                              disabled={globalIndex >= draft.products.length - 1}
                              onClick={() => moveProduct(globalIndex, 1)}
                              aria-label={lang === "ms" ? "Turunkan urutan" : "Move down"}
                              className="min-h-[44px] rounded-full border border-hairline-silver px-3 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
                            >
                              {lang === "ms" ? "Turun" : "Down"}
                            </button>
                          </div>

                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingId(item.id)}
                              className="min-h-[44px] rounded-full border border-steel px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
                            >
                              {lang === "ms" ? "Sunting" : "Edit"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(item)}
                              className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                            >
                              {lang === "ms" ? "Padam" : "Delete"}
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
                title={activeProduct.name[lang]}
                description={`${lang === "ms" ? "ID Produk:" : "Product ID:"} ${activeProduct.id}`}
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
                    {activeProduct.featured
                      ? lang === "ms"
                        ? "Spotlight Aktif"
                        : "Featured Active"
                      : lang === "ms"
                        ? "Jadikan Spotlight"
                        : "Set as Featured"}
                  </button>
                }
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit-prod-category"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Kategori" : "Category"}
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
                          {draft.siteCopy.productsPage.categories[cat][lang]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-prod-pos"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Posisi Fokus Gambar" : "Image Focal Position"}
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
                          {pos[lang]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <ImageUploadField
                  label={lang === "ms" ? "Gambar Produk" : "Product Image"}
                  value={activeProduct.image}
                  onChange={(url) =>
                    updateProduct({ ...activeProduct, image: url })
                  }
                  lang={lang}
                  prefix={activeProduct.id}
                  presets={PRODUCT_IMAGE_PRESETS}
                />

                <BilingualTextField
                  label={lang === "ms" ? "Nama Produk" : "Product Name"}
                  value={activeProduct.name}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, name: val })
                  }
                />

                <BilingualTextField
                  label={
                    lang === "ms"
                      ? "Label Status Kecil (Launch Tag - pilihan, kosongkan jika tiada)"
                      : "Launch Tag (optional, leave blank to hide)"
                  }
                  value={activeProduct.launchTag ?? { ms: "", en: "" }}
                  onChange={(val) =>
                    updateProduct({
                      ...activeProduct,
                      launchTag: val.ms.trim() || val.en.trim() ? val : undefined,
                    })
                  }
                />

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <BilingualTextField
                    label={lang === "ms" ? "Paparan Harga / Live" : "Price Label"}
                    value={activeProduct.price}
                    onChange={(val) =>
                      updateProduct({ ...activeProduct, price: val })
                    }
                  />
                  <BilingualTextField
                    label={lang === "ms" ? "Unit / Nota Pek" : "Unit / Pack Note"}
                    value={activeProduct.unit}
                    onChange={(val) =>
                      updateProduct({ ...activeProduct, unit: val })
                    }
                  />
                </div>

                <BilingualTextField
                  label={lang === "ms" ? "Ringkasan Produk" : "Summary"}
                  multiline
                  rows={3}
                  value={activeProduct.summary}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, summary: val })
                  }
                />

                <BilingualListField
                  label={lang === "ms" ? "Butiran Produk (Modal)" : "Product Details"}
                  value={activeProduct.details}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, details: val })
                  }
                  lang={lang}
                  itemLabel={lang === "ms" ? "Butiran" : "Detail"}
                />

                <div className="space-y-4">
                  <BilingualTextField
                    label={draft.siteCopy.productsPage.specsLabels.material[lang]}
                    value={activeProduct.specs.material}
                    onChange={(val) =>
                      updateProduct({
                        ...activeProduct,
                        specs: { ...activeProduct.specs, material: val },
                      })
                    }
                  />
                  <BilingualTextField
                    label={draft.siteCopy.productsPage.specsLabels.minimumOrder[lang]}
                    value={activeProduct.specs.minimumOrder}
                    onChange={(val) =>
                      updateProduct({
                        ...activeProduct,
                        specs: { ...activeProduct.specs, minimumOrder: val },
                      })
                    }
                  />
                  <BilingualTextField
                    label={draft.siteCopy.productsPage.specsLabels.suitableFor[lang]}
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
                  label={lang === "ms" ? "Teks Alt Gambar" : "Image Alt Text"}
                  value={activeProduct.imageAlt}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, imageAlt: val })
                  }
                />
              </SectionCard>
            ) : (
              <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-10 text-center">
                <p className="text-[15px] font-medium text-slate">
                  {lang === "ms"
                    ? "Pilih produk di sebelah kiri untuk disunting atau tambah produk baharu."
                    : "Select a product on the left to edit, or add a new product."}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={lang === "ms" ? "Padam produk ini?" : "Delete this product?"}
        description={
          pendingDelete
            ? lang === "ms"
              ? `Produk "${pendingDelete.name.ms}" akan dikeluarkan daripada senarai draf. Simpan perubahan untuk mengemas kini laman web.`
              : `"${pendingDelete.name.en}" will be removed from your draft catalog. Save changes to update the live storefront.`
            : ""
        }
        confirmLabel={lang === "ms" ? "Ya, Padam" : "Yes, Delete"}
        cancelLabel={lang === "ms" ? "Batal" : "Cancel"}
        onConfirm={confirmDeleteProduct}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
