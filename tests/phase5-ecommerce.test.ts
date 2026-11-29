import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSessionToken,
  hashPasswordScrypt,
  roleHasPermission,
  verifyPasswordScrypt,
  verifySameOrigin,
  verifySessionToken,
} from "../src/lib/adminAuthCore.ts";
import { validateCartAgainstCatalog } from "../src/lib/cartEngine.ts";
import {
  evaluateCouponAgainstSubtotal,
  validateDiscountCodePayload,
  type DiscountCodeRecord,
} from "../src/lib/couponEngine.ts";
import { syncProductAliases, type StructuredProduct } from "../src/lib/productEngine.ts";

describe("Phase 5: Discount Code / Coupon Engine (Integer MYR Sen)", () => {
  const baseCoupon: DiscountCodeRecord = {
    code: "RAYA15",
    descriptionMs: "Diskaun 15%",
    descriptionEn: "15% off",
    discountType: "percentage",
    discountValue: 15,
    minOrderSen: 2000,
    maxDiscountSen: 1000,
    usageLimit: 50,
    usedCount: 5,
    startsAt: "2026-01-01T00:00:00.000Z",
    endsAt: "2027-12-31T23:59:59.000Z",
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };

  it("calculates percentage discounts accurately and respects max discount cap", () => {
    const now = Date.parse("2026-06-01T00:00:00.000Z");
    const r1 = evaluateCouponAgainstSubtotal(baseCoupon, 4000, now);
    assert.equal(r1.ok, true);
    if (r1.ok) {
      assert.equal(r1.discountSen, 600); // 15% of RM40 = RM6.00
      assert.equal(r1.discountedSubtotalSen, 3400);
    }

    const r2 = evaluateCouponAgainstSubtotal(baseCoupon, 10000, now);
    assert.equal(r2.ok, true);
    if (r2.ok) {
      assert.equal(r2.discountSen, 1000); // Capped at RM10.00
      assert.equal(r2.discountedSubtotalSen, 9000);
    }
  });

  it("calculates fixed MYR sen discounts without going negative", () => {
    const fixed: DiscountCodeRecord = {
      ...baseCoupon,
      code: "FLAT15",
      discountType: "fixed_sen",
      discountValue: 1500,
      minOrderSen: 1000,
      maxDiscountSen: null,
    };
    const now = Date.parse("2026-06-01T00:00:00.000Z");
    const res = evaluateCouponAgainstSubtotal(fixed, 1200, now);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.discountSen, 1200);
      assert.equal(res.discountedSubtotalSen, 0);
    }
  });

  it("rejects inactive, expired, not-started, usage-exhausted, and below-minimum coupons", () => {
    const now = Date.parse("2026-06-01T00:00:00.000Z");

    const inactive = evaluateCouponAgainstSubtotal(
      { ...baseCoupon, active: false },
      5000,
      now
    );
    assert.equal(inactive.ok, false);
    if (!inactive.ok) assert.equal(inactive.code, "INACTIVE");

    const expired = evaluateCouponAgainstSubtotal(
      { ...baseCoupon, endsAt: "2026-05-01T00:00:00.000Z" },
      5000,
      now
    );
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.code, "EXPIRED");

    const notStarted = evaluateCouponAgainstSubtotal(
      { ...baseCoupon, startsAt: "2026-07-01T00:00:00.000Z" },
      5000,
      now
    );
    assert.equal(notStarted.ok, false);
    if (!notStarted.ok) assert.equal(notStarted.code, "NOT_STARTED");

    const usedUp = evaluateCouponAgainstSubtotal(
      { ...baseCoupon, usedCount: 50, usageLimit: 50 },
      5000,
      now
    );
    assert.equal(usedUp.ok, false);
    if (!usedUp.ok) assert.equal(usedUp.code, "USAGE_EXCEEDED");

    const tooLow = evaluateCouponAgainstSubtotal(baseCoupon, 1500, now);
    assert.equal(tooLow.ok, false);
    if (!tooLow.ok) assert.equal(tooLow.code, "MIN_ORDER_NOT_MET");
  });

  it("validates admin coupon creation payloads strictly", () => {
    const badPct = validateDiscountCodePayload({
      code: "HUGE99",
      discountType: "percentage",
      discountValue: 99,
    });
    assert.equal(badPct.ok, false);

    const good = validateDiscountCodePayload({
      code: "byl_save10",
      discountType: "percentage",
      discountValue: 10,
      minOrderSen: 3000,
      usageLimit: 100,
    });
    assert.equal(good.ok, true);
    if (good.ok) {
      assert.equal(good.data.code, "BYL_SAVE10");
    }
  });
});

