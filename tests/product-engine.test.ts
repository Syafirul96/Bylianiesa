import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  buildLegacySkuFromId,
  computeEffectiveCompareAtPriceSen,
  computeEffectivePriceSen,
  evaluateProductAvailability,
  formatSenToDecimalInput,
  formatSenToMyr,
  isProductLowStockForAdmin,
  isProductOutOfStockForAdmin,
  migrateLegacyProduct,
  parseMyrStringToSen,
  validateCustomOptionValues,
  validateStructuredProductCatalog,
  type LegacyProductSeed,
  type StructuredProduct,
} from "../src/lib/productEngine.ts";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  createSessionToken,
  isAdminConfigured,
  recordLoginFailure,
  verifyAdminCredentials,
  verifySameOrigin,
  verifySessionToken,
} from "../src/lib/adminAuthCore.ts";

function makeBaseProduct(overrides: Partial<StructuredProduct> = {}): StructuredProduct {
  const seed: LegacyProductSeed = {
    id: "test-charm-pack",
    category: "charms",
    featured: false,
    name: { ms: "Pek Charm Ujian", en: "Test Charm Pack" },
    price: { ms: "Harga di TikTok Live", en: "Live Price on TikTok" },
    unit: { ms: "Per pek", en: "Per pack" },
    image: "/images/products/charms-pack.jpg",
    imageWidth: 1200,
    imageHeight: 896,
    imageAlt: { ms: "Gambar charm ujian", en: "Test charm image" },
    summary: { ms: "Penerangan Bahasa Malaysia", en: "English product description" },
    details: { ms: ["Butiran 1"], en: ["Detail 1"] },
    specs: {
      material: { ms: "Resin", en: "Resin" },
      minimumOrder: { ms: "1 pek", en: "1 pack" },
      suitableFor: { ms: "Kraf DIY", en: "DIY crafts" },
    },
  };
  return {
    ...migrateLegacyProduct(seed),
    ...overrides,
  };
}

describe("1. MYR Integer Pricing (zero floating-point)", () => {
  it("parses exact MYR decimal strings into integer sen without float drift", () => {
    assert.deepEqual(parseMyrStringToSen("10.90"), { ok: true, value: 1090 });
    assert.deepEqual(parseMyrStringToSen("RM 19.99"), { ok: true, value: 1999 });
    assert.deepEqual(parseMyrStringToSen("0.10"), { ok: true, value: 10 });
    assert.deepEqual(parseMyrStringToSen("125"), { ok: true, value: 12500 });
    assert.deepEqual(parseMyrStringToSen("1,234.56"), { ok: true, value: 123456 });
    assert.deepEqual(parseMyrStringToSen(""), { ok: true, value: null });
  });

  it("rejects negative, zero (when disallowed), and invalid decimal formats", () => {
    assert.equal(parseMyrStringToSen("-5.00").ok, false);
    assert.equal(parseMyrStringToSen("0.00").ok, false);
    assert.equal(parseMyrStringToSen("10.999").ok, false);
    assert.equal(parseMyrStringToSen("abc").ok, false);
    assert.deepEqual(
      parseMyrStringToSen("-2.50", { allowNegative: true, allowZero: true }),
      { ok: true, value: -250 }
    );
    assert.deepEqual(
      parseMyrStringToSen("0.00", { allowNegative: true, allowZero: true }),
      { ok: true, value: 0 }
    );
  });

  it("formats integer sen back to MYR strings cleanly", () => {
    assert.equal(formatSenToMyr(1090), "RM 10.90");
    assert.equal(formatSenToMyr(1999), "RM 19.99");
    assert.equal(formatSenToMyr(50), "RM 0.50");
    assert.equal(formatSenToMyr(-250), "-RM 2.50");
    assert.equal(formatSenToMyr(500, { signed: true }), "+RM 5.00");
    assert.equal(formatSenToDecimalInput(1090), "10.90");
    assert.equal(formatSenToDecimalInput(null), "");
  });
});

