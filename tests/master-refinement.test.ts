import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  isMaintenanceModeEnabled,
  shouldBypassMaintenance,
} from "../src/lib/maintenanceMode.ts";
import {
  migrateLegacyProduct,
  sanitizeProductTikTokCopy,
} from "../src/lib/productEngine.ts";

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Phase 4 & 11: TikTok Removal (Contact Exception) & Asset Hygiene", () => {
  it("contains zero TikTok references across non-Contact storefront pages and components", () => {
    const storefrontFiles = [
      "src/app/page.tsx",
      "src/app/about/page.tsx",
      "src/app/faq/page.tsx",
      "src/app/error.tsx",
      "src/app/not-found.tsx",
      "src/app/maintenance/page.tsx",
      "src/components/SiteHeader.tsx",
      "src/components/SiteFooter.tsx",
      "src/components/HomeClient.tsx",
      "src/components/HeroVideoSequence.tsx",
      "src/components/HighlightsCarousel.tsx",
      "src/components/MaterialFocusTabs.tsx",
      "src/components/ProductsClient.tsx",
      "src/components/ProductDetailClient.tsx",
      "src/components/PromotionsClient.tsx",
      "src/components/PaymentClient.tsx",
      "src/components/AboutClient.tsx",
      "src/components/FaqClient.tsx",
      "src/components/NotFoundClient.tsx",
      "src/data/products.ts",
      "src/data/payment.ts",
    ];

    for (const rel of storefrontFiles) {
      const content = readRepoFile(rel);
      assert.equal(
        /tiktok/i.test(content),
        false,
        `Unexpected TikTok reference found in ${rel}`
      );
    }
  });

  it("retains TikTok strictly as an official social channel in Contact defaults without purchasing copy", () => {
    const contentSource = readRepoFile("src/data/content.ts");
    assert.match(contentSource, /id:\s*"tiktok"/);
    assert.match(contentSource, /Official Social Channel/);
    assert.doesNotMatch(contentSource, /Join TikTok Live/i);
    assert.doesNotMatch(contentSource, /Beli di TikTok Live/i);
    assert.doesNotMatch(contentSource, /TikTok Live Studio/i);
  });

  it("removes the obsolete TikTok promotional image asset and keeps core product photography", () => {
    assert.equal(
      fs.existsSync(path.join(ROOT, "public/images/products/tiktok-live-studio.jpg")),
      false
    );
    for (const kept of [
      "public/images/products/charms-pack.jpg",
      "public/images/products/craft-atelier.jpg",
      "public/images/products/custom-keychain.jpg",
      "public/images/products/diy-beads-kit.jpg",
      "public/images/products/lobster-clasps.jpg",
    ]) {
      assert.equal(fs.existsSync(path.join(ROOT, kept)), true, `Missing ${kept}`);
    }
  });

  it("sanitizes legacy Neon product rows containing TikTok Live strings on read", () => {
    const legacy = migrateLegacyProduct({
      id: "legacy-item",
      category: "charms",
      name: { ms: "Charm Ujian", en: "Test Charm" },
      price: { ms: "Harga di TikTok Live", en: "Live Price on TikTok" },
      unit: { ms: "Pilih di TikTok Live", en: "Pick in TikTok Live" },
      image: "/images/products/charms-pack.jpg",
      imageWidth: 1200,
      imageHeight: 896,
      imageAlt: { ms: "Charm", en: "Charm" },
      summary: {
        ms: "Dipilih terus semasa sesi TikTok Live.",
        en: "Picked directly during TikTok Live.",
      },
      details: {
        ms: ["Ditunjukkan dalam TikTok Live"],
        en: ["Shown during TikTok Live"],
      },
      specs: {
        material: { ms: "Resin", en: "Resin" },
        minimumOrder: { ms: "1 pek di TikTok Live", en: "1 pack in TikTok Live" },
        suitableFor: { ms: "DIY", en: "DIY" },
      },
    });

    const sanitized = sanitizeProductTikTokCopy(legacy);
    assert.doesNotMatch(sanitized.descriptionMs, /tiktok/i);
    assert.doesNotMatch(sanitized.descriptionEn, /tiktok/i);
    assert.doesNotMatch(sanitized.price.ms, /tiktok/i);
    assert.doesNotMatch(sanitized.price.en, /tiktok/i);
    assert.doesNotMatch(sanitized.unit.ms, /tiktok/i);
    assert.doesNotMatch(sanitized.unit.en, /tiktok/i);
    assert.doesNotMatch(sanitized.details.ms.join(" "), /tiktok/i);
    assert.doesNotMatch(sanitized.details.en.join(" "), /tiktok/i);
    assert.doesNotMatch(sanitized.specs.minimumOrder.ms, /tiktok/i);
    assert.doesNotMatch(sanitized.specs.minimumOrder.en, /tiktok/i);
  });
});

