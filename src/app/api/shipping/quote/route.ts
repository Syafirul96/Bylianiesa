import { getClientRateKey, noStoreJson } from "@/lib/adminAuth";
import { validateCartAgainstCatalog } from "@/lib/cartEngine";
import { getCatalogProducts } from "@/lib/cmsStorage";
import {
  COUPON_CODE_RE,
  evaluateCouponAgainstSubtotal,
  normalizeCouponCode,
} from "@/lib/couponEngine";
import { getDiscountCodeByCode } from "@/lib/couponStorage";
import {
  isEasyParcelSenderConfiguredForQuoting,
  type ParcelItemInput,
} from "@/lib/easyparcel";
import {
  fetchControlledEasyParcelQuotation,
  getEasyParcelSettings,
  isEasyParcelProviderReady,
} from "@/lib/easyparcelStorage";
import { formatSenToMyr } from "@/lib/productEngine";
import { consumeRateLimit } from "@/lib/rateLimit";
import {
  calculateShippingQuote,
  isShippingConfigured,
  normalizeStateCode,
  resolveStateFromMalaysiaPostcode,
  type MalaysiaStateCode,
  type ShippingQuoteResult,
} from "@/lib/shippingEngine";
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
  const state = typeof record.state === "string" ? record.state.trim() : null;
  const postcode = typeof record.postcode === "string" ? record.postcode.trim() : null;
  const selectedServiceId =
    typeof record.selectedServiceId === "string" ? record.selectedServiceId.trim() : "";
  const bypassCache = record.forceRefresh === true;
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
  let epSettings;
  try {
    [catalog, shippingConfig, epSettings] = await Promise.all([
      getCatalogProducts({ includeInactive: true, preferPrimary: true }),
      getShippingConfig({ preferPrimary: true }),
      getEasyParcelSettings(),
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

  // Always recompute cart subtotal and parcel specs authoritatively on the server.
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

  // EasyParcel live courier quotation when EasyParcel is enabled and connected/configured.
  // Never silently falls back to unverified/fixed postage if EasyParcel fails.
  const epReady = await isEasyParcelProviderReady();
  const easyparcelActive =
    epReady && isEasyParcelSenderConfiguredForQuoting(epSettings);

  if (easyparcelActive) {
    if (!postcode) {
      if (isShippingConfigured(shippingConfig) && state) {
        const zoneEstimate = calculateShippingQuote({
          config: shippingConfig,
          state,
          postcode: null,
          subtotalSen: effectiveSubtotalSen,
        });
        if (zoneEstimate.ok) {
          return noStoreJson(
            {
              ok: true,
              shippingProvider: "zone",
              quote: zoneEstimate.quote,
              courierOptions: [],
              cartSubtotalSen: cartResult.cart.subtotalSen,
            },
            200
          );
        }
      }
      return noStoreJson(
        {
          ok: false,
          code: "POSTCODE_REQUIRED",
          error: "Enter a 5-digit Malaysian postcode to check live courier shipping rates.",
          messageMs: "Masukkan poskod 5 digit Malaysia untuk menyemak kadar kurier semasa.",
          messageEn: "Enter a 5-digit Malaysian postcode to check live courier shipping rates.",
        },
        422
      );
    }

    const postcodeState = resolveStateFromMalaysiaPostcode(postcode);
    if (!postcodeState) {
      return noStoreJson(
        {
          ok: false,
          code: "INVALID_POSTCODE",
          error: "Invalid or unsupported Malaysian postcode (5 digits, e.g. 40200 or 88000).",
          messageMs:
            "Poskod tidak sah atau di luar kawasan penghantaran Malaysia (5 digit, contoh: 40200 atau 88000).",
          messageEn:
            "Invalid or unsupported Malaysian postcode (enter a valid 5-digit postcode, e.g. 40200 or 88000).",
        },
        422
      );
    }

    if (state) {
      const explicitState = normalizeStateCode(state);
      if (!explicitState) {
        return noStoreJson(
          {
            ok: false,
            code: "UNSUPPORTED_DESTINATION",
            error: "Destination state is not supported.",
            messageMs: "Negeri destinasi tidak disokong.",
            messageEn: "Destination state is not supported.",
          },
          422
        );
      }
      if (explicitState !== postcodeState) {
        return noStoreJson(
          {
            ok: false,
            code: "POSTCODE_STATE_MISMATCH",
            error: `Postcode ${postcode} does not match the selected state.`,
            messageMs: `Poskod ${postcode} tidak sepadan dengan negeri yang dipilih.`,
            messageEn: `Postcode ${postcode} does not match the selected state.`,
          },
          422
        );
      }
    }

    const parcelItems: ParcelItemInput[] = cartResult.cart.items
      .filter((item) => item.valid)
      .map((item) => ({
        productId: item.productId,
        nameEn: item.nameEn,
        quantity: item.quantity,
        weightKg: item.weightKg ?? null,
        lengthCm: item.lengthCm ?? null,
        widthCm: item.widthCm ?? null,
        heightCm: item.heightCm ?? null,
      }));

    const epQuoteRes = await fetchControlledEasyParcelQuotation({
      settings: epSettings,
      destinationPostcode: postcode,
      destinationState: postcodeState as MalaysiaStateCode,
      items: parcelItems,
      parcelValueSen: effectiveSubtotalSen,
      bypassCache,
    });

    if (!epQuoteRes.ok) {
      const code = epQuoteRes.code;
      const isTimeout = code === "EASYPARCEL_TIMEOUT";
      const isNetwork = code === "EASYPARCEL_NETWORK_ERROR";
      const isRateLimited = code === "EASYPARCEL_RATE_LIMITED" || epQuoteRes.status === 429;
      const isAuthFail =
        epQuoteRes.status === 401 ||
        code === "OAUTH_UNAUTHORIZED" ||
        code === "OAUTH_REAUTH_REQUIRED" ||
        code === "OAUTH_NOT_CONNECTED" ||
        code === "OAUTH_NOT_CONFIGURED" ||
        code === "OAUTH_ENCRYPTION_KEY_INVALID" ||
        code === "EASYPARCEL_NOT_CONFIGURED";
      const isInvalidParam =
        code === "INVALID_SENDER_POSTCODE" ||
        code === "INVALID_POSTCODE" ||
        code === "UNSUPPORTED_DESTINATION" ||
        code === "POSTCODE_STATE_MISMATCH";
      const isUnparsable =
        code === "EASYPARCEL_UNPARSABLE_RATES" ||
        code === "EASYPARCEL_INVALID_RESPONSE";
      const isNoCourier =
        code === "NO_COURIER_AVAILABLE" ||
        code === "NO_COURIER_FOR_FULFILMENT_MODE" ||
        code === "NO_COURIER_RATES";

      let messageMs =
        "Gagal mendapatkan kadar penghantaran semasa daripada kurier. Sila tekan Cuba Semula sebentar lagi.";
      let messageEn =
        "Unable to retrieve live courier shipping rates right now. Please click Retry shortly.";

      if (isTimeout) {
        messageMs =
          "Semakan kadar kurier mengambil masa terlalu lama. Sila tekan Cuba Semula.";
        messageEn = "Live courier rate lookup timed out. Please click Retry.";
      } else if (isNetwork) {
        messageMs =
          "Sambungan ke pelayan kurier tergendala sementara. Sila tekan Cuba Semula.";
        messageEn =
          "Temporary connection error reaching courier server. Please click Retry.";
      } else if (isRateLimited) {
        messageMs =
          "Terlalu banyak semakan kadar kurier serentak. Tunggu beberapa saat dan tekan Cuba Semula.";
        messageEn =
          "Courier rate service is temporarily busy. Please wait a moment and click Retry.";
      } else if (isAuthFail) {
        messageMs =
          "Perkhidmatan kadar kurier memerlukan pengesahan semula oleh pihak studio. Sila hubungi kami.";
        messageEn =
          "Live courier rate service is temporarily unavailable due to provider authentication. Please contact support.";
      } else if (isInvalidParam) {
        messageMs =
          "Poskod atau negeri destinasi tidak sah. Sila semak semula alamat penghantaran anda.";
        messageEn =
          "Destination postcode or state is invalid. Please double-check your delivery address.";
      } else if (isUnparsable) {
        messageMs =
          "Respon kadar kurier tidak lengkap buat masa ini. Sila tekan Cuba Semula.";
        messageEn =
          "Courier rate response could not be processed. Please click Retry.";
      } else if (isNoCourier) {
        messageMs =
          "Tiada servis kurier dipulangkan untuk laluan penghantaran ini buat masa ini. Anda boleh tekan Cuba Semula atau semak poskod.";
        messageEn =
          "No courier services were returned for this route right now. You may click Retry or verify the postcode.";
      }

      return noStoreJson(
        {
          ok: false,
          code,
          retryable: Boolean(epQuoteRes.retryable || isTimeout || isNetwork || isRateLimited || isUnparsable || isNoCourier),
          error: epQuoteRes.error,
          messageMs,
          messageEn,
        },
        epQuoteRes.status
      );
    }

    const quotation = epQuoteRes.quotation;
    const chosen =
      (selectedServiceId
        ? quotation.rates.find((r) => r.serviceId === selectedServiceId)
        : null) ?? quotation.rates[0];

    // Customers see only courier name, service name, price, logo, and ETA (never drop-off/pickup mode).
    const customerCourierOptions = quotation.rates.map((r) => ({
      rateId: r.rateId,
      serviceId: r.serviceId,
      serviceName: r.serviceName,
      courierId: r.courierId,
      courierName: r.courierName,
      courierLogo: r.courierLogo,
      deliveryEta: r.deliveryEta,
      priceSen: r.priceSen,
    }));

    const quote: ShippingQuoteResult = {
      zoneId: "easyparcel",
      zoneNameMs: chosen.courierName,
      zoneNameEn: chosen.courierName,
      rateId: chosen.serviceId,
      rateNameMs: chosen.serviceName,
      rateNameEn: chosen.serviceName,
      stateCode: postcodeState,
      postcode,
      subtotalSen: effectiveSubtotalSen,
      baseRateSen: chosen.priceSen,
      shippingSen: chosen.priceSen,
      freeShippingApplied: false,
      freeShippingThresholdSen: null,
      amountToFreeShippingSen: null,
      totalWithShippingSen: effectiveSubtotalSen + chosen.priceSen,
      explanationMs: chosen.deliveryEta
        ? `${chosen.courierName} (${chosen.serviceName}): ${formatSenToMyr(chosen.priceSen)}. Anggaran tiba: ${chosen.deliveryEta}.`
        : `${chosen.courierName} (${chosen.serviceName}): ${formatSenToMyr(chosen.priceSen)}.`,
      explanationEn: chosen.deliveryEta
        ? `${chosen.courierName} (${chosen.serviceName}): ${formatSenToMyr(chosen.priceSen)}. Estimated delivery: ${chosen.deliveryEta}.`
        : `${chosen.courierName} (${chosen.serviceName}): ${formatSenToMyr(chosen.priceSen)}.`,
    };

    return noStoreJson(
      {
        ok: true,
        shippingProvider: "easyparcel",
        quotationId: quotation.quotationId,
        quotedAt: quotation.quotedAt,
        expiresAt: quotation.expiresAt,
        quote,
        courierOptions: customerCourierOptions,
        parcel: {
          actualWeightKg: quotation.parcel.actualWeightKg,
          volumetricWeightKg: quotation.parcel.volumetricWeightKg,
          chargeableWeightKg: quotation.parcel.chargeableWeightKg,
          lengthCm: quotation.parcel.lengthCm,
          widthCm: quotation.parcel.widthCm,
          heightCm: quotation.parcel.heightCm,
        },
        cartSubtotalSen: cartResult.cart.subtotalSen,
      },
      200
    );
  }

  // Existing zone/rate shipping engine (only when EasyParcel is disabled or unconfigured)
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
      shippingProvider: "zone",
      quote: quoteResult.quote,
      courierOptions: [],
      cartSubtotalSen: cartResult.cart.subtotalSen,
    },
    200
  );
}
