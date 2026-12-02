import crypto from "node:crypto";
import { after } from "next/server";
import { getClientRateKey, noStoreJson } from "@/lib/adminAuth";
import {
  fetchBayarcashTransactionFromApi,
  getBayarcashServerConfig,
} from "@/lib/bayarcash";
import {
  getCustomerSafeShipmentTracking,
  maybeAutoBookEasyParcelForPaidOrder,
} from "@/lib/easyparcelStorage";
import { notifyBayarcashOutcome } from "@/lib/orderNotificationService";
import {
  applyVerifiedBayarcashTransaction,
  getOrderByNumber,
} from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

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
  const rate = await consumeRateLimit({
    namespace: "order_status_poll",
    key: getClientRateKey(req),
    limit: 60,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many status checks. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const { orderNumber } = await context.params;
  const cleanedOrderNumber = (orderNumber || "").trim().toUpperCase();
  if (!/^[A-Z0-9-]{6,30}$/.test(cleanedOrderNumber)) {
    return noStoreJson({ ok: false, error: "Invalid order number." }, 400);
  }

  const url = new URL(req.url);
  const token = (url.searchParams.get("token") || "").trim();
  const txIdHint = (url.searchParams.get("transactionId") || "").trim();

  let order: Awaited<ReturnType<typeof getOrderByNumber>> = null;
  try {
    order = await getOrderByNumber(cleanedOrderNumber);
  } catch {
    return noStoreJson(
      { ok: false, error: "Order status service is temporarily unavailable." },
      503
    );
  }
  if (!order || !safeTokenMatch(order.accessToken, token)) {
    return noStoreJson({ ok: false, error: "Order not found." }, 404);
  }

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
          if (applied.transitionedToPaid && applied.order.paymentStatus === "paid") {
            await maybeAutoBookEasyParcelForPaidOrder(applied.order).catch(() => {});
            order = (await getOrderByNumber(order.orderNumber)) ?? order;
          }
          const notifiedOrder = order;
          const transitionedToPaid = applied.transitionedToPaid;
          const verifiedTransactionId = verifiedTx.transactionId;
          after(async () => {
            await notifyBayarcashOutcome({
              order: notifiedOrder,
              transitionedToPaid,
              transactionId: verifiedTransactionId,
            }).catch(() => {});
          });
        }
      }
    }
  }

  const shipment = await getCustomerSafeShipmentTracking(order.orderNumber, {
    allowLiveRefresh: false,
  }).catch(() => null);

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
        discountSen: order.discountSen,
        couponCode: order.couponCode,
        shippingSen: order.shippingSen,
        totalSen: order.totalSen,
        shippingMethodName: order.shippingMethodName,
        shippingState: order.shippingState,
        shippingPostcode: order.shippingPostcode,
        trackingNumber: shipment?.trackingNumber || order.trackingNumber,
        courierName: shipment?.courierName || order.courierName,
        estimatedDelivery: shipment?.estimatedDelivery || order.estimatedDelivery,
        shipment,
        paidAt: order.paidAt,
        createdAt: order.createdAt,
        items: order.items,
      },
    },
    200
  );
}
