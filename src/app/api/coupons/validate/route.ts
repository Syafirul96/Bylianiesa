import { getClientRateKey, noStoreJson } from "@/lib/adminAuth";
import { validateCartAgainstCatalog } from "@/lib/cartEngine";
import { getCatalogProducts } from "@/lib/cmsStorage";
import {
  COUPON_CODE_RE,
  evaluateCouponAgainstSubtotal,
  normalizeCouponCode,
} from "@/lib/couponEngine";
import { getDiscountCodeByCode } from "@/lib/couponStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const rate = await consumeRateLimit({
    namespace: "coupon_validate",
    key: getClientRateKey(req),
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      {
        ok: false,
        code: "RATE_LIMITED",
        messageMs: "Terlalu banyak cubaan kod diskaun. Sila tunggu sebentar.",
        messageEn: "Too many coupon attempts. Please wait a moment.",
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
    return noStoreJson({ ok: false, error: "Invalid request payload." }, 400);
  }

  const rec = body as Record<string, unknown>;
  const code = normalizeCouponCode(rec.code);
  if (!COUPON_CODE_RE.test(code)) {
    return noStoreJson(
      {
        ok: false,
        code: "INVALID_CODE",
        messageMs: "Format kod diskaun tidak sah.",
        messageEn: "Invalid discount code format.",
      },
      400
    );
  }

  // Always compute subtotal authoritatively from Neon catalog items (never trust client subtotal)
  const rawItems = rec.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return noStoreJson(
      {
        ok: false,
        code: "EMPTY_CART",
        messageMs: "Troli anda kosong.",
        messageEn: "Your shopping bag is empty.",
      },
      400
    );
  }

  const [catalog, coupon] = await Promise.all([
    getCatalogProducts({ includeInactive: true, preferPrimary: true }),
    getDiscountCodeByCode(code),
  ]);

  const cartRes = validateCartAgainstCatalog(rawItems, catalog);
  if (!cartRes.ok || cartRes.cart.validItemCount === 0) {
    return noStoreJson(
      {
        ok: false,
        code: "INVALID_CART",
        messageMs: "Sila pastikan item troli sah sebelum menggunakan kod diskaun.",
        messageEn: "Please resolve bag items before applying a discount code.",
      },
      422
    );
  }

  const evaluation = evaluateCouponAgainstSubtotal(
    coupon,
    cartRes.cart.subtotalSen
  );
  if (!evaluation.ok) {
    return noStoreJson(evaluation, 422);
  }

  return noStoreJson(
    {
      ok: true,
      coupon: evaluation,
      subtotalSen: cartRes.cart.subtotalSen,
    },
    200
  );
}
