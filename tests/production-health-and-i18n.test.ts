import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { probeResendHealth } from "../src/lib/emailService.ts";
import {
  renderAdminLowStockEmail,
  renderOrderConfirmationEmail,
  renderPaymentSuccessEmail,
  renderShippingNotificationEmail,
} from "../src/lib/emailTemplates.ts";
import {
  SOURCE_LOCALE,
  getCustomerSupportLabel,
  pickLocalizedText,
  resolveInitialLocale,
  resolveLocaleFromAcceptLanguage,
  resolveLocaleFromNavigator,
} from "../src/lib/i18n.ts";
import { getNeonEnvHygieneDiagnostics } from "../src/lib/neonDb.ts";
import { resetAllCircuitBreakers } from "../src/lib/resilientClient.ts";
import {
  detectLegacyKvEnvVariables,
  pingUpstash,
  runUpstashCommand,
} from "../src/lib/upstashClient.ts";

const ROOT = process.cwd();
const ENV_KEYS = [
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
  "BYLIANIESA_KV_REST_API_URL",
  "BYLIANIESA_KV_REST_API_TOKEN",
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
  "ADMIN_NOTIFICATION_EMAIL",
  "DATABASE_URL",
  "NEON_DATABASE_URL",
  "POSTGRES_URL",
  "PGPASSWORD",
] as const;

const savedEnv: Record<string, string | undefined> = {};

function snapshotEnv() {
  for (const k of ENV_KEYS) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
}

function restoreEnv() {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
}

describe("Section 10: Centralized English-Source Localization & Auto-Detection", () => {
  it("keeps English ('en') as the permanent source language and detects supported browser locales", () => {
    assert.equal(SOURCE_LOCALE, "en");

    // Accept-Language header parsing with quality weights
    assert.equal(resolveLocaleFromAcceptLanguage("en-US,en;q=0.9,ms;q=0.8"), "en");
    assert.equal(resolveLocaleFromAcceptLanguage("ms-MY,ms;q=0.9,en-US;q=0.8"), "ms");
    assert.equal(resolveLocaleFromAcceptLanguage("fr-FR,fr;q=0.9,ms;q=0.8"), "ms");
    assert.equal(resolveLocaleFromAcceptLanguage("ja-JP,zh-CN;q=0.9,fr;q=0.8"), "en");
    assert.equal(resolveLocaleFromAcceptLanguage(""), "en");
    assert.equal(resolveLocaleFromAcceptLanguage(null), "en");

    // Navigator languages detection with English fallback
    assert.equal(resolveLocaleFromNavigator(["ms-MY", "en-US"], "en-US"), "ms");
    assert.equal(resolveLocaleFromNavigator(["en-GB", "ms-MY"], "ms-MY"), "en");
    assert.equal(resolveLocaleFromNavigator(["de-DE", "ja"], "de-DE"), "en");
    assert.equal(resolveLocaleFromNavigator(undefined, "ms"), "ms");
    assert.equal(resolveLocaleFromNavigator(undefined, "ko-KR"), "en");
  });

  it("prioritizes explicit manual cookie preference over Accept-Language and falls back to English", () => {
    assert.deepEqual(
      resolveInitialLocale({
        cookieLocale: "en",
        acceptLanguageHeader: "ms-MY,ms;q=0.9",
      }),
      { locale: "en", source: "cookie" }
    );
    assert.deepEqual(
      resolveInitialLocale({
        cookieLocale: "ms",
        acceptLanguageHeader: "en-US,en;q=0.9",
      }),
      { locale: "ms", source: "cookie" }
    );
    assert.deepEqual(
      resolveInitialLocale({
        cookieLocale: "invalid",
        acceptLanguageHeader: "ms-MY,ms;q=0.9",
      }),
      { locale: "ms", source: "browser" }
    );
    assert.deepEqual(
      resolveInitialLocale({
        cookieLocale: null,
        acceptLanguageHeader: "es-ES,fr;q=0.8",
      }),
      { locale: "en", source: "default" }
    );
  });

  it("picks localized text safely with English source fallback and localized support CTA", () => {
    assert.equal(pickLocalizedText({ en: "Cart", ms: "Troli" }, "en"), "Cart");
    assert.equal(pickLocalizedText({ en: "Cart", ms: "Troli" }, "ms"), "Troli");
    assert.equal(pickLocalizedText({ en: "Cart", ms: "" }, "ms"), "Cart");
    assert.equal(getCustomerSupportLabel("en"), "Contact Customer Service");
    assert.equal(getCustomerSupportLabel("ms"), "Hubungi Khidmat Pelanggan");
  });

  it("renders transactional emails in English source language while preserving SKUs, order refs, and MYR values", () => {
    const orderEmail = renderOrderConfirmationEmail({
      siteUrl: "https://bylianiesa.vercel.app",
      orderNumber: "BYL-2026-0099",
      customerName: "Nur Aina",
      items: [
        {
          nameMs: "Charm Kupu-Kupu",
          nameEn: "Butterfly Resin Charm",
          quantity: 2,
          lineTotalSen: 2500,
        },
      ],
      subtotalSen: 2500,
      discountSen: 0,
      shippingSen: 800,
      totalSen: 3300,
      shippingMethodName: "Pos Laju Standard",
    });

    assert.match(orderEmail.html, /<html lang="en">/);
    assert.match(orderEmail.subject, /^Order Received: BYL-2026-0099/);
    assert.match(orderEmail.html, /Butterfly Resin Charm/);
    assert.match(orderEmail.html, /RM\s*33\.00/);

    const paidEmail = renderPaymentSuccessEmail({
      siteUrl: "https://bylianiesa.vercel.app",
      orderNumber: "BYL-2026-0099",
      customerName: "Nur Aina",
      transactionId: "BC-TXN-8899",
      items: [
        {
          nameMs: "Charm Kupu-Kupu",
          nameEn: "Butterfly Resin Charm",
          quantity: 2,
          lineTotalSen: 2500,
        },
      ],
      totalSen: 3300,
    });
    assert.match(paidEmail.subject, /^Payment Confirmed: BYL-2026-0099/);
    assert.match(paidEmail.html, /BC-TXN-8899/);

    const shipEmail = renderShippingNotificationEmail({
      siteUrl: "https://bylianiesa.vercel.app",
      orderNumber: "BYL-2026-0099",
      customerName: "Nur Aina",
      courierName: "J&T Express",
      trackingNumber: "JT123456789MY",
    });
    assert.match(shipEmail.subject, /^Order Shipped: BYL-2026-0099/);
    assert.match(shipEmail.html, /JT123456789MY/);

    const lowStock = renderAdminLowStockEmail({
      siteUrl: "https://bylianiesa.vercel.app",
      alerts: [
        {
          sku: "BYL-SKU-77",
          nameMs: "Charm",
          nameEn: "Resin Charm",
          stockQuantity: 1,
          threshold: 5,
        },
      ],
    });
    assert.match(lowStock.subject, /^\[Admin\] Low Stock Alert/);
    assert.match(lowStock.html, /BYL-SKU-77/);
  });
});

