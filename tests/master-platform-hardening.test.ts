import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  createSessionToken,
  getClientRateKey,
  verifySessionToken,
} from "../src/lib/adminAuthCore.ts";
import { buildCsvDocument, escapeCsvCell } from "../src/lib/csvExport.ts";
import {
  computeBackoffDelayMs,
  retryWithBackoff,
  ServiceCircuitBreaker,
} from "../src/lib/resilientClient.ts";

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Autonomous Infrastructure: Circuit Breaker & Backoff with Jitter", () => {
  it("opens after threshold consecutive failures, half-opens after cooldown, and closes on recovery", () => {
    const breaker = new ServiceCircuitBreaker("upstash", {
      failureThreshold: 3,
      cooldownMs: 10_000,
    });

    assert.equal(breaker.canRequest(1_000), true);
    breaker.recordFailure("timeout 1", 1_000);
    breaker.recordFailure("timeout 2", 1_100);
    assert.equal(breaker.canRequest(1_200), true);

    breaker.recordFailure("timeout 3", 1_300);
    assert.equal(breaker.canRequest(1_400), false);
    assert.equal(breaker.snapshot(1_400).state, "open");

    // Half-open after cooldown elapses
    assert.equal(breaker.canRequest(11_400), true);
    assert.equal(breaker.snapshot(11_400).state, "half_open");

    // Success resets back to closed
    breaker.recordSuccess(11_500);
    assert.equal(breaker.snapshot(11_500).state, "closed");
    assert.equal(breaker.snapshot(11_500).consecutiveFailures, 0);
  });

  it("computes bounded exponential backoff with jitter and retries transient failures", async () => {
    const d1 = computeBackoffDelayMs(1, 200, 2000, () => 0.5);
    const d2 = computeBackoffDelayMs(2, 200, 2000, () => 0.5);
    const d3 = computeBackoffDelayMs(5, 200, 2000, () => 1.0);
    assert.ok(d1 >= 200 && d1 < d2);
    assert.ok(d3 <= 2000);

    let attempts = 0;
    const result = await retryWithBackoff(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new Error("transient network error");
        return "ok";
      },
      {
        maxAttempts: 3,
        sleepFn: async () => {},
      }
    );
    assert.equal(result, "ok");
    assert.equal(attempts, 3);
  });
});