describe("Phase 5 & 12: Maintenance Mode Routing Guard", () => {
  it("activates strictly when MAINTENANCE_MODE equals true", () => {
    assert.equal(isMaintenanceModeEnabled(undefined), false);
    assert.equal(isMaintenanceModeEnabled(""), false);
    assert.equal(isMaintenanceModeEnabled("false"), false);
    assert.equal(isMaintenanceModeEnabled("1"), false);
    assert.equal(isMaintenanceModeEnabled("true"), true);
    assert.equal(isMaintenanceModeEnabled(" TRUE "), true);
  });

  it("bypasses admin, API, maintenance, and system assets while gating storefront routes", () => {
    assert.equal(shouldBypassMaintenance("/maintenance"), true);
    assert.equal(shouldBypassMaintenance("/admin"), true);
    assert.equal(shouldBypassMaintenance("/admin/orders"), true);
    assert.equal(shouldBypassMaintenance("/api/payments/bayarcash/callback"), true);
    assert.equal(shouldBypassMaintenance("/api/admin/health"), true);
    assert.equal(shouldBypassMaintenance("/_next/static/app.js"), true);
    assert.equal(shouldBypassMaintenance("/robots.txt"), true);
    assert.equal(shouldBypassMaintenance("/sitemap.xml"), true);

    assert.equal(shouldBypassMaintenance("/"), false);
    assert.equal(shouldBypassMaintenance("/products"), false);
    assert.equal(shouldBypassMaintenance("/checkout"), false);
    assert.equal(shouldBypassMaintenance("/cart"), false);
    assert.equal(shouldBypassMaintenance("/account"), false);
  });
});

describe("Phase 10 & 1: Schema Parity & Design Token Discipline", () => {
  it("declares all 22 Neon tables in db/schema.sql matching src/lib/neonDb.ts", () => {
    const schemaSql = readRepoFile("db/schema.sql");
    const requiredTables = [
      "cms_documents",
      "cms_media",
      "products",
      "product_variants",
      "product_custom_options",
      "shipping_zones",
      "shipping_rates",
      "catalog_categories",
      "orders",
      "order_items",
      "payment_transactions",
      "admin_activity_logs",
      "discount_codes",
      "inventory_movements",
      "customers",
      "customer_addresses",
      "customer_sessions",
      "customer_password_resets",
      "customer_notes",
      "admin_users",
      "revoked_admin_tokens",
      "email_deliveries",
    ];

    for (const table of requiredTables) {
      const pattern = new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${table}\\b`, "i");
      assert.match(schemaSql, pattern, `db/schema.sql is missing table ${table}`);
    }
  });

  it("uses DESIGN.md tokens instead of hardcoded utility hex classes in TSX components", () => {
    const checkDirs = ["src/components", "src/app"];
    const offending: string[] = [];

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.name.endsWith(".tsx")) {
          const text = fs.readFileSync(full, "utf8");
          if (/(?:bg|text|border|accent)-\[#[0-9a-fA-F]{3,8}\]/.test(text)) {
            offending.push(path.relative(ROOT, full));
          }
        }
      }
    }

    for (const d of checkDirs) walk(path.join(ROOT, d));
    assert.deepEqual(offending, []);
  });
});
