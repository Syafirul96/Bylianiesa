import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  addOrMergeCartItem,
  buildCartItemKey,
  parseStoredCartJson,
  removeCartItem,
  serializeStoredCart,
  updateCartItemQuantity,
  validateCartAgainstCatalog,
} from "../src/lib/cartEngine.ts";
import {
  migrateLegacyProduct,
  type StructuredProduct,
} from "../src/lib/productEngine.ts";
import {
  buildDefaultUnconfiguredShipping,
  calculateShippingQuote,
  isShippingConfigured,
  resolveStateFromMalaysiaPostcode,
  SABAH_SARAWAK_STATES,
  SEMENANJUNG_STATES,
  validateShippingConfig,
  type ShippingConfig,
} from "../src/lib/shippingEngine.ts";
import {
  checkDistributedLoginLockout,
  consumeRateLimit,
  resetMemoryRateLimitsForTest,
} from "../src/lib/rateLimit.ts";

function makeProduct(overrides: Partial<StructuredProduct> = {}): StructuredProduct {
  const base = migrateLegacyProduct({
    id: "pastel-clasp",
    category: "diy-hardware",
    name: { ms: "Lobster Clasp Pastel", en: "Pastel Lobster Clasp" },
    price: { ms: "Harga di TikTok Live", en: "Live Price on TikTok" },
    unit: { ms: "Per unit", en: "Per piece" },
    image: "/images/products/lobster-clasps.jpg",
    imageWidth: 1200,
    imageHeight: 896,
    imageAlt: { ms: "Clasp pastel", en: "Pastel clasp" },
    summary: { ms: "Cangkuk pastel", en: "Pastel clasp" },
    details: { ms: ["Kemas"], en: ["Sturdy"] },
    specs: {
      material: { ms: "Aloi", en: "Alloy" },
      minimumOrder: { ms: "1 unit", en: "1 piece" },
      suitableFor: { ms: "DIY", en: "DIY" },
    },
  });
  return {
    ...base,
    purchaseMode: "direct_buy",
    priceSen: 1090,
    stockQuantity: 10,
    status: "active",
    ...overrides,
  };
}

function makeConfiguredShipping(): ShippingConfig {
  return {
    zones: [
      {
        zoneId: "semenanjung",
        zoneKey: "semenanjung",
        nameMs: "Semenanjung Malaysia",
        nameEn: "Peninsular Malaysia",
        states: [...SEMENANJUNG_STATES],
        active: true,
        rates: [
          {
            rateId: "wm-standard",
            zoneId: "semenanjung",
            nameMs: "Pos Standard Semenanjung",
            nameEn: "Peninsular Standard Postage",
            rateSen: 800,
            freeShippingThresholdSen: 8000,
            minOrderSen: 0,
            maxOrderSen: null,
            active: true,
          },
        ],
      },
      {
        zoneId: "sabah-sarawak",
        zoneKey: "sabah_sarawak",
        nameMs: "Sabah & Sarawak",
        nameEn: "Sabah & Sarawak",
        states: [...SABAH_SARAWAK_STATES],
        active: true,
        rates: [
          {
            rateId: "em-standard",
            zoneId: "sabah-sarawak",
            nameMs: "Pos Standard Sabah & Sarawak",
            nameEn: "Sabah & Sarawak Standard Postage",
            rateSen: 1500,
            freeShippingThresholdSen: 15000,
            minOrderSen: 0,
            maxOrderSen: null,
            active: true,
          },
        ],
      },
    ],
    updatedAt: "2026-11-29T00:00:00.000Z",
  };
}

