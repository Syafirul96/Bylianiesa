import {
  noStoreJson,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  fetchBayarcashTransactionFromApi,
  getBayarcashServerConfig,
} from "@/lib/bayarcash";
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

  const config = getBayarcashServerConfig();
  if (!config.configured) {
    return noStoreJson(
      { ok: false, error: "Bayarcash API credentials are not configured on the server." },
      503
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ ok: false, error: "Invalid request payload." }, 400);
  }

  const rec = body as Record<string, unknown>;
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

  void notifyBayarcashOutcome({
    order: applied.order,
    transitionedToPaid: applied.transitionedToPaid,
    transactionId: verifiedTx.transactionId,
  }).catch(() => {});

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
