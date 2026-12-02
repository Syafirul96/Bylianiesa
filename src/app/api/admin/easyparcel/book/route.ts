import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { bookEasyParcelShipmentForPaidOrder } from "@/lib/easyparcelStorage";
import { recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_easyparcel_book",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 20,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many shipment booking requests. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;

  const rec = bodyRes.data;
  const orderNumber =
    typeof rec.orderNumber === "string" ? rec.orderNumber.trim().toUpperCase() : "";
  if (!orderNumber) {
    return noStoreJson({ ok: false, error: "orderNumber is required." }, 400);
  }

  const serviceId =
    typeof rec.serviceId === "string" ? rec.serviceId.trim().slice(0, 80) : "";
  const collectDate =
    typeof rec.collectDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rec.collectDate.trim())
      ? rec.collectDate.trim()
      : undefined;

  const overrideCourier = serviceId
    ? {
        serviceId,
        courierId:
          typeof rec.courierId === "string" ? rec.courierId.trim().slice(0, 80) : undefined,
        courierName:
          typeof rec.courierName === "string"
            ? rec.courierName.trim().slice(0, 100)
            : undefined,
        serviceName:
          typeof rec.serviceName === "string"
            ? rec.serviceName.trim().slice(0, 120)
            : undefined,
        serviceDetail:
          typeof rec.serviceDetail === "string"
            ? rec.serviceDetail.trim().slice(0, 60)
            : undefined,
        deliveryEta:
          typeof rec.deliveryEta === "string"
            ? rec.deliveryEta.trim().slice(0, 80)
            : undefined,
        priceSen:
          typeof rec.priceSen === "number" &&
          Number.isInteger(rec.priceSen) &&
          rec.priceSen >= 0
            ? rec.priceSen
            : undefined,
        dropoffPointId:
          typeof rec.dropoffPointId === "string" && rec.dropoffPointId.trim()
            ? rec.dropoffPointId.trim().slice(0, 40)
            : undefined,
        dropoffPointName:
          typeof rec.dropoffPointName === "string" && rec.dropoffPointName.trim()
            ? rec.dropoffPointName.trim().slice(0, 120)
            : undefined,
      }
    : undefined;

  const result = await bookEasyParcelShipmentForPaidOrder({
    orderNumber,
    actor: auth.username,
    overrideCourier,
    collectDate,
  });

  await recordAdminActivity({
    actor: auth.username,
    action: "easyparcel.shipment.book",
    targetType: "order",
    targetId: orderNumber,
    details: result.ok
      ? {
          reused: result.reused,
          easyparcelOrderNo: result.shipment.easyparcelOrderNo,
          awbNumber: result.shipment.awbNumber,
          courierName: result.shipment.courierName,
          shipmentStatus: result.shipment.shipmentStatus,
        }
      : {
          failed: true,
          code: result.code,
          error: result.error,
        },
  });

  if (!result.ok) {
    return noStoreJson(
      {
        ok: false,
        code: result.code,
        error: result.error,
        ...(result.shipment ? { shipment: result.shipment } : {}),
      },
      result.status
    );
  }

  return noStoreJson(
    {
      ok: true,
      reused: result.reused,
      shipment: result.shipment,
    },
    200
  );
}