describe("Phase 2A: Cart Persistence & Quantity Limits", () => {
  it("persists only identifiers, options, and quantities and ignores tampered price fields", () => {
    const rawTampered = JSON.stringify({
      version: 1,
      items: [
        {
          productId: "pastel-clasp",
          variantId: "pink",
          customOptions: { name: "Aina" },
          quantity: 2,
          priceSen: 1, // tampered client field must be dropped
          subtotalSen: 2,
        },
      ],
    });
    const parsed = parseStoredCartJson(rawTampered);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].productId, "pastel-clasp");
    assert.equal(parsed[0].variantId, "pink");
    assert.equal(parsed[0].quantity, 2);
    assert.equal("priceSen" in parsed[0], false);
    assert.equal("subtotalSen" in parsed[0], false);

    const roundTrip = parseStoredCartJson(serializeStoredCart(parsed));
    assert.deepEqual(roundTrip, parsed);
  });

  it("merges identical selections, separates distinct custom options, and enforces stock/quantity limits", () => {
    const first = addOrMergeCartItem([], {
      productId: "custom-keychain",
      variantId: null,
      customOptions: { custom_name: "Aina" },
      quantity: 2,
      maxStock: 3,
    });
    assert.equal(first.items.length, 1);
    assert.equal(first.items[0].quantity, 2);
    assert.equal(first.clamped, false);

    // Adding 2 more clamps cleanly to stock cap 3
    const merged = addOrMergeCartItem(first.items, {
      productId: "custom-keychain",
      variantId: null,
      customOptions: { custom_name: "Aina" },
      quantity: 2,
      maxStock: 3,
    });
    assert.equal(merged.items.length, 1);
    assert.equal(merged.items[0].quantity, 3);
    assert.equal(merged.clamped, true);

    // Distinct custom option creates a separate cart line
    const separate = addOrMergeCartItem(merged.items, {
      productId: "custom-keychain",
      variantId: null,
      customOptions: { custom_name: "Hana" },
      quantity: 1,
      maxStock: 3,
    });
    assert.equal(separate.items.length, 2);

    // Setting quantity <= 0 removes item; removeCartItem deletes cleanly
    const reduced = updateCartItemQuantity(separate.items, first.itemKey, 0);
    assert.equal(reduced.length, 1);
    const emptied = removeCartItem(reduced, separate.itemKey);
    assert.equal(emptied.length, 0);
  });
});

