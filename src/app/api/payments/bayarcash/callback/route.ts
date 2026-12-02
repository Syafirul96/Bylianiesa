import { after } from "next/server";
import { getClientRateKey, noStoreJson } from "@/lib/adminAuth";
import {
  fetchBayarcashTransactionFromApi,
  getBayarcashServerConfig,
  isValidBayarcashCurrency,
  parseBayarcashAmountToSen,
  verifyPreTransactionCallbackChecksum,
  verifyTransactionCallbackChecksum,
} from "@/lib/bayarcash";
import { maybeAutoBookEasyParcelForPaidOrder } from "@/lib/easyparcelStorage";
import { notifyBayarcashOutcome } from "@/lib/orderNotificationService";
import { applyVerifiedBayarcashTransaction } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const MAX_CALLBACK_BYTES = 65_536;

async function parseCallbackPayload(
  req: Request
): Promise<Record<string, unknown> | null> {
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_CALLBACK_BYTES) {
    return null;
  }
  const contentType = (req.headers.get("content-type") || "").toLowerCase();
  const rawText = await req.text();
  if (!rawText.trim() || Buffer.byteLength(rawText, "utf8") > MAX_CALLBACK_BYTES) {
    return null;
  }

  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(rawText);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  }

  // Bayarcash sends application/x-www-form-urlencoded by default
  const params = new URLSearchParams(rawText);
  const out: Record<string, unknown> = {};
  for (const [k, v] of params.entries()) {
    out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export async function POST(req: Request) {
  const rate = await consumeRateLimit({
    namespace: "bayarcash_callback",
    key: getClientRateKey(req),
    limit: 120,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many callback requests." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const config = getBayarcashServerConfig();
  if (!config.configured) {
    return noStoreJson(
      { ok: false, error: "Bayarcash callback secret is not configured." },
      503
    );
  }

  const payload = await parseCallbackPayload(req);
  if (!payload) {
    return noStoreJson({ ok: false, error: "Invalid callback payload." }, 400);
  }

  const recordType = String(payload.record_type || "").trim().toLowerCase();

  // Pre-transaction notification (does not settle payment)
  if (recordType === "pre_transaction") {
    const validPre = verifyPreTransactionCallbackChecksum(
      config.apiSecretKey,
      payload
    );
    if (!validPre) {
      return noStoreJson({ ok: false, error: "Invalid callback checksum." }, 403);
    }
    return noStoreJson({ ok: true, acknowledged: "pre_transaction" }, 200);
  }

  // Transaction callback: MUST verify HMAC-SHA256 checksum using server API secret key
  const checksumValid = verifyTransactionCallbackChecksum(
    config.apiSecretKey,
    payload
  );
  if (!checksumValid) {
    return noStoreJson({ ok: false, error: "Invalid callback checksum." }, 403);
  }

  const orderNumber = String(payload.order_number || "").trim();
  const transactionId = String(payload.transaction_id || "").trim();
  let merchantReference = String(payload.exchange_reference_number || "").trim();
  let currency = String(payload.currency || "MYR").trim().toUpperCase();
  let statusCode = Number(payload.status);
  let statusDescription = String(payload.status_description || "");
  let amountSen = parseBayarcashAmountToSen(payload.amount);
  let verifiedViaApi = false;
  let paymentChannel: number | null = Number.isInteger(Number(payload.payment_channel))
    ? Number(payload.payment_channel)
    : null;

  if (!orderNumber || !transactionId || !Number.isInteger(statusCode) || amountSen === null) {
    return noStoreJson({ ok: false, error: "Missing required transaction fields." }, 400);
  }

  if (!isValidBayarcashCurrency(currency)) {
    return noStoreJson({ ok: false, error: "Unsupported currency." }, 422);
  }

  // Independent server-to-server cross-verification against Bayarcash GET /v3/transactions/{id}
  const apiTx = await fetchBayarcashTransactionFromApi(config, transactionId);
  if (apiTx) {
    if (apiTx.orderNumber !== orderNumber) {
      return noStoreJson(
        { ok: false, error: "Order number mismatch during transaction verification." },
        422
      );
    }
    verifiedViaApi = true;
    merchantReference = apiTx.merchantReference || merchantReference;
    currency = apiTx.currency || currency;
    statusCode = apiTx.statusCode;
    statusDescription = apiTx.statusDescription || statusDescription;
    amountSen = apiTx.amountSen;
    if (apiTx.paymentChannel !== null) {
      paymentChannel = apiTx.paymentChannel;
    }
  }

  let applied: Awaited<ReturnType<typeof applyVerifiedBayarcashTransaction>>;
  try {
    applied = await applyVerifiedBayarcashTransaction({
      orderNumber,
      transactionId,
      merchantReference,
      currency,
      paymentChannel,
      statusCode,
      statusDescription,
      amountSen,
      verifiedChecksum: checksumValid,
      verifiedViaApi,
      rawPayload: payload,
    });
  } catch {
    return noStoreJson(
      { ok: false, error: "Temporary database error while recording payment callback." },
      503
    );
  }

  if (!applied.ok) {
    return noStoreJson({ ok: false, error: applied.error }, applied.status);
  }

  if (applied.transitionedToPaid && applied.order.paymentStatus === "paid") {
    await maybeAutoBookEasyParcelForPaidOrder(applied.order).catch(() => {});
  }

  after(async () => {
    await notifyBayarcashOutcome({
      order: applied.order,
      transitionedToPaid: applied.transitionedToPaid,
      transactionId,
    }).catch(() => {});
  });

  return noStoreJson(
    {
      ok: true,
      orderNumber: applied.order.orderNumber,
      status: applied.order.status,
      paymentStatus: applied.order.paymentStatus,
    },
    200
  );
}
