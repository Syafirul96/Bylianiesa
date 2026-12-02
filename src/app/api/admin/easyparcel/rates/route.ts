import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  calculateCartParcelProfile,
  checkEasyParcelRates,
  filterRatesByFulfilmentMode,
  isEasyParcelSenderConfiguredForQuoting,
  resolveEffectiveOriginForSettings,
  resolveNextEasyParcelCollectDate,
} from "@/lib/easyparcel";
import { withEasyParcelOAuthToken } from "@/lib/easyparcelOAuthStorage";
import { openApiGetQuotations } from "@/lib/easyparcelOpenApi";
import {
  fetchEasyParcelDropoffPointsForAdmin,
  getEasyParcelSettings,
  resolveEasyParcelActiveAuthMode,
} from "@/lib/easyparcelStorage";
import { getOrderByNumber } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";
import {
  normalizeStateCode,
  resolveStateFromMalaysiaPostcode,
} from "@/lib/shippingEngine";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_easyparcel_rates",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many EasyParcel rate checks. Please wait a moment." },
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
  const probePostcode =
    typeof bodyRes.data.probePostcode === "string"
      ? bodyRes.data.probePostcode.replace(/[^0-9]/g, "").slice(0, 5)
      : "";
  const dropoffCourierId =
    typeof bodyRes.data.dropoffCourierId === "string"
      ? bodyRes.data.dropoffCourierId.trim().slice(0, 80)
      : "";
  const collectDate =
    typeof bodyRes.data.collectDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(bodyRes.data.collectDate.trim())
      ? bodyRes.data.collectDate.trim()
      : resolveNextEasyParcelCollectDate();

  const [settings, authMode] = await Promise.all([
    getEasyParcelSettings(),
    resolveEasyParcelActiveAuthMode(),
  ]);

  if (authMode.mode === "oauth_disconnected") {
    return noStoreJson(
      {
        ok: false,
        code: "OAUTH_NOT_CONNECTED",
        error: "Connect your EasyParcel account via OAuth 2.0 in Admin first.",
      },
      503
    );
  }
  if (authMode.mode === "unconfigured") {
    return noStoreJson(
      {
        ok: false,
        code: "EASYPARCEL_NOT_CONFIGURED",
        error: "EasyParcel credentials are not configured on the server.",
      },
      503
    );
  }

  if (!isEasyParcelSenderConfiguredForQuoting(settings)) {
    return noStoreJson(
      {
        ok: false,
        error: "Configure a valid 5-digit origin or pickup postcode in EasyParcel settings first.",
      },
      422
    );
  }

  const origin = resolveEffectiveOriginForSettings(settings);

  // Official Open API 2026-09 Drop-off Points lookup for a specific courier near origin
  if (dropoffCourierId && authMode.mode === "oauth") {
    const ptsRes = await fetchEasyParcelDropoffPointsForAdmin({
      courierId: dropoffCourierId,
      settings,
    });
    if (!ptsRes.ok) {
      return noStoreJson(
        { ok: false, code: ptsRes.code, error: ptsRes.error },
        ptsRes.status
      );
    }
    return noStoreJson(
      {
        ok: true,
        courierId: dropoffCourierId,
        originPostcode: origin.postcode,
        points: ptsRes.data.points,
      },
      200
    );
  }

  const fetchRatesForRoute = async (params: {
    sendPostcode: string;
    sendState: ReturnType<typeof resolveStateFromMalaysiaPostcode>;
    weightKg: number;
    widthCm: number;
    lengthCm: number;
    heightCm: number;
    parcelValueSen?: number;
  }) => {
    if (!params.sendState) {
      return {
        ok: false as const,
        code: "INVALID_POSTCODE",
        error: "Invalid Malaysian destination state.",
        status: 422,
        retryable: false,
      };
    }
    if (authMode.mode === "oauth") {
      return withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
        openApiGetQuotations(
          accessToken,
          {
            pickPostcode: origin.postcode,
            pickState: origin.state,
            sendPostcode: params.sendPostcode,
            sendState: params.sendState!,
            weightKg: params.weightKg,
            widthCm: params.widthCm,
            lengthCm: params.lengthCm,
            heightCm: params.heightCm,
            parcelValueSen: params.parcelValueSen,
          },
          { apiBaseUrl }
        )
      );
    }
    return checkEasyParcelRates(authMode.legacyConfig, {
      pickPostcode: origin.postcode,
      pickState: origin.state,
      sendPostcode: params.sendPostcode,
      sendState: params.sendState,
      weightKg: params.weightKg,
      widthCm: params.widthCm,
      lengthCm: params.lengthCm,
      heightCm: params.heightCm,
      collectDate,
    });
  };

  // Admin drop-off discovery probe (quotes from configured origin without creating a shipment)
  if (!orderNumber && probePostcode) {
    const probeState = resolveStateFromMalaysiaPostcode(probePostcode);
    if (!probeState) {
      return noStoreJson(
        { ok: false, error: "Enter a valid 5-digit Malaysian test destination postcode." },
        422
      );
    }
    const probeRes = await fetchRatesForRoute({
      sendPostcode: probePostcode,
      sendState: probeState,
      weightKg: settings.minParcelWeightKg || 0.5,
      widthCm: settings.defaultWidthCm,
      lengthCm: settings.defaultLengthCm,
      heightCm: settings.defaultHeightCm,
    });
    if (!probeRes.ok) {
      return noStoreJson(
        { ok: false, code: probeRes.code, error: probeRes.error },
        probeRes.status
      );
    }
    const filtered = filterRatesByFulfilmentMode(
      probeRes.data.rates,
      origin.fulfilmentMode
    );
    return noStoreJson(
      {
        ok: true,
        authMode: authMode.mode,
        fulfilmentMode: origin.fulfilmentMode,
        originPostcode: origin.postcode,
        destinationPostcode: probePostcode,
        collectDate,
        rates: filtered,
      },
      200
    );
  }

  if (!orderNumber) {
    return noStoreJson({ ok: false, error: "orderNumber is required." }, 400);
  }

  const order = await getOrderByNumber(orderNumber);
  if (!order) {
    return noStoreJson({ ok: false, error: "Order not found." }, 404);
  }

  const destState =
    normalizeStateCode(order.shippingState) ??
    resolveStateFromMalaysiaPostcode(order.shippingPostcode);
  if (!destState || !/^\d{5}$/.test(order.shippingPostcode.trim())) {
    return noStoreJson(
      { ok: false, error: "Order destination postcode or state is invalid." },
      422
    );
  }

  const totalQty = order.items.reduce((sum, item) => sum + Math.max(1, item.quantity), 0);
  const computed = calculateCartParcelProfile(
    [{ productId: "order-aggregate", quantity: Math.max(1, totalQty) }],
    settings
  );
  const parcel = {
    weightKg: order.parcelWeightKg ?? computed.chargeableWeightKg,
    widthCm: order.parcelDimensionsCm?.width ?? computed.widthCm,
    lengthCm: order.parcelDimensionsCm?.length ?? computed.lengthCm,
    heightCm: order.parcelDimensionsCm?.height ?? computed.heightCm,
  };

  const ratesRes = await fetchRatesForRoute({
    sendPostcode: order.shippingPostcode.trim(),
    sendState: destState,
    weightKg: parcel.weightKg,
    widthCm: parcel.widthCm,
    lengthCm: parcel.lengthCm,
    heightCm: parcel.heightCm,
    parcelValueSen: order.subtotalSen,
  });

  if (!ratesRes.ok) {
    return noStoreJson(
      { ok: false, code: ratesRes.code, error: ratesRes.error },
      ratesRes.status
    );
  }

  const fulfilmentMode = order.shippingFulfilmentMode ?? origin.fulfilmentMode;
  const filteredRates = filterRatesByFulfilmentMode(ratesRes.data.rates, fulfilmentMode);

  return noStoreJson(
    {
      ok: true,
      authMode: authMode.mode,
      orderNumber: order.orderNumber,
      fulfilmentMode,
      originPostcode: origin.postcode,
      collectDate,
      parcel,
      rates: filteredRates,
    },
    200
  );
}
