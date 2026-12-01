import { getClientRateKey, noStoreJson } from "@/lib/adminAuth";
import {
  createBayarcashPaymentIntent,
  getBayarcashServerConfig,
  isApprovedBayarcashChannelId,
} from "@/lib/bayarcash";
import { resolveEnabledBayarcashChannels } from "@/lib/bayarcashChannelsServer";
import { validateCartAgainstCatalog } from "@/lib/cartEngine";
import { acquireShortLock, releaseShortLock } from "@/lib/catalogCache";
import { getCatalogProducts } from "@/lib/cmsStorage";
import {
  COUPON_CODE_RE,
  evaluateCouponAgainstSubtotal,
  normalizeCouponCode,
} from "@/lib/couponEngine";
import { getDiscountCodeByCode } from "@/lib/couponStorage";
import { getAuthenticatedCustomer } from "@/lib/customerAuth";
import { notifyOrderCreated } from "@/lib/orderNotificationService";
import {
  attachBayarcashPaymentIntent,
  createPendingOrder,
  getOrderByIdempotencyKey,
} from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";
import { calculateShippingQuote } from "@/lib/shippingEngine";
import { getShippingConfig } from "@/lib/shippingStorage";
import { getSiteUrl } from "@/lib/siteUrl";

const MAX_CHECKOUT_BODY_BYTES = 120_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[0-9+\-\s()]{8,20}$/;

function cleanField(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLen);
}

function normalizeMalaysiaPhone(raw: string): string {
  const digits = raw.replace(/[^0-9+]/g, "");
  return digits.slice(0, 20);
}

function resolveBaseOrigin(req: Request): string {
  const configured = getSiteUrl();
  if (configured) return configured.replace(/\/+$/, "");
  const proto = (req.headers.get("x-forwarded-proto") || "https").split(",")[0].trim();
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(",")[0].trim();
  return host ? `${proto}://${host}` : "https://bylianiesa.vercel.app";
}

