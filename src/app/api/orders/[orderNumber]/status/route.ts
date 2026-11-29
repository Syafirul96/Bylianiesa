import crypto from "node:crypto";
import { noStoreJson } from "@/lib/adminAuth";
import {
  fetchBayarcashTransactionFromApi,
  getBayarcashServerConfig,
} from "@/lib/bayarcash";
import {
  applyVerifiedBayarcashTransaction,
  getOrderByNumber,
} from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

function safeTokenMatch(expected: string, provided: string): boolean {
  if (!expected || !provided || expected.length !== provided.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "utf8"),
      Buffer.from(provided, "utf8")
    );
  } catch {
    return false;
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const cleanedOrderNumber = (orderNumber || "").trim().toUpperCase();
  if (!/^[A-Z0-9-]{6,30}$/.test(cleanedOrderNumber)) {
    return noStoreJson({ ok: false, error: "Invalid order number." }, 400);
  }

  const url = new URL(req.url);
  const token = (url.searchParams.get("token") || "").trim();
  const txIdHint = (url.searchParams.get("transactionId") || "").trim();

  let order = await getOrderByNumber(cleanedOrderNumber);
  if (!order || !safeTokenMatch(order.accessToken, token)) {
    return noStoreJson({ ok: false, error: "Order not found." }, 404);
  }

  // If still pending and customer returned with a Bayarcash transaction_id,
  // independently verify via Bayarcash API server-to-server (NEVER trusting query params).
  const candidateTxId = txIdHint || order.paymentTransactionId || "";
  if (order.paymentStatus !== "paid" && candidateTxId) {
    const config = getBayarcashServerConfig();
    if (config.configured) {
      const verifiedTx = await fetchBayarcashTransactionFromApi(
        config,
        candidateTxId
      );
      if (verifiedTx && verifiedTx.orderNumber === order.orderNumber) {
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
        if (applied.ok) {
          order = applied.order;
        }
      }
    }
  }

  return noStoreJson(
    {
      ok: true,
      order: {
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentChannel: order.paymentChannel,
        paymentTransactionId: order.paymentTransactionId,
        paymentExpiresAt: order.paymentExpiresAt,
        currency: order.currency,
        subtotalSen: order.subtotalSen,
        shippingSen: order.shippingSen,
        totalSen: order.totalSen,
        shippingMethodName: order.shippingMethodName,
        shippingState: order.shippingState,
        shippingPostcode: order.shippingPostcode,
        paidAt: order.paidAt,
        createdAt: order.createdAt,
        items: order.items,
      },
    },
    200
  );
}
