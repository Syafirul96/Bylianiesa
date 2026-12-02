import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
} from "@/lib/adminAuth";
import { getCustomerSafeShipmentTracking } from "@/lib/easyparcelStorage";
import { findVerifiedOrderForTracking } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const rate = await consumeRateLimit({
    namespace: "order_track",
    key: getClientRateKey(req),
    limit: 15,
    windowSec: 60,
  });

  if (!rate.allowed) {
    return noStoreJson(
      {
        ok: false,
        messageMs: "Terlalu banyak percubaan semakan. Sila cuba lagi sebentar.",
        messageEn: "Too many tracking requests. Please wait a moment and try again.",
      },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 8_192);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;
  const orderNumber =
    typeof rec.orderNumber === "string" ? rec.orderNumber.trim().toUpperCase() : "";
  const contact =
    typeof rec.contact === "string" ? rec.contact.trim() : "";

  if (!orderNumber || !contact) {
    return noStoreJson(
      {
        ok: false,
        messageMs: "Sila masukkan Nombor Pesanan dan Emel atau Nombor Telefon anda.",
        messageEn: "Please enter both your Order Number and your Email or Phone Number.",
      },
      400
    );
  }

  let tracked: Awaited<ReturnType<typeof findVerifiedOrderForTracking>> = null;
  try {
    tracked = await findVerifiedOrderForTracking(orderNumber, contact);
  } catch {
    return noStoreJson(
      {
        ok: false,
        messageMs: "Perkhidmatan semakan pesanan sedang sibuk. Sila cuba sebentar lagi.",
        messageEn: "Order tracking service is temporarily unavailable. Please try again shortly.",
      },
      503
    );
  }
  if (!tracked) {
    return noStoreJson(
      {
        ok: false,
        messageMs:
          "Pesanan tidak ditemui atau maklumat pengesahan (emel/telefon) tidak sepadan.",
        messageEn:
          "Order not found or the email/phone verification does not match our records.",
      },
      404
    );
  }

  const shipment = await getCustomerSafeShipmentTracking(tracked.orderNumber, {
    allowLiveRefresh: true,
  }).catch(() => null);

  return noStoreJson(
    {
      ok: true,
      order: {
        ...tracked,
        courierName: shipment?.courierName || tracked.courierName,
        trackingNumber: shipment?.trackingNumber || tracked.trackingNumber,
        estimatedDelivery: shipment?.estimatedDelivery || tracked.estimatedDelivery,
        shipment,
      },
    },
    200
  );
}
