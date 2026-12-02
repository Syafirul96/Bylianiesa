import { after } from "next/server";
import {
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  roleHasPermission,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { notifyOrderShipped } from "@/lib/orderNotificationService";
import {
  listOrdersForAdmin,
  recordAdminActivity,
  updateOrderFulfillmentStatus,
  updateOrderTrackingDetails,
  type OrderLifecycleStatus,
} from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth("orders:read");
  if (!auth.ok) return auth.response;

  const canViewFullPii = roleHasPermission(auth.role, "orders:write");
  const orders = await listOrdersForAdmin(100);
  const safeOrders = orders.map(({ accessToken: _token, ...rest }) => {
    void _token;
    if (canViewFullPii) return rest;
    const phone = rest.customerPhone || "";
    const maskedPhone =
      phone.length > 4 ? `${"*".repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}` : "****";
    return {
      ...rest,
      customerPhone: maskedPhone,
      shippingAddressLine1: "[Restricted]",
      shippingAddressLine2: "",
    };
  });

  return noStoreJson({ ok: true, count: safeOrders.length, orders: safeOrders }, 200);
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("orders:write");
  if (!auth.ok) return auth.response;

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;
  const orderNumber =
    typeof rec.orderNumber === "string" ? rec.orderNumber.trim().toUpperCase() : "";
  const status =
    typeof rec.status === "string"
      ? (rec.status.trim() as OrderLifecycleStatus)
      : "";
  const trackingNumber =
    typeof rec.trackingNumber === "string" ? rec.trackingNumber : undefined;
  const courierName =
    typeof rec.courierName === "string" ? rec.courierName : undefined;
  const estimatedDelivery =
    typeof rec.estimatedDelivery === "string" ? rec.estimatedDelivery : undefined;

  if (!orderNumber) {
    return noStoreJson({ ok: false, error: "orderNumber is required." }, 400);
  }

  if (status) {
    const updated = await updateOrderFulfillmentStatus(
      orderNumber,
      status as OrderLifecycleStatus,
      { trackingNumber, courierName, estimatedDelivery }
    );
    if (!updated.ok) {
      return noStoreJson({ ok: false, error: updated.error }, updated.status);
    }

    const { accessToken: _token, ...safeOrder } = updated.order;
    void _token;
    if (status === "shipped") {
      after(async () => {
        await notifyOrderShipped(updated.order).catch(() => {});
      });
    }
    await recordAdminActivity({
      actor: auth.username,
      action: "order.status_updated",
      targetType: "order",
      targetId: orderNumber,
      details: {
        status,
        ...(trackingNumber !== undefined ? { trackingNumber } : {}),
        ...(courierName !== undefined ? { courierName } : {}),
      },
    });
    return noStoreJson({ ok: true, order: safeOrder }, 200);
  }

  if (
    trackingNumber !== undefined ||
    courierName !== undefined ||
    estimatedDelivery !== undefined
  ) {
    const updated = await updateOrderTrackingDetails(orderNumber, {
      trackingNumber: trackingNumber ?? "",
      courierName: courierName ?? "",
      estimatedDelivery: estimatedDelivery ?? "",
    });
    if (!updated.ok) {
      return noStoreJson({ ok: false, error: updated.error }, updated.status);
    }
    const { accessToken: _token, ...safeOrder } = updated.order;
    void _token;
    if (updated.order.status === "shipped" && safeOrder.trackingNumber) {
      after(async () => {
        await notifyOrderShipped(updated.order).catch(() => {});
      });
    }
    await recordAdminActivity({
      actor: auth.username,
      action: "order.tracking_updated",
      targetType: "order",
      targetId: orderNumber,
      details: {
        trackingNumber: safeOrder.trackingNumber,
        courierName: safeOrder.courierName,
        estimatedDelivery: safeOrder.estimatedDelivery,
      },
    });
    return noStoreJson({ ok: true, order: safeOrder }, 200);
  }

  return noStoreJson(
    { ok: false, error: "status or tracking details are required." },
    400
  );
}