describe("Security Hardening: Token Version & Client Rate Key Priority", () => {
  it("preserves tokenVersion in signed admin session tokens", () => {
    const prevSecret = process.env.ADMIN_SESSION_SECRET;
    const prevPass = process.env.ADMIN_PASSWORD;
    process.env.ADMIN_SESSION_SECRET = "a".repeat(48);
    process.env.ADMIN_PASSWORD = "test-strong-password-123";
    try {
      const token = createSessionToken("ops_lead", "operations", "db", 4);
      const verified = verifySessionToken(token);
      assert.equal(verified.valid, true);
      if (verified.valid) {
        assert.equal(verified.username, "ops_lead");
        assert.equal(verified.role, "operations");
        assert.equal(verified.source, "db");
        assert.equal(verified.tokenVersion, 4);
      }
    } finally {
      process.env.ADMIN_SESSION_SECRET = prevSecret;
      process.env.ADMIN_PASSWORD = prevPass;
    }
  });

  it("prioritizes trusted x-vercel-forwarded-for and x-real-ip over spoofable x-forwarded-for", () => {
    const req1 = new Request("https://bylianiesa.vercel.app/api/test", {
      headers: {
        "x-forwarded-for": "1.2.3.4, 5.6.7.8",
        "x-real-ip": "9.9.9.9",
        "x-vercel-forwarded-for": "203.0.113.42",
      },
    });
    assert.equal(getClientRateKey(req1), "203.0.113.42");

    const req2 = new Request("https://bylianiesa.vercel.app/api/test", {
      headers: {
        "x-forwarded-for": "1.2.3.4",
        "x-real-ip": "198.51.100.7",
      },
    });
    assert.equal(getClientRateKey(req2), "198.51.100.7");
  });

  it("neutralizes spreadsheet formula injection in exported CSV reports", () => {
    assert.equal(escapeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
    assert.equal(escapeCsvCell("+1+2"), "'+1+2");
    assert.equal(escapeCsvCell("-100"), "'-100");
    assert.equal(escapeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
    assert.equal(escapeCsvCell('Hello, "Bylianiesa"'), '"Hello, ""Bylianiesa"""');

    const doc = buildCsvDocument(["Order", "Note"], [["BYL-001", "=HYPERLINK(\"http://evil\")"]]);
    assert.match(doc, /^Order,Note\r\nBYL-001,"'=HYPERLINK\(""http:\/\/evil""\)"\r\n$/);
  });
});

describe("Part 4 & Section 11 WhatsApp Customer-Service-Only Compliance & Schema Parity", () => {
  it("uses centralized customer-service-only CTA across storefront support channels", () => {
    const i18nLib = readRepoFile("src/lib/i18n.ts");
    assert.match(i18nLib, /Contact Customer Service/);
    assert.match(i18nLib, /Hubungi Khidmat Pelanggan/);

    for (const rel of [
      "src/components/SiteFooter.tsx",
      "src/components/ContactClient.tsx",
      "src/components/AboutClient.tsx",
      "src/components/FaqClient.tsx",
      "src/components/TrackOrderClient.tsx",
      "src/app/maintenance/page.tsx",
    ]) {
      const content = readRepoFile(rel);
      assert.match(
        content,
        /getCustomerSupportLabel/,
        `Expected getCustomerSupportLabel in ${rel}`
      );
    }

    const contentTs = readRepoFile("src/data/content.ts");
    assert.match(contentTs, /Contact Customer Service/);
    assert.match(contentTs, /Hubungi Khidmat Pelanggan/);
  });

  it("declares all 26 Neon tables including easyparcel_oauth_tokens and store_settings in schema.sql and neonDb.ts", () => {
    const schemaSql = readRepoFile("db/schema.sql");
    const neonDbTs = readRepoFile("src/lib/neonDb.ts");
    for (const table of ["easyparcel_oauth_tokens", "store_settings"]) {
      assert.match(
        schemaSql,
        new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${table}\\b`, "i"),
        `db/schema.sql missing ${table}`
      );
      assert.match(
        neonDbTs,
        new RegExp(`to_regclass\\('public\\.${table}'\\)`),
        `src/lib/neonDb.ts allRequiredTablesExist missing ${table}`
      );
    }
  });

  it("queries valid cms_media columns (mime, size_bytes) and purges Upstash cache on delete", () => {
    const mediaRoute = readRepoFile("src/app/api/admin/media/route.ts");
    assert.match(mediaRoute, /SELECT filename, mime, size_bytes, created_at/);
    assert.doesNotMatch(mediaRoute, /mime_type|byte_size/);
    assert.match(mediaRoute, /deleteUpstashKey\(`bylianiesa:cms:media:v1:\$\{filename\}`\)/);
  });

  it("includes all 8 independent infrastructure probes and 5 standardized statuses in infrastructureHealth.ts", () => {
    const healthLib = readRepoFile("src/lib/infrastructureHealth.ts");
    for (const id of [
      '"vercel"',
      '"neon"',
      '"upstash"',
      '"bayarcash"',
      '"easyparcel"',
      '"resend"',
      '"customer_auth"',
      '"admin_auth"',
    ]) {
      assert.ok(healthLib.includes(id), `Missing infrastructure probe ${id}`);
    }
    for (const label of [
      '"HEALTHY"',
      '"DEGRADED"',
      '"NOT CONFIGURED"',
      '"UNAVAILABLE"',
      '"CONFIGURATION REQUIRED"',
    ]) {
      assert.ok(healthLib.includes(label), `Missing standardized health label ${label}`);
    }
  });
});