describe("Phase 2B: Authoritative Server-Side Cart Validation", () => {
  it("rejects unknown, draft, inactive, live_only, and unpriced products", () => {
    const catalog: StructuredProduct[] = [
      makeProduct({ id: "draft-item", slug: "draft-item", sku: "BYL-DRAFT", status: "draft" }),
      makeProduct({ id: "inactive-item", slug: "inactive-item", sku: "BYL-INACT", status: "inactive" }),
      makeProduct({ id: "live-item", slug: "live-item", sku: "BYL-LIVE", purchaseMode: "live_only" }),
      makeProduct({ id: "unpriced-item", slug: "unpriced-item", sku: "BYL-UNPR", purchaseMode: "both", priceSen: null }),
    ];

    const res = validateCartAgainstCatalog(
      [
        { productId: "ghost-item", variantId: null, customOptions: {}, quantity: 1 },
        { productId: "draft-item", variantId: null, customOptions: {}, quantity: 1 },
        { productId: "inactive-item", variantId: null, customOptions: {}, quantity: 1 },
        { productId: "live-item", variantId: null, customOptions: {}, quantity: 1 },
        { productId: "unpriced-item", variantId: null, customOptions: {}, quantity: 1 },
      ],
      catalog
    );

    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.cart.valid, false);
    assert.equal(res.cart.validItemCount, 0);
    assert.equal(res.cart.subtotalSen, 0);
    assert.equal(res.cart.items[0].issues[0].code, "PRODUCT_NOT_FOUND");
    assert.equal(res.cart.items[1].issues[0].code, "PRODUCT_INACTIVE");
    assert.equal(res.cart.items[2].issues[0].code, "PRODUCT_INACTIVE");
    assert.equal(res.cart.items[3].issues[0].code, "LIVE_ONLY_NOT_PURCHASABLE");
    assert.equal(res.cart.items[4].issues[0].code, "PRICE_UNSET");
  });

  it("validates variants, custom options, stock limits, cumulative SKU stock, and exact integer MYR totals", () => {
    const hybridWithVariants = makeProduct({
      id: "charm-bundle",
      slug: "charm-bundle",
      sku: "BYL-CHARM",
      purchaseMode: "both",
      priceSen: 1999,
      compareAtPriceSen: 2500,
      variants: [
        {
          variantId: "pack-50",
          variantNameMs: "Pek 50 pcs",
          variantNameEn: "50 pcs Pack",
          sku: "BYL-CHARM-50",
          priceAdjustmentSen: 0,
          stockQuantity: 3,
          active: true,
        },
        {
          variantId: "pack-100",
          variantNameMs: "Pek 100 pcs",
          variantNameEn: "100 pcs Pack",
          sku: "BYL-CHARM-100",
          priceAdjustmentSen: 1500,
          stockQuantity: 0,
          active: true,
        },
      ],
      customOptions: [
        {
          optionId: "tag-name",
          type: "custom_name",
          labelMs: "Nama Tag",
          labelEn: "Tag Name",
          placeholderMs: "Nama",
          placeholderEn: "Name",
          maxLength: 10,
          required: true,
        },
      ],
    });

    // Valid purchase + integer MYR calculation (1999 * 2 = 3998 sen)
    const okRes = validateCartAgainstCatalog(
      [
        {
          productId: "charm-bundle",
          variantId: "pack-50",
          customOptions: { "tag-name": "Aina" },
          quantity: 2,
        },
      ],
      [hybridWithVariants]
    );
    assert.equal(okRes.ok, true);
    if (!okRes.ok) return;
    assert.equal(okRes.cart.valid, true);
    assert.equal(okRes.cart.subtotalSen, 3998);
    assert.equal(okRes.cart.items[0].unitPriceSen, 1999);
    assert.equal(okRes.cart.items[0].lineSubtotalSen, 3998);

    // Cumulative stock check across two distinct custom-name lines sharing pack-50 (stock = 3, requested 2 + 2 = 4)
    const cumRes = validateCartAgainstCatalog(
      [
        {
          itemKey: buildCartItemKey("charm-bundle", "pack-50", { "tag-name": "Aina" }),
          productId: "charm-bundle",
          variantId: "pack-50",
          customOptions: { "tag-name": "Aina" },
          quantity: 2,
        },
        {
          itemKey: buildCartItemKey("charm-bundle", "pack-50", { "tag-name": "Hana" }),
          productId: "charm-bundle",
          variantId: "pack-50",
          customOptions: { "tag-name": "Hana" },
          quantity: 2,
        },
      ],
      [hybridWithVariants]
    );
    assert.equal(cumRes.ok, true);
    if (!cumRes.ok) return;
    assert.equal(cumRes.cart.items[0].valid, true);
    assert.equal(cumRes.cart.items[1].valid, false);
    assert.equal(cumRes.cart.items[1].issues[0].code, "INSUFFICIENT_STOCK");
    assert.equal(cumRes.cart.items[1].issues[0].maxAvailableStock, 1);

    // Out-of-stock variant + missing required custom option + missing variant
    const badRes = validateCartAgainstCatalog(
      [
        {
          productId: "charm-bundle",
          variantId: "pack-100",
          customOptions: { "tag-name": "Aina" },
          quantity: 1,
        },
        {
          productId: "charm-bundle",
          variantId: "pack-50",
          customOptions: { "tag-name": "" },
          quantity: 1,
        },
        {
          productId: "charm-bundle",
          variantId: null,
          customOptions: { "tag-name": "Aina" },
          quantity: 1,
        },
      ],
      [hybridWithVariants]
    );
    assert.equal(badRes.ok, true);
    if (!badRes.ok) return;
    assert.equal(badRes.cart.items[0].issues[0].code, "OUT_OF_STOCK");
    assert.equal(badRes.cart.items[1].issues[0].code, "CUSTOM_OPTION_INVALID");
    assert.equal(badRes.cart.items[2].issues[0].code, "VARIANT_REQUIRED");
  });
});