describe("2. Variant Price Adjustments", () => {
  it("computes effective integer price and compare-at price accurately", () => {
    assert.equal(computeEffectivePriceSen(1090, 500), 1590);
    assert.equal(computeEffectivePriceSen(1090, -200), 890);
    assert.equal(computeEffectivePriceSen(1090, 0), 1090);
    assert.equal(computeEffectivePriceSen(null, 500), null);
    assert.equal(computeEffectivePriceSen(1000, -1000), null);
    assert.equal(computeEffectivePriceSen(1000, -1500), null);
    assert.equal(computeEffectiveCompareAtPriceSen(1500, 1590, 500), 2000);
    assert.equal(computeEffectiveCompareAtPriceSen(1000, 1090, 0), null);
  });

  it("rejects variant price adjustment that makes effective price <= 0", () => {
    const product = makeBaseProduct({
      priceSen: 500,
      purchaseMode: "direct_buy",
      variants: [
        {
          variantId: "v-bad",
          variantNameMs: "Saiz Kecil",
          variantNameEn: "Small Pack",
          sku: "BYL-TEST-SMALL",
          priceAdjustmentSen: -500,
          stockQuantity: 10,
          active: true,
        },
      ],
    });
    const res = validateStructuredProductCatalog([product], [product]);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.match(res.error, /non-positive price/i);
    }
  });
});

describe("3. SKU & Slug Uniqueness", () => {
  it("rejects duplicate product SKUs case-insensitively", () => {
    const p1 = makeBaseProduct({ id: "item-one", slug: "item-one", sku: "BYL-SAME-01" });
    const p2 = makeBaseProduct({ id: "item-two", slug: "item-two", sku: "byl-same-01" });
    const res = validateStructuredProductCatalog([p1, p2], [p1, p2]);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.match(res.error, /Duplicate SKU/i);
    }
  });

  it("rejects variant SKU colliding with another product or variant SKU", () => {
    const p1 = makeBaseProduct({
      id: "item-one",
      slug: "item-one",
      sku: "BYL-ITEM-1",
      variants: [
        {
          variantId: "var-50",
          variantNameMs: "50 pcs",
          variantNameEn: "50 pcs",
          sku: "BYL-ITEM-2",
          priceAdjustmentSen: 0,
          stockQuantity: 10,
          active: true,
        },
      ],
    });
    const p2 = makeBaseProduct({ id: "item-two", slug: "item-two", sku: "BYL-ITEM-2" });
    const res = validateStructuredProductCatalog([p1, p2], [p1, p2]);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.match(res.error, /Duplicate SKU/i);
    }
  });

  it("rejects duplicate slugs and invalid slug formats", () => {
    const p1 = makeBaseProduct({ id: "item-one", slug: "pastel-clasp", sku: "BYL-A1" });
    const p2 = makeBaseProduct({ id: "item-two", slug: "pastel-clasp", sku: "BYL-A2" });
    const dup = validateStructuredProductCatalog([p1, p2], [p1, p2]);
    assert.equal(dup.ok, false);
    if (!dup.ok) {
      assert.match(dup.error, /Duplicate slug/i);
    }

    const badSlug = makeBaseProduct({ id: "item-three", slug: "Bad Slug!!", sku: "BYL-A3" });
    const invalid = validateStructuredProductCatalog([badSlug], [badSlug]);
    assert.equal(invalid.ok, false);
    if (!invalid.ok) {
      assert.match(invalid.error, /Invalid slug/i);
    }
  });
});

