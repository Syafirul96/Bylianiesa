import { after } from "next/server";
import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { consumeRateLimit } from "@/lib/rateLimit";
import {
  fetchBayarcashTransactionFromApi,
  getBayarcashServerConfig,
} from "@/lib/bayarcash";
import { maybeAutoBookEasyParcelForPaidOrder } from "@/lib/easyparcelStorage";
import { notifyBayarcashOutcome } from "@/lib/orderNotificationService";
import {
  applyVerifiedBayarcashTransaction,
  getOrderByNumber,
  recordAdminActivity,
} from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

/**
 * Reconciles an order's Bayarcash transaction strictly by querying Bayarcash GET /v3/transactions/{id}
 * server-to-server. Never allows manually marking an unverified transaction PAID.
 */
export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("transactions:reconcile");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_reconcile",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 20,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many reconciliation requests. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const config = getBayarcashServerConfig();
  if (!config.configured) {
    return noStoreJson(
      { ok: false, error: "Bayarcash API credentials are not configured on the server." },
      503
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 8_192);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;
  const orderNumber =
    typeof rec.orderNumber === "string" ? rec.orderNumber.trim().toUpperCase() : "";
  const transactionId =
    typeof rec.transactionId === "string" ? rec.transactionId.trim() : "";

  if (!orderNumber || !transactionId) {
    return noStoreJson(
      { ok: false, error: "orderNumber and transactionId are required." },
      400
    );
  }

  const order = await getOrderByNumber(orderNumber);
  if (!order) {
    return noStoreJson({ ok: false, error: "Order not found." }, 404);
  }

  const verifiedTx = await fetchBayarcashTransactionFromApi(config, transactionId);
  if (!verifiedTx) {
    return noStoreJson(
      {
        ok: false,
        error: "Unable to verify this transaction ID with Bayarcash API.",
      },
      422
    );
  }

  if (verifiedTx.orderNumber !== order.orderNumber) {
    return noStoreJson(
      { ok: false, error: "Bayarcash transaction belongs to a different order." },
      422
    );
  }

  const applied = await applyVerifiedBayarcashTransaction({
    orderNumber: order.orderNumber,
    transactionId: verifiedTx.transactionId,
    merchantReference: verifiedTx.merchantReference,
    currency: verifiedTx.currency,
    paymentChannel: verifiedTx.paymentChannel,
    statusCode: verifiedTx.statusCode,
    statusDescription: verifiedTx.statusDescription,
    amountSen: verifiedTx.amountSen,
    verifiedChecksum: false,
    verifiedViaApi: true,
    rawPayload: verifiedTx.raw,
  });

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
      transactionId: verifiedTx.transactionId,
    }).catch(() => {});
  });

  await recordAdminActivity({
    actor: auth.username,
    action: "bayarcash.reconcile",
    targetType: "order",
    targetId: order.orderNumber,
    details: {
      transactionId: verifiedTx.transactionId,
      statusCode: verifiedTx.statusCode,
      transitionedToPaid: applied.transitionedToPaid,
    },
  });

  return noStoreJson(
    {
      ok: true,
      orderNumber: applied.order.orderNumber,
      status: applied.order.status,
      paymentStatus: applied.order.paymentStatus,
      transitionedToPaid: applied.transitionedToPaid,
    },
    200
  );
}