describe("Phase 2C: Shipping Zone Resolution, Rates & Validation", () => {
  it("resolves Malaysian postcodes across Semenanjung and Sabah/Sarawak and rejects invalid postcodes", () => {
    assert.equal(resolveStateFromMalaysiaPostcode("43000"), "SGR");
    assert.equal(resolveStateFromMalaysiaPostcode("50450"), "KUL");
    assert.equal(resolveStateFromMalaysiaPostcode("62000"), "PJY");
    assert.equal(resolveStateFromMalaysiaPostcode("39000"), "PHG");
    assert.equal(resolveStateFromMalaysiaPostcode("88000"), "SBH");
    assert.equal(resolveStateFromMalaysiaPostcode("93000"), "SWK");
    assert.equal(resolveStateFromMalaysiaPostcode("87000"), "LBN");
    assert.equal(resolveStateFromMalaysiaPostcode("00000"), null);
    assert.equal(resolveStateFromMalaysiaPostcode("92000"), null);
    assert.equal(resolveStateFromMalaysiaPostcode("99999"), null);
    assert.equal(resolveStateFromMalaysiaPostcode("abcde"), null);
  });

  it("keeps default shipping unconfigured without inventing courier prices", () => {
    const def = buildDefaultUnconfiguredShipping();
    assert.equal(isShippingConfigured(def), false);
    const quote = calculateShippingQuote({
      config: def,
      state: "SGR",
      postcode: "43000",
      subtotalSen: 5000,
    });
    assert.equal(quote.ok, false);
    if (!quote.ok) {
      assert.equal(quote.code, "SHIPPING_NOT_CONFIGURED");
    }
  });

  it("calculates Semenanjung and Sabah/Sarawak rates, free-shipping thresholds, and rejects unsupported/mismatched destinations", () => {
    const cfg = makeConfiguredShipping();

    // Semenanjung below RM 80.00 threshold -> RM 8.00 shipping, RM 30.00 remaining for free shipping
    const wmPaid = calculateShippingQuote({
      config: cfg,
      state: "SGR",
      postcode: "43000",
      subtotalSen: 5000,
    });
    assert.equal(wmPaid.ok, true);
    if (wmPaid.ok) {
      assert.equal(wmPaid.quote.zoneId, "semenanjung");
      assert.equal(wmPaid.quote.shippingSen, 800);
      assert.equal(wmPaid.quote.freeShippingApplied, false);
      assert.equal(wmPaid.quote.amountToFreeShippingSen, 3000);
      assert.equal(wmPaid.quote.totalWithShippingSen, 5800);
    }

    // Semenanjung at RM 80.00 threshold -> Free shipping (0 sen)
    const wmFree = calculateShippingQuote({
      config: cfg,
      postcode: "50450",
      subtotalSen: 8000,
    });
    assert.equal(wmFree.ok, true);
    if (wmFree.ok) {
      assert.equal(wmFree.quote.stateCode, "KUL");
      assert.equal(wmFree.quote.shippingSen, 0);
      assert.equal(wmFree.quote.freeShippingApplied, true);
      assert.equal(wmFree.quote.totalWithShippingSen, 8000);
    }

    // Sabah below RM 150.00 threshold -> RM 15.00
    const emPaid = calculateShippingQuote({
      config: cfg,
      state: "SBH",
      postcode: "88000",
      subtotalSen: 10000,
    });
    assert.equal(emPaid.ok, true);
    if (emPaid.ok) {
      assert.equal(emPaid.quote.zoneId, "sabah-sarawak");
      assert.equal(emPaid.quote.shippingSen, 1500);
      assert.equal(emPaid.quote.totalWithShippingSen, 11500);
    }

    // Mismatched state + postcode rejected
    const mismatch = calculateShippingQuote({
      config: cfg,
      state: "SGR",
      postcode: "88000",
      subtotalSen: 5000,
    });
    assert.equal(mismatch.ok, false);
    if (!mismatch.ok) {
      assert.equal(mismatch.code, "POSTCODE_STATE_MISMATCH");
    }

    // Unsupported state / postcode rejected
    const unsupported = calculateShippingQuote({
      config: cfg,
      state: "SINGAPORE",
      subtotalSen: 5000,
    });
    assert.equal(unsupported.ok, false);
    if (!unsupported.ok) {
      assert.equal(unsupported.code, "UNSUPPORTED_DESTINATION");
    }

    const badPostcode = calculateShippingQuote({
      config: cfg,
      postcode: "99999",
      subtotalSen: 5000,
    });
    assert.equal(badPostcode.ok, false);
    if (!badPostcode.ok) {
      assert.equal(badPostcode.code, "INVALID_POSTCODE");
    }
  });

  it("rejects conflicting active zones and overlapping order-value rate brackets", () => {
    const overlappingStates = validateShippingConfig({
      zones: [
        {
          zoneId: "z1",
          zoneKey: "semenanjung",
          nameMs: "Zon 1",
          nameEn: "Zone 1",
          states: ["SGR"],
          active: true,
          rates: [
            {
              rateId: "r1",
              zoneId: "z1",
              nameMs: "Standard",
              nameEn: "Standard",
              rateSen: 800,
              freeShippingThresholdSen: null,
              minOrderSen: 0,
              maxOrderSen: null,
              active: true,
            },
          ],
        },
        {
          zoneId: "z2",
          zoneKey: "custom",
          nameMs: "Zon 2",
          nameEn: "Zone 2",
          states: ["SGR"],
          active: true,
          rates: [
            {
              rateId: "r2",
              zoneId: "z2",
              nameMs: "Standard 2",
              nameEn: "Standard 2",
              rateSen: 900,
              freeShippingThresholdSen: null,
              minOrderSen: 0,
              maxOrderSen: null,
              active: true,
            },
          ],
        },
      ],
    });
    assert.equal(overlappingStates.ok, false);
    if (!overlappingStates.ok) {
      assert.match(overlappingStates.error, /Conflicting shipping zones/i);
    }

    const overlappingBrackets = validateShippingConfig({
      zones: [
        {
          zoneId: "z1",
          zoneKey: "semenanjung",
          nameMs: "Semenanjung",
          nameEn: "Peninsular",
          states: ["SGR"],
          active: true,
          rates: [
            {
              rateId: "r1",
              zoneId: "z1",
              nameMs: "Tier 1",
              nameEn: "Tier 1",
              rateSen: 800,
              freeShippingThresholdSen: null,
              minOrderSen: 0,
              maxOrderSen: 5000,
              active: true,
            },
            {
              rateId: "r2",
              zoneId: "z1",
              nameMs: "Tier 2",
              nameEn: "Tier 2",
              rateSen: 500,
              freeShippingThresholdSen: null,
              minOrderSen: 5000, // overlaps 5000!
              maxOrderSen: 10000,
              active: true,
            },
          ],
        },
      ],
    });
    assert.equal(overlappingBrackets.ok, false);
    if (!overlappingBrackets.ok) {
      assert.match(overlappingBrackets.error, /Overlapping active shipping rate brackets/i);
    }
  });
});