describe("4. Purchase Mode & Pricing Validation", () => {
  it("validates direct_buy, live_only, and both modes and rejects invalid modes", () => {
    const validModes = ["direct_buy", "live_only", "both"] as const;
    for (const mode of validModes) {
      const p = makeBaseProduct({ purchaseMode: mode });
      const res = validateStructuredProductCatalog([p], [p]);
      assert.equal(res.ok, true);
    }

    const bad = makeBaseProduct({
      purchaseMode: "invalid_mode" as unknown as StructuredProduct["purchaseMode"],
    });
    const res = validateStructuredProductCatalog([bad], [bad]);
    assert.equal(res.ok, false);
  });

  it("keeps products with unknown prices (priceSen = null) non-purchasable on website", () => {
    const unpricedDirect = makeBaseProduct({
      purchaseMode: "direct_buy",
      priceSen: null,
      stockQuantity: 20,
      status: "active",
    });
    const avail = evaluateProductAvailability(unpricedDirect);
    assert.equal(avail.state, "price_unset");
    assert.equal(avail.websitePurchasable, false);
    assert.equal(avail.tiktokLiveAvailable, false);

    const unpricedHybrid = makeBaseProduct({
      purchaseMode: "both",
      priceSen: null,
      stockQuantity: 20,
      status: "active",
    });
    const hybridAvail = evaluateProductAvailability(unpricedHybrid);
    assert.equal(hybridAvail.state, "price_unset");
    assert.equal(hybridAvail.websitePurchasable, false);
    assert.equal(hybridAvail.tiktokLiveAvailable, true);
  });

  it("rejects floating-point priceSen and invalid compareAtPriceSen", () => {
    const floatPrice = makeBaseProduct({ priceSen: 10.9 });
    assert.equal(validateStructuredProductCatalog([floatPrice], [floatPrice]).ok, false);

    const lowCompare = makeBaseProduct({ priceSen: 1500, compareAtPriceSen: 1200 });
    assert.equal(validateStructuredProductCatalog([lowCompare], [lowCompare]).ok, false);

    const orphanCompare = makeBaseProduct({ priceSen: null, compareAtPriceSen: 1500 });
    assert.equal(validateStructuredProductCatalog([orphanCompare], [orphanCompare]).ok, false);
  });
});

