import assert from "node:assert/strict";
import crypto from "node:crypto";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  createSessionToken,
  hashPasswordScrypt,
  isAdminConfigured,
  isPlaintextAdminPasswordFallbackActive,
  isSessionSecretStrong,
  isUsingHashedAdminPassword,
  verifyAdminCredentials,
  verifySameOrigin,
  verifySessionToken,
} from "../src/lib/adminAuthCore.ts";
import { roleHasPermission } from "../src/lib/adminRbac.ts";
import {
  computeBayarcashChecksum,
  isBayarcashTransactionSuccessful,
  isValidBayarcashCurrency,
  parseBayarcashAmountToSen,
  TRANSACTION_CALLBACK_CHECKSUM_FIELDS,
  verifyTransactionCallbackChecksum,
} from "../src/lib/bayarcash.ts";

const ENV_KEYS = [
  "ADMIN_USERNAME",
  "ADMIN_PASSWORD",
  "ADMIN_PASSWORD_HASH",
  "ADMIN_SESSION_SECRET",
] as const;

const savedEnv: Record<string, string | undefined> = {};

function signCustomPayload(payload: Record<string, unknown>, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded, "utf8")
    .digest("base64url");
  return `${encoded}.${sig}`;
}

describe("Phase H: Security Hardening Regression Suite", () => {
  beforeEach(() => {
    for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
    process.env.ADMIN_USERNAME = "secadmin";
    process.env.ADMIN_SESSION_SECRET = "strong-phase-h-session-secret-0123456789abcdef";
    process.env.ADMIN_PASSWORD_HASH = hashPasswordScrypt("StrongHashPass!2026");
    delete process.env.ADMIN_PASSWORD;
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  it("rejects session tokens with missing or invalid roles instead of escalating to super_admin", () => {
    const secret = process.env.ADMIN_SESSION_SECRET!;
    const nowSec = Math.floor(Date.now() / 1000);

    const missingRoleToken = signCustomPayload(
      { sub: "secadmin", iat: nowSec, exp: nowSec + 3600, jti: "jti-missing-role-01" },
      secret
    );
    assert.equal(verifySessionToken(missingRoleToken).valid, false);

    const bogusRoleToken = signCustomPayload(
      { sub: "secadmin", role: "root_god_mode", iat: nowSec, exp: nowSec + 3600, jti: "jti-bogus-role-01" },
      secret
    );
    assert.equal(verifySessionToken(bogusRoleToken).valid, false);
  });

  it("enforces >= 32-character ADMIN_SESSION_SECRET and rejects weak secrets", () => {
    process.env.ADMIN_SESSION_SECRET = "too-short-secret-20";
    assert.equal(isSessionSecretStrong(), false);
    assert.equal(isAdminConfigured(), false);
    assert.throws(() => createSessionToken("secadmin", "super_admin", "env"));

    process.env.ADMIN_SESSION_SECRET = "valid-32-plus-char-session-secret-123456";
    assert.equal(isSessionSecretStrong(), true);
    assert.equal(isAdminConfigured(), true);
  });

  it("prioritizes ADMIN_PASSWORD_HASH over plaintext ADMIN_PASSWORD and reports posture accurately", () => {
    assert.equal(isUsingHashedAdminPassword(), true);
    assert.equal(isPlaintextAdminPasswordFallbackActive(), false);

    // Even if legacy plaintext ADMIN_PASSWORD is also present, hash takes precedence
    process.env.ADMIN_PASSWORD = "LegacyPlainPassword123";
    assert.equal(verifyAdminCredentials("secadmin", "StrongHashPass!2026"), true);
    assert.equal(verifyAdminCredentials("secadmin", "LegacyPlainPassword123"), false);

    // Rejects weak (< 8 char) plaintext passwords even when hash is absent
    delete process.env.ADMIN_PASSWORD_HASH;
    process.env.ADMIN_PASSWORD = "short";
    assert.equal(verifyAdminCredentials("secadmin", "short"), false);
  });

  it("preserves session source claim ('db' vs 'env') and enforces strict RBAC separation", () => {
    const dbToken = createSessionToken("ops.staff", "operations", "db");
    const verified = verifySessionToken(dbToken);
    assert.equal(verified.valid, true);
    if (verified.valid) {
      assert.equal(verified.role, "operations");
      assert.equal(verified.source, "db");
    }
    assert.equal(roleHasPermission("operations", "content:write"), false);
    assert.equal(roleHasPermission("content_editor", "content:write"), true);
    assert.equal(roleHasPermission("finance", "orders:write"), false);
  });

  it("rejects headerless mutating CSRF requests without Origin, Referer, or Sec-Fetch-Site", () => {
    const headerlessPost = new Request("https://bylianiesa.vercel.app/api/admin/users", {
      method: "POST",
      headers: { host: "bylianiesa.vercel.app" },
    });
    assert.equal(verifySameOrigin(headerlessPost), false);

    const noneFetchPost = new Request("https://bylianiesa.vercel.app/api/admin/users", {
      method: "POST",
      headers: { host: "bylianiesa.vercel.app", "sec-fetch-site": "none" },
    });
    assert.equal(verifySameOrigin(noneFetchPost), false);

    const sameOriginPost = new Request("https://bylianiesa.vercel.app/api/admin/users", {
      method: "POST",
      headers: { host: "bylianiesa.vercel.app", "sec-fetch-site": "same-origin" },
    });
    assert.equal(verifySameOrigin(sameOriginPost), true);
  });

  it("validates Bayarcash HMAC checksums, MYR currency, positive amounts, and strict status=3", () => {
    const secret = "bayarcash-test-secret-key";
    const basePayload: Record<string, unknown> = {
      record_type: "transaction_by_order",
      transaction_id: "TX-12345",
      exchange_reference_number: "REF-12345",
      exchange_transaction_id: "EX-999",
      order_number: "BYL-TEST-001",
      currency: "MYR",
      amount: "64.00",
      payer_name: "Aina",
      payer_email: "aina@example.com",
      payer_bank_name: "Maybank2u",
      status: "3",
      status_description: "Successful",
      datetime: "2026-12-01 10:00:00",
    };
    const checksum = computeBayarcashChecksum(
      secret,
      basePayload,
      TRANSACTION_CALLBACK_CHECKSUM_FIELDS
    );

    assert.equal(verifyTransactionCallbackChecksum(secret, { ...basePayload, checksum }), true);
    assert.equal(
      verifyTransactionCallbackChecksum(secret, { ...basePayload, amount: "1.00", checksum }),
      false
    );
    assert.equal(isValidBayarcashCurrency("MYR"), true);
    assert.equal(isValidBayarcashCurrency("USD"), false);
    assert.equal(parseBayarcashAmountToSen("64.00"), 6400);
    assert.equal(isBayarcashTransactionSuccessful(3), true);
    assert.equal(isBayarcashTransactionSuccessful(2), false);
  });
});