export async function POST(req: Request) {
  const rateKey = getClientRateKey(req);
  const rate = await consumeRateLimit({
    namespace: "checkout_bayarcash",
    key: rateKey,
    limit: 20,
    windowSec: 60,
  });

  if (!rate.allowed) {
    return noStoreJson(
      {
        ok: false,
        code: "RATE_LIMITED",
        error: "Too many checkout requests. Please wait a moment and try again.",
      },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_CHECKOUT_BODY_BYTES) {
    return noStoreJson({ ok: false, error: "Request payload is too large." }, 413);
  }

  let body: unknown;
  try {
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_CHECKOUT_BODY_BYTES) {
      return noStoreJson({ ok: false, error: "Request payload is too large." }, 413);
    }
    body = JSON.parse(rawText);
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ ok: false, error: "Invalid checkout payload." }, 400);
  }

  const record = body as Record<string, unknown>;
  const rawItems = record.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return noStoreJson(
      { ok: false, code: "EMPTY_CART", error: "Your shopping bag is empty." },
      400
    );
  }

  const customerName = cleanField(record.customerName, 120);
  const customerEmail = cleanField(record.customerEmail, 160).toLowerCase();
  const customerPhone = normalizeMalaysiaPhone(cleanField(record.customerPhone, 30));
  const shippingAddressLine1 = cleanField(record.shippingAddressLine1, 200);
  const shippingAddressLine2 = cleanField(record.shippingAddressLine2, 200);
  const shippingCity = cleanField(record.shippingCity, 100);
  const shippingState = cleanField(record.shippingState, 60);
  const shippingPostcode = cleanField(record.shippingPostcode, 12);
  const customerNotes = cleanField(record.customerNotes, 400);
  const rawCouponCode = normalizeCouponCode(record.couponCode);
  const paymentChannel = Number(record.paymentChannel);
  const rawIdempotencyKey = cleanField(
    record.idempotencyKey ?? req.headers.get("x-idempotency-key") ?? "",
    80
  );
  const idempotencyKey =
    rawIdempotencyKey && /^[a-zA-Z0-9_-]{16,80}$/.test(rawIdempotencyKey)
      ? rawIdempotencyKey
      : null;

  if (customerName.length < 2) {
    return noStoreJson({ ok: false, error: "Please enter your full name." }, 400);
  }
  if (!EMAIL_RE.test(customerEmail)) {
    return noStoreJson({ ok: false, error: "Please enter a valid email address." }, 400);
  }
  if (!PHONE_RE.test(customerPhone)) {
    return noStoreJson(
      { ok: false, error: "Please enter a valid Malaysian phone number." },
      400
    );
  }
  if (shippingAddressLine1.length < 5 || shippingCity.length < 2) {
    return noStoreJson(
      { ok: false, error: "Please complete your shipping street address and city." },
      400
    );
  }
  if (!isApprovedBayarcashChannelId(paymentChannel)) {
    return noStoreJson(
      {
        ok: false,
        code: "UNSUPPORTED_CHANNEL",
        error: "Selected payment channel is not supported.",
      },
      400
    );
  }

  let lockKey: string | null = null;
  if (idempotencyKey) {
    lockKey = `bylianiesa:checkout:lock:${idempotencyKey}`;
    const acquired = await acquireShortLock(lockKey, 20);
    if (!acquired) {
      return noStoreJson(
        {
          ok: false,
          code: "DUPLICATE_REQUEST_IN_FLIGHT",
          error: "Your payment request is already being processed. Please wait a moment.",
        },
        409
      );
    }
  }

  try {

  // Verify Bayarcash is configured AND selected channel is enabled on the merchant account
  const bayarcashConfig = getBayarcashServerConfig();
  const channelDiscovery = await resolveEnabledBayarcashChannels();
  if (!bayarcashConfig.configured || !channelDiscovery.configured) {
    return noStoreJson(
      {
        ok: false,
        code: "BAYARCASH_NOT_CONFIGURED",
        error:
          "Bayarcash online payment gateway is not configured on the server yet.",
        messageMs:
          "Gerbang pembayaran dalam talian Bayarcash belum dikonfigurasi pada pelayan.",
        messageEn:
          "Bayarcash online payment gateway is not configured on the server yet.",
      },
      503
    );
  }

  const enabledChannel = channelDiscovery.channels.find(
    (c) => c.id === paymentChannel
  );
  if (!enabledChannel) {
    return noStoreJson(
      {
        ok: false,
        code: "CHANNEL_NOT_ENABLED",
        error: "Selected Bayarcash payment channel is not enabled on this merchant account.",
      },
      422
    );
  }

  // Revalidate cart and compute authoritative shipping strictly from Neon PostgreSQL
  let catalog;
  let shippingConfig;
  try {
    [catalog, shippingConfig] = await Promise.all([
      getCatalogProducts({ includeInactive: true, preferPrimary: true }),
      getShippingConfig({ preferPrimary: true }),
    ]);
  } catch {
    return noStoreJson(
      { ok: false, error: "Unable to verify catalog and shipping right now." },
      503
    );
  }

  const cartResult = validateCartAgainstCatalog(rawItems, catalog);
  if (!cartResult.ok) {
    return noStoreJson({ ok: false, error: cartResult.error }, 400);
  }
  if (cartResult.cart.validItemCount === 0 || cartResult.cart.hasInvalidItems) {
    return noStoreJson(
      {
        ok: false,
        code: "INVALID_CART",
        error: "Please resolve unavailable or out-of-stock items in your bag before checkout.",
        cart: cartResult.cart,
      },
      422
    );
  }

  let discountSen = 0;
  let appliedCouponCode: string | null = null;
  if (rawCouponCode) {
    if (!COUPON_CODE_RE.test(rawCouponCode)) {
      return noStoreJson(
        {
          ok: false,
          code: "INVALID_COUPON",
          error: "Invalid discount code format.",
          messageMs: "Format kod diskaun tidak sah.",
          messageEn: "Invalid discount code format.",
        },
        422
      );
    }
    const couponRecord = await getDiscountCodeByCode(rawCouponCode);
    const couponEval = evaluateCouponAgainstSubtotal(
      couponRecord,
      cartResult.cart.subtotalSen
    );
    if (!couponEval.ok) {
      return noStoreJson(
        {
          ok: false,
          code: couponEval.code,
          error: couponEval.messageEn,
          messageMs: couponEval.messageMs,
          messageEn: couponEval.messageEn,
        },
        422
      );
    }
    discountSen = couponEval.discountSen;
    appliedCouponCode = couponEval.code;
  }

  const discountedSubtotalSen = Math.max(
    0,
    cartResult.cart.subtotalSen - discountSen
  );

  const shippingQuoteRes = calculateShippingQuote({
    config: shippingConfig,
    state: shippingState || null,
    postcode: shippingPostcode || null,
    subtotalSen: discountedSubtotalSen,
  });

  if (!shippingQuoteRes.ok) {
    return noStoreJson(
      {
        ok: false,
        code: shippingQuoteRes.code,
        error: shippingQuoteRes.messageEn,
        messageMs: shippingQuoteRes.messageMs,
        messageEn: shippingQuoteRes.messageEn,
      },
      shippingQuoteRes.code === "SHIPPING_NOT_CONFIGURED" ? 503 : 422
    );
  }

  const loggedInCustomer = await getAuthenticatedCustomer().catch(() => null);
  const expectedTotalSen = discountedSubtotalSen + shippingQuoteRes.quote.shippingSen;

  // Idempotency protection (bound strictly to matching customer email + authoritative total)
  let order = null as Awaited<ReturnType<typeof getOrderByIdempotencyKey>>;
  let reusedExistingOrder = false;

  if (idempotencyKey) {
    const existing = await getOrderByIdempotencyKey(idempotencyKey);
    if (existing) {
      const sameOwnerAndTotal =
        existing.customerEmail.toLowerCase() === customerEmail.toLowerCase() &&
        existing.totalSen === expectedTotalSen;
      if (!sameOwnerAndTotal) {
        return noStoreJson(
          {
            ok: false,
            code: "IDEMPOTENCY_KEY_CONFLICT",
            error: "Checkout session changed. Please submit payment again.",
          },
          409
        );
      }

      if (
        existing.paymentUrl &&
        existing.paymentStatus !== "expired" &&
        existing.paymentStatus !== "failed" &&
        existing.paymentStatus !== "cancelled"
      ) {
        return noStoreJson(
          {
            ok: true,
            reused: true,
            orderNumber: existing.orderNumber,
            accessToken: existing.accessToken,
            paymentIntentId: existing.paymentIntentId,
            paymentUrl: existing.paymentUrl,
            subtotalSen: existing.subtotalSen,
            discountSen: existing.discountSen,
            couponCode: existing.couponCode,
            shippingSen: existing.shippingSen,
            totalSen: existing.totalSen,
            currency: existing.currency,
          },
          200
        );
      }

      // Recover cleanly if a previous Bayarcash intent creation failed before paymentUrl was stored
      if (
        existing.paymentStatus === "pending" &&
        existing.status === "pending_payment" &&
        !existing.paymentUrl
      ) {
        order = existing;
        reusedExistingOrder = true;
      }
    }
  }

  if (!order) {
    const createdOrderRes = await createPendingOrder({
      items: cartResult.cart.items,
      subtotalSen: cartResult.cart.subtotalSen,
      discountSen,
      couponCode: appliedCouponCode,
      shippingQuote: shippingQuoteRes.quote,
      customer: {
        customerName,
        customerEmail,
        customerPhone,
        shippingAddressLine1,
        shippingAddressLine2,
        shippingCity,
        shippingState: shippingQuoteRes.quote.stateCode,
        shippingPostcode: shippingQuoteRes.quote.postcode || shippingPostcode,
        customerNotes,
        paymentChannel,
        idempotencyKey,
        customerId: loggedInCustomer?.id ?? null,
      },
    });

    if (!createdOrderRes.ok) {
      return noStoreJson({ ok: false, error: createdOrderRes.error }, createdOrderRes.status);
    }
    order = createdOrderRes.order;
  }

  const origin = resolveBaseOrigin(req);
  const returnUrl = `${origin}/checkout/return?order=${encodeURIComponent(order.orderNumber)}&token=${encodeURIComponent(order.accessToken)}`;
  const callbackUrl = `${origin}/api/payments/bayarcash/callback`;

  const intentRes = await createBayarcashPaymentIntent(bayarcashConfig, {
    orderNumber: order.orderNumber,
    amountSen: order.totalSen,
    paymentChannel,
    payerName: customerName,
    payerEmail: customerEmail,
    payerPhone: customerPhone,
    returnUrl,
    callbackUrl,
  });

  if (!intentRes.ok) {
    return noStoreJson(
      {
        ok: false,
        code: "PAYMENT_INTENT_FAILED",
        error: intentRes.error,
        orderNumber: order.orderNumber,
      },
      intentRes.status
    );
  }

  await attachBayarcashPaymentIntent(
    order.orderNumber,
    intentRes.paymentIntentId,
    intentRes.paymentUrl
  );

  if (!reusedExistingOrder) {
    void notifyOrderCreated(order).catch(() => {});
  }

  return noStoreJson(
    {
      ok: true,
      orderNumber: order.orderNumber,
      accessToken: order.accessToken,
      paymentIntentId: intentRes.paymentIntentId,
      paymentUrl: intentRes.paymentUrl,
      subtotalSen: order.subtotalSen,
      discountSen: order.discountSen,
      couponCode: order.couponCode,
      shippingSen: order.shippingSen,
      totalSen: order.totalSen,
      currency: "MYR",
    },
    200
  );
  } finally {
    if (lockKey) {
      await releaseShortLock(lockKey);
    }
  }
}