describe("5. Variants, Custom Options & Inventory Rules", () => {
  it("supports optional variants (0 variants) and multi-variant pack/color setups", () => {
    const noVariants = makeBaseProduct({ variants: [] });
    assert.equal(validateStructuredProductCatalog([noVariants], [noVariants]).ok, true);

    const withVariants = makeBaseProduct({
      purchaseMode: "both",
      priceSen: 1500,
      variants: [
        {
          variantId: "pack-50",
          variantNameMs: "Pek 50 pcs",
          variantNameEn: "50 pcs Pack",
          sku: "BYL-PACK-50",
          priceAdjustmentSen: 0,
          stockQuantity: 12,
          active: true,
        },
        {
          variantId: "pack-100",
          variantNameMs: "Pek 100 pcs",
          variantNameEn: "100 pcs Pack",
          sku: "BYL-PACK-100",
          priceAdjustmentSen: 1200,
          stockQuantity: 0,
          active: true,
        },
      ],
    });
    const res = validateStructuredProductCatalog([withVariants], [withVariants]);
    assert.equal(res.ok, true);

    const avail50 = evaluateProductAvailability(withVariants, withVariants.variants[0]);
    assert.equal(avail50.websitePurchasable, true);
    assert.equal(avail50.effectivePriceSen, 1500);
    assert.equal(avail50.state, "in_stock");

    const avail100 = evaluateProductAvailability(withVariants, withVariants.variants[1]);
    assert.equal(avail100.websitePurchasable, false);
    assert.equal(avail100.effectivePriceSen, 2700);
    assert.equal(avail100.state, "out_of_stock");
  });

  it("validates custom options schema and customer-submitted values", () => {
    const product = makeBaseProduct({
      customOptions: [
        {
          optionId: "custom-name",
          type: "custom_name",
          labelMs: "Nama Ukiran",
          labelEn: "Engraved Name",
          placeholderMs: "Contoh: Aina",
          placeholderEn: "e.g. Aina",
          maxLength: 12,
          required: true,
        },
        {
          optionId: "notes",
          type: "instructions",
          labelMs: "Nota Tambahan",
          labelEn: "Extra Instructions",
          placeholderMs: "Warna pilihan",
          placeholderEn: "Color preference",
          maxLength: 100,
          required: false,
        },
      ],
    });
    assert.equal(validateStructuredProductCatalog([product], [product]).ok, true);

    // Missing required custom name fails
    const missingReq = validateCustomOptionValues(product.customOptions, {
      "custom-name": "   ",
      notes: "Pink pastel",
    });
    assert.equal(missingReq.ok, false);
    assert.ok(missingReq.errors["custom-name"]);

    // Exceeding maxLength fails
    const tooLong = validateCustomOptionValues(product.customOptions, {
      "custom-name": "VeryLongNameOverTwelveChars",
    });
    assert.equal(tooLong.ok, false);
    assert.ok(tooLong.errors["custom-name"]);

    // Valid values pass and strip control characters
    const valid = validateCustomOptionValues(product.customOptions, {
      "custom-name": "  Aina\u0000 ",
      notes: "",
    });
    assert.equal(valid.ok, true);
    assert.equal(valid.sanitized["custom-name"], "Aina");
    assert.equal(valid.sanitized.notes, "");
  });

  it("rejects negative stock and tracks low-stock and out-of-stock states accurately", () => {
    const negStock = makeBaseProduct({ stockQuantity: -1 });
    assert.equal(validateStructuredProductCatalog([negStock], [negStock]).ok, false);

    const lowStockProd = makeBaseProduct({
      purchaseMode: "direct_buy",
      priceSen: 990,
      stockQuantity: 3,
      lowStockThreshold: 5,
    });
    assert.equal(evaluateProductAvailability(lowStockProd).state, "low_stock");
    assert.equal(isProductLowStockForAdmin(lowStockProd), true);
    assert.equal(isProductOutOfStockForAdmin(lowStockProd), false);

    const outProd = makeBaseProduct({
      purchaseMode: "direct_buy",
      priceSen: 990,
      stockQuantity: 0,
      lowStockThreshold: 5,
    });
    assert.equal(evaluateProductAvailability(outProd).state, "out_of_stock");
    assert.equal(isProductOutOfStockForAdmin(outProd), true);

    const draftProd = makeBaseProduct({
      status: "draft",
      purchaseMode: "direct_buy",
      priceSen: 990,
      stockQuantity: 10,
    });
    assert.equal(evaluateProductAvailability(draftProd).state, "inactive");
    assert.equal(evaluateProductAvailability(draftProd).websitePurchasable, false);
  });
});

describe("6. Legacy Product Compatibility & Bilingual Integrity", () => {
  it("migrates legacy products safely without inventing prices or stock", () => {
    const legacy = migrateLegacyProduct({
      id: "custom-acrylic-keychain",
      category: "custom",
      featured: true,
      name: {
        ms: "Keychain Akrilik & Tag Nama Custom",
        en: "Custom Acrylic Character & Name Tag Keychain",
      },
      price: { ms: "Harga di TikTok Live", en: "Live Price on TikTok" },
      unit: { ms: "Pilih di Live", en: "Pick in Live" },
      image: "/images/products/custom-keychain.jpg",
      imageWidth: 1200,
      imageHeight: 896,
      imageAlt: { ms: "Keychain custom", en: "Custom keychain" },
      summary: { ms: "Ringkasan BM", en: "English summary" },
      details: { ms: ["Satu"], en: ["One"] },
      specs: {
        material: { ms: "Akrilik", en: "Acrylic" },
        minimumOrder: { ms: "1 unit", en: "1 piece" },
        suitableFor: { ms: "Hadiah", en: "Gifts" },
      },
    });

    assert.equal(legacy.slug, "custom-acrylic-keychain");
    assert.equal(legacy.sku, buildLegacySkuFromId("custom-acrylic-keychain"));
    assert.equal(legacy.priceSen, null);
    assert.equal(legacy.compareAtPriceSen, null);
    assert.equal(legacy.stockQuantity, 0);
    assert.equal(legacy.purchaseMode, "live_only");
    assert.equal(legacy.status, "active");
    assert.equal(legacy.nameMs, "Keychain Akrilik & Tag Nama Custom");
    assert.equal(legacy.nameEn, "Custom Acrylic Character & Name Tag Keychain");
    assert.equal(legacy.descriptionMs, "Ringkasan BM");
    assert.equal(legacy.descriptionEn, "English summary");
    assert.equal(legacy.images.length, 1);

    const validated = validateStructuredProductCatalog([legacy], [legacy]);
    assert.equal(validated.ok, true);
  });
});

