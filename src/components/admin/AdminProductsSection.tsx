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
  { label: "Keychain Custom", url: "/images/products/custom-keychain.jpg" },
  { label: "Charm Kartun", url: "/images/products/charms-pack.jpg" },
  { label: "Lobster Clasp", url: "/images/products/lobster-clasps.jpg" },
  { label: "Manik & DIY", url: "/images/products/diy-beads-kit.jpg" },
  { label: "Keychain Siap", url: "/images/products/craft-atelier.jpg" },
  { label: "Studio Live", url: "/images/products/tiktok-live-studio.jpg" },
];

const IMAGE_POSITIONS = [
  { value: "object-center", label: "Tengah (Default)" },
  { value: "object-right", label: "Kanan" },
  { value: "object-left", label: "Kiri" },
  { value: "object-top", label: "Atas" },
  { value: "object-bottom", label: "Bawah" },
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
      launchTag: { ms: "Stok Baharu", en: "" },
      name: { ms: "Produk Baharu", en: "" },
      price: { ms: "Harga di TikTok Live", en: "" },
      unit: {
        ms: "Pilih corak semasa TikTok Live",
        en: "",
      },
      image: "/images/products/charms-pack.jpg",
      imageWidth: 1200,
      imageHeight: 896,
      imagePosition: "object-center",
      imageAlt: {
        ms: "Gambar produk Bylianiesa",
        en: "",
      },
      summary: {
        ms: "Penerangan ringkas produk yang tersedia dalam sesi TikTok Live Bylianiesa.",
        en: "",
      },
      details: {
        ms: ["Boleh dilihat secara langsung di depan kamera TikTok Live"],
        en: ["Boleh dilihat secara langsung di depan kamera TikTok Live"],
      },
      specs: {
        material: { ms: "Resin / Aloi pilihan", en: "" },
        minimumOrder: { ms: "1 unit / pek di Live", en: "" },
        suitableFor: {
          ms: "Projek DIY, keychain, dan hadiah",
          en: "",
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
        <div role="tablist" aria-label="Paparan Produk" className="flex flex-wrap gap-2">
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
            {`Senarai Produk (${draft.products.length})`}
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
            Teks Halaman Produk
          </button>
        </div>

        <button
          type="button"
          onClick={addProduct}
          className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue"
        >
          + Tambah Produk
        </button>
      </div>

      {viewMode === "page-copy" ? (
        <div
          id="products-panel-page-copy"
          role="tabpanel"
          aria-labelledby="products-tab-page-copy"
        >
          <SectionCard
            title="Teks Halaman /products"
            description="Sunting tajuk utama, pengenalan, nota postage, dan nama kategori."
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
              label="Tajuk Utama"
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
              label="Pengenalan"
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
              label="Nota Postage"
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
                  label={`Kategori (${catKey})`}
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
                Cari produk
              </label>
              <input
                id="admin-product-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Taip nama produk..."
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
                    {draft.siteCopy.productsPage.categories[cat].ms}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-2.5">
                {draft.products.length === 0 ? (
                  <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-6 text-center">
                    <p className="text-[14px] font-medium text-ink">
                      Belum ada produk dalam katalog.
                    </p>
                    <button
                      type="button"
                      onClick={addProduct}
                      className="mt-3 min-h-[44px] rounded-full bg-ink px-4 text-[13px] font-medium text-gallery-white"
                    >
                      Tambah produk pertama
                    </button>
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <p className="rounded-[20px] bg-studio-mist p-4 text-center text-[13px] text-slate">
                    Tiada produk sepadan dengan penapis ini.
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
                            alt={item.imageAlt.ms}
                            width={80}
                            height={60}
                            className="h-[54px] w-[72px] shrink-0 rounded-[10px] bg-studio-mist object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-semibold text-slate">
                                {draft.siteCopy.productsPage.categories[item.category].ms}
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
                              {item.name.ms}
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline-silver pt-2.5">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={globalIndex <= 0}
                              onClick={() => moveProduct(globalIndex, -1)}
                              aria-label={`Naikkan urutan ${item.name.ms}`}
                              className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
                            >
                              Naik
                            </button>
                            <button
                              type="button"
                              disabled={globalIndex >= draft.products.length - 1}
                              onClick={() => moveProduct(globalIndex, 1)}
                              aria-label={`Turunkan urutan ${item.name.ms}`}
                              className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
                            >
                              Turun
                            </button>
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(item.id)}
                              className="min-h-[44px] rounded-full border border-steel px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist"
                            >
                              Sunting
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(item)}
                              className="min-h-[44px] rounded-full border border-hairline-silver px-3.5 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                            >
                              Padam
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
                title={activeProduct.name.ms}
                description={`ID Produk: ${activeProduct.id}`}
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
                    {activeProduct.featured ? "Spotlight Aktif" : "Jadikan Spotlight"}
                  </button>
                }
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit-prod-category"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Kategori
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
                          {draft.siteCopy.productsPage.categories[cat].ms}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-prod-pos"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Posisi Fokus Gambar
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
                  label="Gambar Produk"
                  value={activeProduct.image}
                  onChange={(url) =>
                    updateProduct({ ...activeProduct, image: url })
                  }
                  prefix={activeProduct.id}
                  presets={PRODUCT_IMAGE_PRESETS}
                />

                <BilingualTextField
                  label="Nama Produk"
                  value={activeProduct.name}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, name: val })
                  }
                />

                <BilingualTextField
                  label="Label Status Kecil (Pilihan, kosongkan jika tiada)"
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
                    label="Paparan Harga / Live"
                    value={activeProduct.price}
                    onChange={(val) =>
                      updateProduct({ ...activeProduct, price: val })
                    }
                  />
                  <BilingualTextField
                    label="Unit / Nota Pek"
                    value={activeProduct.unit}
                    onChange={(val) =>
                      updateProduct({ ...activeProduct, unit: val })
                    }
                  />
                </div>

                <BilingualTextField
                  label="Ringkasan Produk"
                  multiline
                  rows={3}
                  value={activeProduct.summary}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, summary: val })
                  }
                />

                <BilingualListField
                  label="Butiran Produk (Modal)"
                  value={activeProduct.details}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, details: val })
                  }
                  itemLabel="Butiran"
                />

                <div className="space-y-4">
                  <BilingualTextField
                    label={draft.siteCopy.productsPage.specsLabels.material.ms}
                    value={activeProduct.specs.material}
                    onChange={(val) =>
                      updateProduct({
                        ...activeProduct,
                        specs: { ...activeProduct.specs, material: val },
                      })
                    }
                  />
                  <BilingualTextField
                    label={draft.siteCopy.productsPage.specsLabels.minimumOrder.ms}
                    value={activeProduct.specs.minimumOrder}
                    onChange={(val) =>
                      updateProduct({
                        ...activeProduct,
                        specs: { ...activeProduct.specs, minimumOrder: val },
                      })
                    }
                  />
                  <BilingualTextField
                    label={draft.siteCopy.productsPage.specsLabels.suitableFor.ms}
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
                  label="Teks Alt Gambar"
                  value={activeProduct.imageAlt}
                  onChange={(val) =>
                    updateProduct({ ...activeProduct, imageAlt: val })
                  }
                />
              </SectionCard>
            ) : (
              <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-10 text-center">
                <p className="text-[15px] font-medium text-slate">
                  Pilih produk di sebelah kiri untuk disunting atau tambah produk baharu.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Padam produk ini?"
        description={
          pendingDelete
            ? `Produk "${pendingDelete.name.ms}" akan dikeluarkan daripada senarai draf. Simpan perubahan untuk mengemas kini laman web.`
            : ""
        }
        confirmLabel="Ya, Padam"
        cancelLabel="Batal"
        onConfirm={confirmDeleteProduct}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
