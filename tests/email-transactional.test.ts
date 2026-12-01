import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  getEmailHealthDiagnostics,
  getResendServerConfig,
  isCustomerEmailDeliveryReady,
  maskEmailAddress,
  sanitizeEmailError,
  sendTransactionalEmail,
  type EmailDeliveryStatus,
  type EmailDeliveryStore,
} from "../src/lib/emailService.ts";
import {
  escapeHtml,
  renderAccountSecurityEmail,
  renderAdminLowStockEmail,
  renderAdminNewOrderEmail,
  renderAdminPaymentPaidEmail,
  renderOrderConfirmationEmail,
  renderPaymentFailedEmail,
  renderPaymentSuccessEmail,
  renderPasswordResetEmail,
  renderShippingNotificationEmail,
} from "../src/lib/emailTemplates.ts";

const ENV_KEYS = [
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
  "RESEND_SANDBOX_OWNER_EMAIL",
  "ADMIN_NOTIFICATION_EMAIL",
  "DATABASE_URL",
  "NEON_DATABASE_URL",
  "POSTGRES_URL",
] as const;

const savedEnv: Record<string, string | undefined> = {};

function makeMemoryStore(): EmailDeliveryStore & {
  records: Map<string, { status: EmailDeliveryStatus; attempts: number; errorSummary: string; providerMessageId: string | null }>;
} {
  const records = new Map<
    string,
    { status: EmailDeliveryStatus; attempts: number; errorSummary: string; providerMessageId: string | null }
  >();
  return {
    records,
    async claimSlot(params) {
      const existing = records.get(params.idempotencyKey);
      if (existing) {
        if (existing.status === "sent") {
          return { claimed: false, reason: "already_sent" };
        }
        if (existing.status === "pending") {
          return { claimed: false, reason: "in_flight" };
        }
      }
      records.set(params.idempotencyKey, {
        status: "pending",
        attempts: existing?.attempts ?? 0,
        errorSummary: "",
        providerMessageId: null,
      });
      return { claimed: true };
    },
    async recordOutcome(params) {
      records.set(params.idempotencyKey, {
        status: params.status,
        attempts: params.attempts,
        errorSummary: params.errorSummary || "",
        providerMessageId: params.providerMessageId ?? null,
      });
    },
  };
}

