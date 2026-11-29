import { getClientRateKey, noStoreJson } from "@/lib/adminAuth";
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ ok: false, error: "Invalid payload." }, 400);
  }

  const rec = body as Record<string, unknown>;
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

  const tracked = await findVerifiedOrderForTracking(orderNumber, contact);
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

  return noStoreJson({ ok: true, order: tracked }, 200);
}
