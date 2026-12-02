import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { cancelEasyParcelShipment } from "@/lib/easyparcelStorage";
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
    namespace: "admin_easyparcel_cancel",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 15,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many cancellation requests. Please wait a moment." },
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

  const remark =
    typeof bodyRes.data.remark === "string" && bodyRes.data.remark.trim()
      ? bodyRes.data.remark.trim().slice(0, 180)
      : "Cancelled by merchant admin";

  const result = await cancelEasyParcelShipment(orderNumber, auth.username, remark);

  await recordAdminActivity({
    actor: auth.username,
    action: "easyparcel.shipment.cancel",
    targetType: "order",
    targetId: orderNumber,
    details: result.ok
      ? { cancelled: true, message: result.message }
      : { cancelled: false, code: result.code },
  });

  if (!result.ok) {
    return noStoreJson(
      { ok: false, code: result.code, error: result.error },
      result.status
    );
  }

  return noStoreJson(
    { ok: true, shipment: result.shipment, message: result.message },
    200
  );
}