describe("Phase I: Transactional Email & Resend Integration", () => {
  beforeEach(() => {
    for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.ADMIN_NOTIFICATION_EMAIL;
    delete process.env.DATABASE_URL;
    delete process.env.NEON_DATABASE_URL;
    delete process.env.POSTGRES_URL;
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  it("fails safely when RESEND_API_KEY is unconfigured without throwing", async () => {
    const store = makeMemoryStore();
    const res = await sendTransactionalEmail(
      {
        idempotencyKey: "order_confirmation:BYL-TEST-1",
        eventType: "order_confirmation",
        recipientRole: "customer",
        to: "customer@example.com",
        subject: "Pesanan Diterima",
        html: "<p>Test</p>",
        text: "Test",
        referenceId: "BYL-TEST-1",
      },
      { store }
    );

    assert.equal(res.ok, false);
    assert.equal(res.skipped, true);
    assert.equal(res.status, "skipped_unconfigured");
    assert.equal(store.records.get("order_confirmation:BYL-TEST-1")?.status, "skipped_unconfigured");
  });

  it("blocks onboarding@resend.dev from sending to general customers while allowing owner sandbox alerts", async () => {
    process.env.RESEND_API_KEY = "re_test_secret_value_123456";
    process.env.ADMIN_NOTIFICATION_EMAIL = "owner@example.com";
    // RESEND_FROM_EMAIL unset => sandbox mode (onboarding@resend.dev)
    assert.equal(isCustomerEmailDeliveryReady(), false);

    const store = makeMemoryStore();
    let fetchCalls = 0;
    const mockFetch: typeof fetch = async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({ id: "re_sandbox_ok" }), { status: 200 });
    };

    const blockedCustomer = await sendTransactionalEmail(
      {
        idempotencyKey: "order_confirmation:BYL-GEN-1",
        eventType: "order_confirmation",
        recipientRole: "customer",
        to: "random.buyer@gmail.com",
        subject: "Pesanan",
        html: "<p>Hi</p>",
        text: "Hi",
      },
      { fetchFn: mockFetch, store }
    );
    assert.equal(blockedCustomer.ok, false);
    assert.equal(blockedCustomer.skipped, true);
    assert.equal(blockedCustomer.status, "skipped_unconfigured");
    assert.equal(fetchCalls, 0);

    const ownerAlert = await sendTransactionalEmail(
      {
        idempotencyKey: "admin_new_order:BYL-GEN-1",
        eventType: "admin_new_order",
        recipientRole: "admin",
        to: "owner@example.com",
        subject: "Admin Alert",
        html: "<p>Owner</p>",
        text: "Owner",
      },
      { fetchFn: mockFetch, store }
    );
    assert.equal(ownerAlert.ok, true);
    assert.equal(ownerAlert.status, "sent");
    assert.equal(fetchCalls, 1);
  });

  it("delivers email via Resend API and prevents duplicate notifications via idempotencyKey", async () => {
    process.env.RESEND_API_KEY = "re_test_secret_value_123456";
    process.env.RESEND_FROM_EMAIL = "Bylianiesa <no-reply@bylianiesa.my>";
    const store = makeMemoryStore();
    let fetchCalls = 0;

    const mockFetch: typeof fetch = async (input, init) => {
      fetchCalls += 1;
      assert.equal(String(input), "https://api.resend.com/emails");
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers.Authorization, "Bearer re_test_secret_value_123456");
      assert.equal(headers["Idempotency-Key"], "payment_success:BYL-PAY-1");
      return new Response(JSON.stringify({ id: "re_msg_001" }), { status: 200 });
    };

    const payload = {
      idempotencyKey: "payment_success:BYL-PAY-1",
      eventType: "payment_success" as const,
      recipientRole: "customer" as const,
      to: "buyer@example.com",
      subject: "Pembayaran Disahkan",
      html: "<p>Paid</p>",
      text: "Paid",
      referenceId: "BYL-PAY-1",
    };

    const first = await sendTransactionalEmail(payload, { fetchFn: mockFetch, store });
    const duplicate = await sendTransactionalEmail(payload, { fetchFn: mockFetch, store });

    assert.equal(first.ok, true);
    assert.equal(first.status, "sent");
    assert.equal(first.providerMessageId, "re_msg_001");
    assert.equal(duplicate.ok, true);
    assert.equal(duplicate.deduplicated, true);
    assert.equal(fetchCalls, 1);
  });

  it("retries transient Resend 5xx/429 failures and allows safe retry after terminal failure", async () => {
    process.env.RESEND_API_KEY = "re_test_secret_value_123456";
    process.env.RESEND_FROM_EMAIL = "Bylianiesa <no-reply@bylianiesa.my>";
    const store = makeMemoryStore();
    let calls = 0;

    const flakyFetch: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response("Temporary upstream error", { status: 503 });
      }
      return new Response(JSON.stringify({ id: "re_msg_retry_ok" }), { status: 200 });
    };

    const res = await sendTransactionalEmail(
      {
        idempotencyKey: "shipping_tracking:BYL-SHIP-1:MY123",
        eventType: "shipping_tracking",
        recipientRole: "customer",
        to: "buyer@example.com",
        subject: "Pesanan Dihantar",
        html: "<p>Shipped</p>",
        text: "Shipped",
      },
      { fetchFn: flakyFetch, store, retryDelaysMs: [1, 1] }
    );

    assert.equal(res.ok, true);
    assert.equal(res.attempts, 2);
    assert.equal(calls, 2);

    // Non-retriable 400 fails immediately without retries, and can be retried later
    let failCalls = 0;
    const badRequestFetch: typeof fetch = async () => {
      failCalls += 1;
      return new Response("Invalid domain with Bearer re_secret_key_999999", { status: 400 });
    };

    const failed = await sendTransactionalEmail(
      {
        idempotencyKey: "admin_new_order:BYL-FAIL-1",
        eventType: "admin_new_order",
        recipientRole: "admin",
        to: "admin@example.com",
        subject: "Admin Order",
        html: "<p>Order</p>",
        text: "Order",
      },
      { fetchFn: badRequestFetch, store, retryDelaysMs: [1, 1] }
    );

    assert.equal(failed.ok, false);
    assert.equal(failed.status, "failed");
    assert.equal(failed.attempts, 1);
    assert.equal(failCalls, 1);
    assert.ok(!String(failed.error).includes("re_secret_key_999999"));
  });

  it("masks PII emails, sanitizes secret tokens in errors, and never exposes API key in diagnostics", async () => {
    process.env.RESEND_API_KEY = "re_live_super_secret_token_abc123";
    process.env.ADMIN_NOTIFICATION_EMAIL = "owner@bylianiesa.my, ops@bylianiesa.my";

    assert.equal(maskEmailAddress("syafirul@example.com"), "sy***@example.com");
    const sanitized = sanitizeEmailError(
      new Error("Failed Bearer re_live_super_secret_token_abc123 https://x.my/account?resetToken=abcdef1234")
    );
    assert.ok(!sanitized.includes("re_live_super_secret_token_abc123"));
    assert.ok(!sanitized.includes("abcdef1234"));

    const config = getResendServerConfig();
    assert.equal(config.configured, true);
    assert.equal(config.adminRecipients.length, 2);

    const diag = await getEmailHealthDiagnostics();
    const serialized = JSON.stringify(diag);
    assert.equal(diag.configured, true);
    assert.equal(diag.adminRecipientCount, 2);
    assert.ok(!serialized.includes("re_live_super_secret_token_abc123"));
  });

  it("renders all 9 branded email templates cleanly with HTML escaping and zero em dashes", () => {
    const siteUrl = "https://bylianiesa.vercel.app";
    const samples = [
      renderOrderConfirmationEmail({
        siteUrl,
        orderNumber: "BYL-001",
        customerName: "<script>alert(1)</script>Aina",
        items: [{ nameMs: "Charm <b>Butterfly</b>", nameEn: "Butterfly Charm", quantity: 2, lineTotalSen: 2000 }],
        subtotalSen: 2000,
        discountSen: 0,
        shippingSen: 1000,
        totalSen: 3000,
        shippingMethodName: "Pos Standard",
      }),
      renderPaymentSuccessEmail({
        siteUrl,
        orderNumber: "BYL-001",
        customerName: "Aina",
        transactionId: "TXN-777",
        items: [{ nameMs: "Charm Butterfly", nameEn: "Butterfly Charm", quantity: 2, lineTotalSen: 2000 }],
        totalSen: 3000,
      }),
      renderPaymentFailedEmail({
        siteUrl,
        orderNumber: "BYL-001",
        customerName: "Aina",
        statusLabel: "Gagal / Unsuccessful",
        totalSen: 3000,
      }),
      renderShippingNotificationEmail({
        siteUrl,
        orderNumber: "BYL-001",
        customerName: "Aina",
        courierName: "Pos Laju",
        trackingNumber: "MY123456789",
        estimatedDelivery: "2-3 hari bekerja",
      }),
      renderPasswordResetEmail({
        siteUrl,
        customerName: "Aina",
        resetUrl: `${siteUrl}/account?resetToken=0123456789abcdef`,
      }),
      renderAccountSecurityEmail({
        siteUrl,
        customerName: "Aina",
        actionType: "password_reset",
        occurredAtIso: "2026-12-01T11:00:00.000Z",
      }),
      renderAdminNewOrderEmail({
        siteUrl,
        orderNumber: "BYL-001",
        itemCount: 2,
        totalSen: 3000,
        shippingState: "SGR",
      }),
      renderAdminPaymentPaidEmail({
        siteUrl,
        orderNumber: "BYL-001",
        transactionId: "TXN-777",
        totalSen: 3000,
        itemCount: 2,
      }),
      renderAdminLowStockEmail({
        siteUrl,
        alerts: [{ sku: "BYL-CHM-01", nameMs: "Charm Butterfly", stockQuantity: 2, threshold: 5 }],
      }),
    ];

    assert.equal(escapeHtml("<a>&\"'"), "&lt;a&gt;&amp;&quot;&#39;");
    for (const mail of samples) {
      assert.ok(mail.subject.length > 5);
      assert.ok(mail.html.includes("Bylianiesa"));
      assert.ok(mail.text.length > 20);
      assert.ok(!mail.html.includes("<script>"));
      assert.ok(!mail.html.includes("\u2014"));
      assert.ok(!mail.text.includes("\u2014"));
    }
  });
});