describe("Phase 2F: Rate Limiting", () => {
  const envBackup: Record<string, string | undefined> = {};

  beforeEach(() => {
    resetMemoryRateLimitsForTest();
    for (const k of [
      "UPSTASH_REDIS_REST_URL",
      "UPSTASH_REDIS_REST_TOKEN",
      "BYLIANIESA_KV_REST_API_URL",
      "BYLIANIESA_KV_REST_API_TOKEN",
      "KV_REST_API_URL",
      "KV_REST_API_TOKEN",
    ]) {
      envBackup[k] = process.env[k];
      delete process.env[k];
    }
  });

  afterEach(() => {
    resetMemoryRateLimitsForTest();
    for (const [k, v] of Object.entries(envBackup)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it("enforces request limits and returns retryAfterSec once exceeded", async () => {
    const r1 = await consumeRateLimit({
      namespace: "test_api",
      key: "1.2.3.4",
      limit: 2,
      windowSec: 60,
    });
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);

    const r2 = await consumeRateLimit({
      namespace: "test_api",
      key: "1.2.3.4",
      limit: 2,
      windowSec: 60,
    });
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);

    const r3 = await consumeRateLimit({
      namespace: "test_api",
      key: "1.2.3.4",
      limit: 2,
      windowSec: 60,
    });
    assert.equal(r3.allowed, false);
    assert.ok(r3.retryAfterSec >= 1);

    const lockFallback = await checkDistributedLoginLockout("1.2.3.4", () => ({
      allowed: false,
      retryAfterSec: 42,
    }));
    assert.equal(lockFallback.allowed, false);
    assert.equal(lockFallback.retryAfterSec, 42);
  });
});
