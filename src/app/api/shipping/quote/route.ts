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
import { calculateShippingQuote } from "@/lib/shippingEngine";
import { getShippingConfig } from "@/lib/shippingStorage";

const MAX_QUOTE_BODY_BYTES = 100_000;

export async function POST(req: Request) {
  const rateKey = getClientRateKey(req);
  const rate = await consumeRateLimit({
    namespace: "shipping_quote",
    key: rateKey,
    limit: 60,
    windowSec: 60,
  });

  if (!rate.allowed) {
    return noStoreJson(
      {
        ok: false,
        code: "RATE_LIMITED",
        error: "Too many shipping quote requests. Please wait a moment and try again.",
      },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_QUOTE_BODY_BYTES) {
    return noStoreJson({ ok: false, error: "Request payload is too large." }, 413);
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return noStoreJson({ ok: false, error: "Unable to read request body." }, 400);
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_QUOTE_BODY_BYTES) {
    return noStoreJson({ ok: false, error: "Request payload is too large." }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ ok: false, error: "Invalid request payload." }, 400);
  }

  const record = body as Record<string, unknown>;
  const state = typeof record.state === "string" ? record.state : null;
  const postcode = typeof record.postcode === "string" ? record.postcode : null;
  const rawCouponCode = normalizeCouponCode(record.couponCode);
  const rawItems = record.items;

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return noStoreJson(
      {
        ok: false,
        code: "EMPTY_CART",
        error: "Add at least one valid product to your bag to calculate shipping.",
        messageMs: "Tambah sekurang-kurangnya satu produk sah ke troli untuk kira penghantaran.",
        messageEn: "Add at least one valid product to your bag to calculate shipping.",
      },
      400
    );
  }

  let catalog;
  let shippingConfig;
  try {
    [catalog, shippingConfig] = await Promise.all([
      getCatalogProducts({ includeInactive: true, preferPrimary: true }),
      getShippingConfig({ preferPrimary: true }),
    ]);
  } catch {
    return noStoreJson(
      {
        ok: false,
        error: "Unable to calculate shipping right now. Please try again shortly.",
      },
      503
    );
  }

  // Always recompute cart subtotal authoritatively on the server; never trust client totals.
  const cartResult = validateCartAgainstCatalog(rawItems, catalog);
  if (!cartResult.ok) {
    return noStoreJson({ ok: false, error: cartResult.error }, 400);
  }

  if (cartResult.cart.validItemCount === 0 || cartResult.cart.hasInvalidItems) {
    return noStoreJson(
      {
        ok: false,
        code: "INVALID_CART",
        error: "Resolve unavailable or invalid items in your bag before calculating shipping.",
        messageMs: "Selesaikan item tidak sah atau kehabisan stok dalam troli sebelum mengira penghantaran.",
        messageEn: "Resolve unavailable or invalid items in your bag before calculating shipping.",
        cart: cartResult.cart,
      },
      422
    );
  }

  let discountSen = 0;
  if (rawCouponCode && COUPON_CODE_RE.test(rawCouponCode)) {
    const couponRecord = await getDiscountCodeByCode(rawCouponCode);
    const couponEval = evaluateCouponAgainstSubtotal(
      couponRecord,
      cartResult.cart.subtotalSen
    );
    if (couponEval.ok) {
      discountSen = couponEval.discountSen;
    }
  }

  const effectiveSubtotalSen = Math.max(
    0,
    cartResult.cart.subtotalSen - discountSen
  );

  const quoteResult = calculateShippingQuote({
    config: shippingConfig,
    state,
    postcode,
    subtotalSen: effectiveSubtotalSen,
  });

  if (!quoteResult.ok) {
    const status =
      quoteResult.code === "SHIPPING_NOT_CONFIGURED" ? 503 : 422;
    return noStoreJson(
      {
        ok: false,
        code: quoteResult.code,
        error: quoteResult.messageEn,
        messageMs: quoteResult.messageMs,
        messageEn: quoteResult.messageEn,
      },
      status
    );
  }

  return noStoreJson(
    {
      ok: true,
      quote: quoteResult.quote,
      cartSubtotalSen: cartResult.cart.subtotalSen,
    },
    200
  );
}
