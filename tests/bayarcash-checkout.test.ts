import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  APPROVED_BAYARCASH_CHANNEL_IDS,
  computeBayarcashChecksum,
  createPaymentIntentChecksum,
  filterApprovedBayarcashChannels,
  isApprovedBayarcashChannelId,
  isBayarcashTransactionSuccessful,
  isOrderPaymentExpired,
  isValidBayarcashCurrency,
  mapBayarcashStatusCode,
  parseBayarcashAmountToSen,
  TRANSACTION_CALLBACK_CHECKSUM_FIELDS,
  verifyPreTransactionCallbackChecksum,
  verifyReturnUrlChecksum,
  verifyTransactionCallbackChecksum,
} from "../src/lib/bayarcash.ts";

describe("Bayarcash API v3: Channels, Checksums & Transaction Verification", () => {
  const testSecret = "test_bayarcash_secret_key_for_unit_tests";

  it("allows ONLY merchant-approved channels (FPX=1, DuitNow DOBW=5, DuitNow QR=6)", () => {
    assert.deepEqual(APPROVED_BAYARCASH_CHANNEL_IDS, [1, 5, 6]);
    assert.equal(isApprovedBayarcashChannelId(1), true);
    assert.equal(isApprovedBayarcashChannelId(5), true);
    assert.equal(isApprovedBayarcashChannelId(6), true);

    // Reject unapproved channels (e.g. FPX B2B=2, Direct Debit=3, Cards=12, BNPL=9)
    assert.equal(isApprovedBayarcashChannelId(2), false);
    assert.equal(isApprovedBayarcashChannelId(3), false);
    assert.equal(isApprovedBayarcashChannelId(9), false);
    assert.equal(isApprovedBayarcashChannelId(12), false);

    const filtered = filterApprovedBayarcashChannels([12, 2, 6, 1, 9, 6]);
    assert.deepEqual(
      filtered.map((c) => c.id),
      [1, 6]
    );
    assert.equal(filtered[0].code, "FPX");
    assert.equal(filtered[1].code, "DUITNOW_QR");
  });

  it("computes deterministic payment-intent HMAC-SHA256 checksum using alphabetical pipe order", () => {
    const checksumA = createPaymentIntentChecksum(testSecret, {
      payment_channel: 1,
      order_number: "BYL-20261129-A1B2C3",
      amount: "45.90",
      payer_name: "Aisyah Rahman",
      payer_email: "aisyah@example.com",
    });

    // Manually verify exact alphabetical order: amount|order_number|payer_email|payer_name|payment_channel
    const checksumB = computeBayarcashChecksum(
      testSecret,
      {
        payer_email: "aisyah@example.com",
        amount: "45.90",
        payment_channel: 1,
        payer_name: "Aisyah Rahman",
        order_number: "BYL-20261129-A1B2C3",
      },
      ["amount", "order_number", "payer_email", "payer_name", "payment_channel"]
    );

    assert.equal(checksumA, checksumB);
    assert.match(checksumA, /^[0-9a-f]{64}$/);
  });

  it("verifies valid transaction callback checksums and rejects tampered payloads", () => {
    const payload: Record<string, unknown> = {
      record_type: "transaction",
      transaction_id: "trx_abc123456",
      exchange_reference_number: "EXR-998877",
      exchange_transaction_id: "EXT-554433",
      order_number: "BYL-20261129-A1B2C3",
      currency: "MYR",
      amount: "45.90",
      payer_name: "Aisyah Rahman",
      payer_email: "aisyah@example.com",
      payer_bank_name: "Maybank2U",
      status: "3",
      status_description: "Successful",
      datetime: "2026-11-29 18:15:00",
    };

    const validChecksum = computeBayarcashChecksum(
      testSecret,
      payload,
      TRANSACTION_CALLBACK_CHECKSUM_FIELDS
    );
    assert.equal(
      verifyTransactionCallbackChecksum(testSecret, {
        ...payload,
        checksum: validChecksum,
      }),
      true
    );

    // Tampered amount must fail verification
    assert.equal(
      verifyTransactionCallbackChecksum(testSecret, {
        ...payload,
        amount: "0.01",
        checksum: validChecksum,
      }),
      false
    );

    // Tampered status must fail verification
    assert.equal(
      verifyTransactionCallbackChecksum(testSecret, {
        ...payload,
        status: "2",
        checksum: validChecksum,
      }),
      false
    );

    // Wrong secret key must fail verification
    assert.equal(
      verifyTransactionCallbackChecksum("wrong_secret", {
        ...payload,
        checksum: validChecksum,
      }),
      false
    );
  });

  it("verifies pre-transaction and return URL checksums safely", () => {
    const prePayload: Record<string, unknown> = {
      record_type: "pre_transaction",
      exchange_reference_number: "EXR-112233",
      order_number: "BYL-20261129-FF0011",
    };
    const preChecksum = computeBayarcashChecksum(testSecret, prePayload, [
      "record_type",
      "exchange_reference_number",
      "order_number",
    ]);
    assert.equal(
      verifyPreTransactionCallbackChecksum(testSecret, {
        ...prePayload,
        checksum: preChecksum,
      }),
      true
    );

    const returnPayload: Record<string, unknown> = {
      transaction_id: "trx_ret123",
      exchange_reference_number: "EXR-112233",
      exchange_transaction_id: "EXT-112233",
      order_number: "BYL-20261129-FF0011",
      currency: "MYR",
      amount: "19.90",
      payer_bank_name: "CIMB Clicks",
      status: "3",
      status_description: "Successful",
    };
    const retChecksum = computeBayarcashChecksum(testSecret, returnPayload, [
      "transaction_id",
      "exchange_reference_number",
      "exchange_transaction_id",
      "order_number",
      "currency",
      "amount",
      "payer_bank_name",
      "status",
      "status_description",
    ]);
    assert.equal(
      verifyReturnUrlChecksum(testSecret, {
        ...returnPayload,
        checksum: retChecksum,
      }),
      true
    );
  });

  it("marks orders PAID strictly and ONLY when Bayarcash status code === 3", () => {
    assert.equal(isBayarcashTransactionSuccessful(3), true);
    assert.equal(mapBayarcashStatusCode(3), "paid");

    for (const nonPaidCode of [0, 1, 2, 4, 5, 99, -1]) {
      assert.equal(isBayarcashTransactionSuccessful(nonPaidCode), false);
      assert.notEqual(mapBayarcashStatusCode(nonPaidCode), "paid");
    }

    assert.equal(mapBayarcashStatusCode(0), "pending");
    assert.equal(mapBayarcashStatusCode(1), "pending");
    assert.equal(mapBayarcashStatusCode(2), "failed");
    assert.equal(mapBayarcashStatusCode(4), "cancelled");
    assert.equal(mapBayarcashStatusCode(5), "abandoned");
  });

  it("parses Bayarcash MYR decimal amounts into exact integer sen", () => {
    assert.equal(parseBayarcashAmountToSen("19.90"), 1990);
    assert.equal(parseBayarcashAmountToSen("10.00"), 1000);
    assert.equal(parseBayarcashAmountToSen(10.9), 1090);
    assert.equal(parseBayarcashAmountToSen("0.00"), 0);
    assert.equal(parseBayarcashAmountToSen("invalid"), null);
  });

  it("enforces MYR currency validation and 30-minute payment expiration safely", () => {
    assert.equal(isValidBayarcashCurrency("MYR"), true);
    assert.equal(isValidBayarcashCurrency("myr"), true);
    assert.equal(isValidBayarcashCurrency("USD"), false);
    assert.equal(isValidBayarcashCurrency("SGD"), false);
    assert.equal(isValidBayarcashCurrency(""), false);

    const nowMs = Date.parse("2026-11-29T12:00:00.000Z");
    const pastIso = "2026-11-29T11:29:00.000Z";
    const futureIso = "2026-11-29T12:25:00.000Z";

    assert.equal(isOrderPaymentExpired(pastIso, "pending", nowMs), true);
    assert.equal(isOrderPaymentExpired(pastIso, "unpaid", nowMs), true);
    assert.equal(isOrderPaymentExpired(pastIso, "paid", nowMs), false);
    assert.equal(isOrderPaymentExpired(futureIso, "pending", nowMs), false);
  });
});
