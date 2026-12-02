import { after } from "next/server";
import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { syncEasyParcelShipmentStatus } from "@/lib/easyparcelStorage";
import { notifyOrderShipped } from "@/lib/orderNotificationService";
import { getOrderByNumber, recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_easyparcel_sync",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many sync requests. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 8_192);
  if (!bodyRes.ok) return bodyRes.response;

  const orderNumber =
    typeof bodyRes.data.orderNumber === "string"
      ? bodyRes.data.orderNumber.trim().toUpperCase()
      : "";
  if (!orderNumber) {
    return noStoreJson({ ok: false, error: "orderNumber is required." }, 400);
  }

  const synced = await syncEasyParcelShipmentStatus(orderNumber, auth.username);
  if (!synced.ok) {
    return noStoreJson(
      { ok: false, code: synced.code, error: synced.error },
      synced.status
    );
  }

  if (
    synced.shipment.shipmentStatus === "collected" ||
    synced.shipment.shipmentStatus === "in_transit"
  ) {
    after(async () => {
      const order = await getOrderByNumber(orderNumber).catch(() => null);
      if (order && order.status === "shipped") {
        await notifyOrderShipped(order).catch(() => {});
      }
    });
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "easyparcel.shipment.sync",
    targetType: "order",
    targetId: orderNumber,
    details: {
      shipmentStatus: synced.shipment.shipmentStatus,
      awbNumber: synced.shipment.awbNumber,
      eventsCount: synced.shipment.trackingEvents.length,
    },
  });

  return noStoreJson({ ok: true, shipment: synced.shipment }, 200);
}