describe("Sections 7, 8, 9 & 13: Infrastructure Isolation, Legacy KV 401/403 & Env Hygiene", () => {
  beforeEach(() => {
    snapshotEnv();
    resetAllCircuitBreakers();
  });

  afterEach(() => {
    restoreEnv();
    resetAllCircuitBreakers();
  });

  it("detects legacy KV env names and classifies Upstash HTTP 401/403 as authError with circuit isolation", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "revoked-token";
    process.env.KV_REST_API_URL = "https://stale-kv.upstash.io";
    process.env.KV_REST_API_TOKEN = "stale-kv-token";

    const legacy = detectLegacyKvEnvVariables();
    assert.deepEqual(legacy, ["KV_REST_API_URL", "KV_REST_API_TOKEN"]);

    const mock401: typeof fetch = async () =>
      new Response(JSON.stringify({ error: "WRONGPASS invalid token" }), { status: 401 });

    const ping = await pingUpstash(2_000, { fetchFn: mock401 });
    assert.equal(ping.configured, true);
    assert.equal(ping.connected, false);
    assert.equal(ping.authError, true);
    assert.equal(ping.httpStatus, 401);
    assert.deepEqual(ping.legacyEnvNames, ["KV_REST_API_URL", "KV_REST_API_TOKEN"]);

    // Repeat failures open circuit breaker so cache degrades safely without throwing
    await runUpstashCommand(["GET", "test"], { fetchFn: mock401 });
    await runUpstashCommand(["GET", "test"], { fetchFn: mock401 });
    const blocked = await runUpstashCommand(["GET", "test"], { fetchFn: mock401 });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.circuitOpen, true);
    }

    // Verify shippingStorage.ts no longer duplicates raw KV client parsing
    const shippingStorage = fs.readFileSync(
      path.join(ROOT, "src/lib/shippingStorage.ts"),
      "utf8"
    );
    assert.doesNotMatch(shippingStorage, /resolveUpstashRest|KV_REST_API_URL/);
    assert.match(shippingStorage, /from "@\/lib\/upstashClient"/);
  });

  it("probes Resend safely via read-only GET /domains and classifies 401, restricted keys, and timeouts", async () => {
    const unconfigured = await probeResendHealth(1_000);
    assert.equal(unconfigured.configured, false);
    assert.equal(unconfigured.connected, false);

    process.env.RESEND_API_KEY = "re_test_valid_key_123456";
    process.env.RESEND_FROM_EMAIL = "Bylianiesa <no-reply@bylianiesa.my>";

    const okProbe = await probeResendHealth(1_000, {
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            data: [{ status: "verified" }, { status: "pending" }],
          }),
          { status: 200 }
        ),
    });
    assert.equal(okProbe.connected, true);
    assert.equal(okProbe.verifiedDomainCount, 1);
    assert.equal(okProbe.sandboxMode, false);

    const restrictedKeyProbe = await probeResendHealth(1_000, {
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            message: "This API key is restricted to only send emails",
          }),
          { status: 401 }
        ),
    });
    assert.equal(restrictedKeyProbe.connected, true);

    const invalidKeyProbe = await probeResendHealth(1_000, {
      fetchFn: async () =>
        new Response(JSON.stringify({ message: "API key is invalid" }), {
          status: 401,
        }),
    });
    assert.equal(invalidKeyProbe.connected, false);
    assert.equal(invalidKeyProbe.authError, true);
    assert.equal(invalidKeyProbe.httpStatus, 401);

    const networkErrProbe = await probeResendHealth(1_000, {
      fetchFn: async () => {
        throw new Error("ECONNREFUSED");
      },
    });
    assert.equal(networkErrProbe.connected, false);
    assert.match(String(networkErrProbe.error), /ECONNREFUSED/);
  });

  it("diagnoses duplicate Neon/Postgres database env names without exposing secret values", () => {
    process.env.DATABASE_URL =
      "postgresql://user:supersecret@ep-blue-unit-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require";
    process.env.POSTGRES_URL = "postgresql://user:supersecret@duplicate.neon.tech/neondb";
    process.env.PGPASSWORD = "supersecret";

    const hygiene = getNeonEnvHygieneDiagnostics();
    assert.equal(hygiene.activeSource, "DATABASE_URL");
    assert.equal(hygiene.sslRequired, true);
    assert.equal(hygiene.pooledHost, true);
    assert.deepEqual(hygiene.duplicateEnvNames, ["POSTGRES_URL", "PGPASSWORD"]);
    assert.ok(!JSON.stringify(hygiene).includes("supersecret"));
  });
});

