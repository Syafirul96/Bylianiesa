import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildCatalogSearchParams,
  parseCatalogSearchParams,
  queryCatalogProducts,
} from "../src/lib/catalogQuery.ts";
import {
  buildDefaultCatalogCategories,
  validateCatalogCategories,
  type CatalogCategoryRecord,
} from "../src/lib/categoryEngine.ts";
import {
  computeDiscountPercentage,
  migrateLegacyProduct,
  validateStructuredProductCatalog,
  type StructuredProduct,
} from "../src/lib/productEngine.ts";

const TEST_CATEGORIES: CatalogCategoryRecord[] = [
  ...buildDefaultCatalogCategories(),
  {
    categoryId: "resin-charms",
    parentId: "charms",
    nameMs: "Charm Resin",
    nameEn: "Resin Charms",
    sortOrder: 4,
    active: true,
  },
  {
    categoryId: "acrylic-keychain",
    parentId: "keychain",
    nameMs: "Keychain Akrilik",
    nameEn: "Acrylic Keychains",
    sortOrder: 5,
    active: true,
  },
];

function makeProduct(overrides: Partial<StructuredProduct> & { id: string }): StructuredProduct {
  const base = migrateLegacyProduct({
    id: overrides.id,
    category: overrides.categoryId ?? "charms",
    subcategoryId: overrides.subcategoryId ?? null,
    name: {
      ms: overrides.nameMs ?? `Produk ${overrides.id}`,
      en: overrides.nameEn ?? `Product ${overrides.id}`,
    },
    price: { ms: "Harga di TikTok Live", en: "Live Price on TikTok" },
    unit: { ms: "1 pek", en: "1 pack" },
    image: "/images/products/charms-pack.jpg",
    imageWidth: 1200,
    imageHeight: 896,
    imageAlt: { ms: "Gambar produk", en: "Product image" },
    summary: { ms: "Ringkasan produk", en: "Product summary" },
    details: { ms: ["Butiran"], en: ["Detail"] },
    specs: {
      material: { ms: "Resin", en: "Resin" },
      minimumOrder: { ms: "1 unit", en: "1 piece" },
      suitableFor: { ms: "Hadiah", en: "Gifts" },
    },
    priceSen: overrides.priceSen ?? null,
    compareAtPriceSen: overrides.compareAtPriceSen ?? null,
    stockQuantity: overrides.stockQuantity ?? 10,
    purchaseMode: overrides.purchaseMode ?? "direct_buy",
    status: overrides.status ?? "active",
    featured: overrides.featured ?? false,
    newArrival: overrides.newArrival ?? false,
    bestSeller: overrides.bestSeller ?? false,
    popularityScore: overrides.popularityScore ?? 0,
    archivedAt: overrides.archivedAt ?? null,
    createdAt: overrides.createdAt ?? "2026-11-28T00:00:00.000Z",
    variants: overrides.variants ?? [],
  });
  return base;
}

const SAMPLE_PRODUCTS: StructuredProduct[] = [
  makeProduct({
    id: "p-charm-budget",
    nameMs: "Pek Charm Resin Comel",
    nameEn: "Cute Resin Charms Pack",
    categoryId: "charms",
    subcategoryId: "resin-charms",
    priceSen: 1500,
    compareAtPriceSen: 2000,
    stockQuantity: 25,
    purchaseMode: "direct_buy",
    bestSeller: true,
    popularityScore: 120,
    createdAt: "2026-11-20T00:00:00.000Z",
  }),
  makeProduct({
    id: "p-keychain-new",
    nameMs: "Keychain Akrilik Nama Pastel",
    nameEn: "Pastel Name Acrylic Keychain",
    categoryId: "keychain",
    subcategoryId: "acrylic-keychain",
    priceSen: 2800,
    stockQuantity: 12,
    purchaseMode: "both",
    newArrival: true,
    featured: true,
    popularityScore: 40,
    createdAt: "2026-11-29T00:00:00.000Z",
    variants: [
      {
        variantId: "v-pink-s",
        variantNameMs: "Merah Jambu / Saiz S",
        variantNameEn: "Pastel Pink / Size S",
        sku: "BYL-KC-PNK-S",
        priceAdjustmentSen: 0,
        stockQuantity: 5,
        sizeLabel: "S",
        colorLabel: "Pastel Pink",
        colorHex: "#F4C2C2",
        active: true,
      },
    ],
  }),
  makeProduct({
    id: "p-hardware-oos",
    nameMs: "Lobster Clasp Emas",
    nameEn: "Gold Lobster Clasp",
    categoryId: "diy-hardware",
    priceSen: 990,
    stockQuantity: 0,
    purchaseMode: "direct_buy",
    popularityScore: 80,
    createdAt: "2026-11-22T00:00:00.000Z",
  }),
  makeProduct({
    id: "p-live-custom",
    nameMs: "Tempahan Live Eksklusif",
    nameEn: "Exclusive Live Custom Order",
    categoryId: "custom",
    priceSen: null,
    stockQuantity: 0,
    purchaseMode: "live_only",
    createdAt: "2026-11-25T00:00:00.000Z",
  }),
  makeProduct({
    id: "p-archived",
    nameMs: "Produk Diarkibkan",
    nameEn: "Archived Product",
    categoryId: "charms",
    priceSen: 1200,
    stockQuantity: 5,
    purchaseMode: "direct_buy",
    status: "active",
    archivedAt: "2026-11-28T10:00:00.000Z",
  }),
];