describe("7. Admin Authorization & Security", () => {
  const envBackup: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of [
      "ADMIN_USERNAME",
      "ADMIN_PASSWORD",
      "ADMIN_PASSWORD_HASH",
      "ADMIN_SESSION_SECRET",
    ]) {
      envBackup[key] = process.env[key];
    }
    process.env.ADMIN_USERNAME = "testadmin";
    process.env.ADMIN_PASSWORD = "StrongTestPassword!123";
    delete process.env.ADMIN_PASSWORD_HASH;
    process.env.ADMIN_SESSION_SECRET = "a-very-strong-test-session-secret-0123456789";
  });

  afterEach(() => {
    clearLoginFailures("test-ip-key");
    for (const [key, val] of Object.entries(envBackup)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  });

  it("verifies admin credentials with plaintext and scrypt hash", () => {
    assert.equal(isAdminConfigured(), true);
    assert.equal(verifyAdminCredentials("testadmin", "StrongTestPassword!123"), true);
    assert.equal(verifyAdminCredentials("testadmin", "wrong-pass"), false);
    assert.equal(verifyAdminCredentials("wronguser", "StrongTestPassword!123"), false);

    const salt = crypto.randomBytes(16);
    const derived = crypto.scryptSync("HashedPass!456", salt, 32);
    process.env.ADMIN_PASSWORD_HASH = `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
    delete process.env.ADMIN_PASSWORD;

    assert.equal(verifyAdminCredentials("testadmin", "HashedPass!456"), true);
    assert.equal(verifyAdminCredentials("testadmin", "StrongTestPassword!123"), false);
  });

  it("signs and verifies session tokens and rejects tampered tokens", () => {
    const token = createSessionToken("testadmin");
    const verified = verifySessionToken(token);
    assert.equal(verified.valid, true);
    if (verified.valid) {
      assert.equal(verified.username, "testadmin");
    }

    const tampered = `${token.slice(0, -3)}xxx`;
    assert.equal(verifySessionToken(tampered).valid, false);
    assert.equal(verifySessionToken("invalid.token.parts").valid, false);
    assert.equal(verifySessionToken(undefined).valid, false);
  });

  it("enforces same-origin CSRF checks and login lockout", () => {
    const goodReq = new Request("https://bylianiesa.vercel.app/api/admin/products", {
      method: "PUT",
      headers: {
        host: "bylianiesa.vercel.app",
        origin: "https://bylianiesa.vercel.app",
        "sec-fetch-site": "same-origin",
      },
    });
    assert.equal(verifySameOrigin(goodReq), true);

    const crossSiteReq = new Request("https://bylianiesa.vercel.app/api/admin/products", {
      method: "PUT",
      headers: {
        host: "bylianiesa.vercel.app",
        origin: "https://evil.example.com",
        "sec-fetch-site": "cross-site",
      },
    });
    assert.equal(verifySameOrigin(crossSiteReq), false);

    for (let i = 0; i < 8; i += 1) {
      recordLoginFailure("test-ip-key");
    }
    const rate = checkLoginRateLimit("test-ip-key");
    assert.equal(rate.allowed, false);
    assert.ok(rate.retryAfterSec > 0);
  });
});