describe("Pre-Launch Reliability Polish: Serverless after(), Audit Logs & English Notification Labels", () => {
  it("schedules transactional emails with Next.js after() across serverless API routes", () => {
    const afterRoutes = [
      "src/app/api/checkout/bayarcash/route.ts",
      "src/app/api/payments/bayarcash/callback/route.ts",
      "src/app/api/orders/[orderNumber]/status/route.ts",
      "src/app/api/admin/orders/route.ts",
      "src/app/api/admin/transactions/reconcile/route.ts",
      "src/app/api/admin/easyparcel/sync/route.ts",
    ];
    for (const rel of afterRoutes) {
      const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
      assert.match(content, /import\s*\{[^}]*\bafter\b[^}]*\}\s*from\s*"next\/server"/, `${rel} must import after()`);
      assert.match(content, /\bafter\(\s*async\s*\(\)\s*=>/, `${rel} must wrap background email delivery in after()`);
      assert.doesNotMatch(content, /void\s+notify(?:OrderCreated|BayarcashOutcome|OrderShipped)\(/, `${rel} must not fire-and-forget notification promises`);
    }

    const customerStorage = fs.readFileSync(
      path.join(ROOT, "src/lib/customerStorage.ts"),
      "utf8"
    );
    assert.doesNotMatch(customerStorage, /void\s+sendTransactionalEmail\(/);
    assert.doesNotMatch(customerStorage, /\|\|\s*"Pelanggan"/);
  });

  it("records admin audit logs on PUT /api/admin/products and keeps English source labels in notifications and Health Center", () => {
    const adminProductsRoute = fs.readFileSync(
      path.join(ROOT, "src/app/api/admin/products/route.ts"),
      "utf8"
    );
    assert.match(adminProductsRoute, /recordAdminActivity\(/);

    const notificationService = fs.readFileSync(
      path.join(ROOT, "src/lib/orderNotificationService.ts"),
      "utf8"
    );
    assert.match(notificationService, /p\.name_en/);
    assert.match(notificationService, /pv\.variant_name_en/);
    assert.match(notificationService, /variantNameEn:\s*item\.variantNameEn/);
    assert.doesNotMatch(notificationService, /Dibatalkan \/ Cancelled|Tamat \/ Abandoned|Gagal \/ Unsuccessful/);

    const healthSection = fs.readFileSync(
      path.join(ROOT, "src/components/admin/AdminSystemHealthSection.tsx"),
      "utf8"
    );
    assert.match(healthSection, /Checking all 8 services\.\.\./);
    assert.match(healthSection, /\[0,\s*1,\s*2,\s*3,\s*4,\s*5,\s*6,\s*7\]/);
  });
});