describe("Catalog 2.0: Smart Search, Filter, Sort & Pagination", () => {
  it("excludes archived products and supports search by name, category, and variant colour", () => {
    const all = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams()),
      TEST_CATEGORIES
    );
    assert.equal(all.totalItems, 4);
    assert.equal(all.items.some((p) => p.id === "p-archived"), false);

    const byColor = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("q=Pastel+Pink")),
      TEST_CATEGORIES
    );
    assert.equal(byColor.totalItems, 1);
    assert.equal(byColor.items[0].id, "p-keychain-new");

    const bySubcatName = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("q=Resin+Charms")),
      TEST_CATEGORIES
    );
    assert.equal(bySubcatName.totalItems, 1);
    assert.equal(bySubcatName.items[0].id, "p-charm-budget");
  });

  it("filters accurately by category, subcategory, price range, availability, and badges", () => {
    const subFiltered = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(
        new URLSearchParams("category=charms&subcategory=resin-charms")
      ),
      TEST_CATEGORIES
    );
    assert.equal(subFiltered.totalItems, 1);
    assert.equal(subFiltered.items[0].id, "p-charm-budget");

    const priceFiltered = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("minPrice=10&maxPrice=20")),
      TEST_CATEGORIES
    );
    assert.equal(priceFiltered.totalItems, 1);
    assert.equal(priceFiltered.items[0].id, "p-charm-budget");

    const oosFiltered = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("availability=out_of_stock")),
      TEST_CATEGORIES
    );
    assert.equal(oosFiltered.totalItems, 1);
    assert.equal(oosFiltered.items[0].id, "p-hardware-oos");

    const liveOnly = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("availability=live_only")),
      TEST_CATEGORIES
    );
    assert.equal(liveOnly.totalItems, 1);
    assert.equal(liveOnly.items[0].id, "p-live-custom");

    const onSale = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("badge=discount")),
      TEST_CATEGORIES
    );
    assert.equal(onSale.totalItems, 1);
    assert.equal(computeDiscountPercentage(1500, 2000), 25);
  });

  it("sorts by newest, price low-to-high, price high-to-low, popularity, and paginates", () => {
    const newest = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("sort=newest")),
      TEST_CATEGORIES
    );
    assert.equal(newest.items[0].id, "p-keychain-new");

    const priceAsc = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("sort=price_asc")),
      TEST_CATEGORIES
    );
    assert.equal(priceAsc.items[0].id, "p-hardware-oos");
    assert.equal(priceAsc.items[1].id, "p-charm-budget");
    assert.equal(priceAsc.items[2].id, "p-keychain-new");
    // Unpriced live_only product sorts after priced items
    assert.equal(priceAsc.items[3].id, "p-live-custom");

    const priceDesc = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("sort=price_desc")),
      TEST_CATEGORIES
    );
    assert.equal(priceDesc.items[0].id, "p-keychain-new");

    const popular = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("sort=popularity")),
      TEST_CATEGORIES
    );
    assert.equal(popular.items[0].id, "p-charm-budget");

    const paged = queryCatalogProducts(
      SAMPLE_PRODUCTS,
      parseCatalogSearchParams(new URLSearchParams("page=2&pageSize=2")),
      TEST_CATEGORIES
    );
    assert.equal(paged.totalPages, 2);
    assert.equal(paged.page, 2);
    assert.equal(paged.items.length, 2);
  });

  it("round-trips shareable URL query parameters cleanly", () => {
    const built = buildCatalogSearchParams({
      q: "keychain",
      category: "keychain",
      subcategory: "acrylic-keychain",
      minPriceSen: 1050,
      maxPriceSen: 5000,
      availability: "website_buy",
      badge: "new_arrival",
      sort: "price_asc",
      page: 2,
    });
    const parsed = parseCatalogSearchParams(built);
    assert.equal(parsed.q, "keychain");
    assert.equal(parsed.category, "keychain");
    assert.equal(parsed.subcategory, "acrylic-keychain");
    assert.equal(parsed.minPriceSen, 1050);
    assert.equal(parsed.maxPriceSen, 5000);
    assert.equal(parsed.availability, "website_buy");
    assert.equal(parsed.badge, "new_arrival");
    assert.equal(parsed.sort, "price_asc");
    assert.equal(parsed.page, 2);
  });

  it("validates category/subcategory tree and variant colour hex codes", () => {
    const okCats = validateCatalogCategories(TEST_CATEGORIES);
    assert.equal(okCats.ok, true);

    const badParent = validateCatalogCategories([
      {
        categoryId: "sub-orphan",
        parentId: "does-not-exist",
        nameMs: "Orphan",
        nameEn: "Orphan",
        sortOrder: 0,
        active: true,
      },
    ]);
    assert.equal(badParent.ok, false);

    const badHex = validateStructuredProductCatalog(
      [
        {
          ...SAMPLE_PRODUCTS[1],
          variants: [
            {
              ...SAMPLE_PRODUCTS[1].variants[0],
              colorHex: "not-a-hex",
            },
          ],
        },
      ],
      SAMPLE_PRODUCTS
    );
    assert.equal(badHex.ok, false);
  });
});