describe("Phase 5: Archived Product Cart Security Fix", () => {
  it("rejects archived products in server-side cart validation even if status is active", () => {
    const archivedDirectBuy: StructuredProduct = syncProductAliases({
      id: "archived-keychain",
      slug: "archived-keychain",
      sku: "BYL-ARC-01",
      nameMs: "Keychain Arkib",
      nameEn: "Archived Keychain",
      descriptionMs: "Produk diarkibkan",
      descriptionEn: "Archived product",
      priceSen: 1000,
      compareAtPriceSen: null,
      stockQuantity: 25,
      lowStockThreshold: 5,
      purchaseMode: "direct_buy",
      status: "active",
      categoryId: "keychain",
      subcategoryId: null,
      images: [
        {
          url: "/images/products/custom-keychain.jpg",
          altMs: "Keychain",
          altEn: "Keychain",
          width: 1200,
          height: 896,
        },
      ],
      variants: [],
      customOptions: [],
      featured: false,
      newArrival: false,
      bestSeller: false,
      popularityScore: 0,
      archivedAt: "2026-11-20T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-11-20T00:00:00.000Z",
      category: "keychain",
      name: { ms: "Keychain Arkib", en: "Archived Keychain" },
      price: { ms: "RM10.00", en: "RM10.00" },
      unit: { ms: "1 unit", en: "1 pc" },
      image: "/images/products/custom-keychain.jpg",
      imageWidth: 1200,
      imageHeight: 896,
      imageAlt: { ms: "Keychain", en: "Keychain" },
      summary: { ms: "Produk diarkibkan", en: "Archived product" },
      details: { ms: [], en: [] },
      specs: {
        material: { ms: "Akrilik", en: "Acrylic" },
        minimumOrder: { ms: "1 unit", en: "1 pc" },
        suitableFor: { ms: "Hadiah", en: "Gift" },
      },
    });

    const res = validateCartAgainstCatalog(
      [{ productId: archivedDirectBuy.id, variantId: null, customOptions: {}, quantity: 1 }],
      [archivedDirectBuy]
    );
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.cart.valid, false);
      assert.equal(res.cart.hasInvalidItems, true);
      assert.ok(
        res.cart.items[0].issues.some((i) => i.code === "PRODUCT_INACTIVE")
      );
    }
  });
});

describe("Phase 5: Admin RBAC, Scrypt Hashing & Session Roles", () => {
  it("hashes and verifies passwords with scrypt safely", () => {
    const hash = hashPasswordScrypt("Bylianiesa#2026!");
    assert.ok(hash.startsWith("scrypt$"));
    assert.equal(verifyPasswordScrypt("Bylianiesa#2026!", hash), true);
    assert.equal(verifyPasswordScrypt("WrongPassword123", hash), false);
  });

  it("enforces role permissions strictly across admin roles", () => {
    assert.equal(roleHasPermission("super_admin", "users:manage"), true);
    assert.equal(roleHasPermission("operations", "orders:write"), true);
    assert.equal(roleHasPermission("operations", "users:manage"), false);
    assert.equal(roleHasPermission("operations", "transactions:reconcile"), false);
    assert.equal(roleHasPermission("finance", "transactions:reconcile"), true);
    assert.equal(roleHasPermission("finance", "products:write"), false);
    assert.equal(roleHasPermission("content_editor", "content:write"), true);
    assert.equal(roleHasPermission("content_editor", "orders:read"), false);
  });

  it("encodes role and jti in signed session tokens and blocks cross-site origin requests", () => {
    process.env.ADMIN_SESSION_SECRET = "test_secret_at_least_32_characters_long";
    process.env.ADMIN_PASSWORD = "test_password_123";

    const token = createSessionToken("finance.lead", "finance");
    const verified = verifySessionToken(token);
    assert.equal(verified.valid, true);
    if (verified.valid) {
      assert.equal(verified.username, "finance.lead");
      assert.equal(verified.role, "finance");
      assert.ok(verified.jti.length >= 16);
    }

    const crossSiteReq = new Request("https://bylianiesa.my/api/admin/orders", {
      method: "PATCH",
      headers: {
        host: "bylianiesa.my",
        "sec-fetch-site": "cross-site",
      },
    });
    assert.equal(verifySameOrigin(crossSiteReq), false);
  });
});
