import {
  BYLIANIESA_DEFAULT_ORIGIN_CITY,
  BYLIANIESA_DEFAULT_ORIGIN_POSTCODE,
  BYLIANIESA_DEFAULT_ORIGIN_STATE,
  calculateCartParcelProfile,
  checkEasyParcelRates,
  DEFAULT_VOLUMETRIC_DIVISOR,
  filterRatesByFulfilmentMode,
  isEasyParcelSenderConfiguredForBooking,
  payEasyParcelOrder,
  resolveEffectiveOriginForSettings,
  resolveNextEasyParcelCollectDate,
  submitEasyParcelOrder,
  type ComputedParcelProfile,
  type EasyParcelCourierRate,
  type EasyParcelFetchOptions,
  type EasyParcelFulfilmentMode,
  type EasyParcelSenderSettings,
  type EasyParcelServerConfig,
  type EasyParcelShipmentStatus,
  type EasyParcelTrackingEvent,
  type ParcelItemInput,
  type PreferredDropoffSelection,
} from "./easyparcel.ts";
import {
  normalizeStateCode,
  resolveStateFromMalaysiaPostcode,
  type MalaysiaStateCode,
} from "./shippingEngine.ts";

export const QUOTATION_TTL_MINUTES = 15;

export interface EasyParcelHistoryEntry {
  at: string;
  actor: string;
  event: string;
  detail: string;
}

export interface EasyParcelPickupInfo {
  fulfilmentMode?: EasyParcelFulfilmentMode;
  senderCity: string;
  senderState: string;
  senderPostcode: string;
  collectDate: string | null;
  serviceDetail: string;
  dropoffPointId?: string | null;
  dropoffPointName?: string;
}

export interface EasyParcelQuotationSnapshot {
  quotationId: string;
  quotedAt: string;
  expiresAt: string;
  env: "demo" | "live";
  fulfilmentMode: EasyParcelFulfilmentMode;
  originPostcode: string;
  originCity: string;
  originState: MalaysiaStateCode;
  destinationPostcode: string;
  destinationState: MalaysiaStateCode;
  parcel: ComputedParcelProfile;
  rates: EasyParcelCourierRate[];
  fromCache: boolean;
}

export interface EasyParcelShipmentRecord {
  id: number;
  orderNumber: string;
  idempotencyKey: string;
  easyparcelEnv: "demo" | "live";
  fulfilmentMode: EasyParcelFulfilmentMode;
  quotationRef: string | null;
  dropoffPointId: string | null;
  dropoffPointName: string;
  easyparcelOrderNo: string | null;
  parcelNumber: string | null;
  awbNumber: string;
  awbLabelUrl: string;
  trackingUrl: string;
  courierId: string;
  courierName: string;
  serviceId: string;
  serviceName: string;
  serviceDetail: string;
  deliveryEta: string;
  pickupDate: string | null;
  pickupInfo: EasyParcelPickupInfo;
  weightKg: number;
  volumetricWeightKg: number | null;
  chargeableWeightKg: number | null;
  widthCm: number;
  lengthCm: number;
  heightCm: number;
  shipmentPriceSen: number;
  shipmentStatus: EasyParcelShipmentStatus;
  easyparcelOrderStatus: string;
  easyparcelParcelStatus: string;
  trackingEvents: EasyParcelTrackingEvent[];
  history: EasyParcelHistoryEntry[];
  bookedAt: string | null;
  lastSyncedAt: string | null;
  retryCount: number;
  lastErrorCode: string | null;
  lastErrorMessage: string;
  lastAttemptAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerSafeShipmentTracking {
  provider: "easyparcel";
  courierName: string;
  serviceName: string;
  trackingNumber: string;
  shipmentStatus: EasyParcelShipmentStatus;
  estimatedDelivery: string;
  trackingUrl: string;
  pickupDate: string | null;
  lastSyncedAt: string | null;
  trackingEvents: EasyParcelTrackingEvent[];
}

export interface BookableOrderSnapshot {
  orderNumber: string;
  paymentStatus: string;
  status: string;
  subtotalSen: number;
  shippingSen: number;
  totalSen: number;
  shippingProvider: string;
  shippingFulfilmentMode?: EasyParcelFulfilmentMode | null;
  easyparcelQuotationRef?: string | null;
  easyparcelServiceId: string | null;
  easyparcelCourierId: string | null;
  courierName: string;
  estimatedDelivery: string;
  shippingMethodName: string;
  parcelWeightKg: number | null;
  parcelDimensionsCm: { width: number; length: number; height: number } | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddressLine1: string;
  shippingAddressLine2: string;
  shippingCity: string;
  shippingState: string;
  shippingPostcode: string;
  totalItemQuantity: number;
  contentSummary: string;
}

export interface BookingRepositoryAdapter {
  claimBookingSlot(params: {
    orderNumber: string;
    idempotencyKey: string;
    env: "demo" | "live";
    fulfilmentMode: EasyParcelFulfilmentMode;
    quotationRef: string | null;
    dropoffPointId: string | null;
    dropoffPointName: string;
    courierId: string;
    courierName: string;
    serviceId: string;
    serviceName: string;
    serviceDetail: string;
    deliveryEta: string;
    pickupDate: string;
    pickupInfo: EasyParcelPickupInfo;
    weightKg: number;
    volumetricWeightKg: number | null;
    chargeableWeightKg: number | null;
    widthCm: number;
    lengthCm: number;
    heightCm: number;
    shipmentPriceSen: number;
    actor: string;
    forceResetService: boolean;
  }): Promise<
    | { outcome: "claimed"; shipment: EasyParcelShipmentRecord }
    | { outcome: "already_booked"; shipment: EasyParcelShipmentRecord }
    | { outcome: "in_progress"; shipment: EasyParcelShipmentRecord }
  >;
  markSubmitted(params: {
    orderNumber: string;
    easyparcelOrderNo: string;
    parcelNumber: string | null;
    shipmentPriceSen: number | null;
    actor: string;
    detail: string;
  }): Promise<EasyParcelShipmentRecord>;
  markBookedPaid(params: {
    orderNumber: string;
    easyparcelOrderNo: string;
    parcelNumber: string | null;
    awbNumber: string;
    awbLabelUrl: string;
    trackingUrl: string;
    courierName: string;
    estimatedDelivery: string;
    actor: string;
    detail: string;
  }): Promise<EasyParcelShipmentRecord>;
  markFailed(params: {
    orderNumber: string;
    errorCode: string;
    errorMessage: string;
    actor: string;
  }): Promise<EasyParcelShipmentRecord>;
}

export type BookingWorkflowResult =
  | {
      ok: true;
      reused: boolean;
      shipment: EasyParcelShipmentRecord;
    }
  | {
      ok: false;
      code: string;
      error: string;
      status: number;
      shipment?: EasyParcelShipmentRecord;
    };

export function isQuotationExpired(
  expiresAtIso: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!expiresAtIso) return false;
  const parsed = Date.parse(expiresAtIso);
  if (Number.isNaN(parsed)) return true;
  return nowMs > parsed;
}

export function toCustomerSafeShipmentTracking(
  shipment: EasyParcelShipmentRecord
): CustomerSafeShipmentTracking {
  return {
    provider: "easyparcel",
    courierName: shipment.courierName,
    serviceName: shipment.serviceName,
    trackingNumber: shipment.awbNumber,
    shipmentStatus: shipment.shipmentStatus,
    estimatedDelivery: shipment.deliveryEta,
    trackingUrl: shipment.trackingUrl,
    pickupDate: shipment.pickupDate,
    lastSyncedAt: shipment.lastSyncedAt,
    trackingEvents: shipment.trackingEvents,
  };
}

function sanitizePreferredDropoffPoints(
  raw: unknown
): Record<string, PreferredDropoffSelection> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {};
  }
  const clean = (v: unknown, max: number) =>
    typeof v === "string"
      ? v.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max)
      : "";
  const out: Record<string, PreferredDropoffSelection> = {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 40);
  for (const [key, val] of entries) {
    const cleanKey = clean(key, 80);
    if (!cleanKey || typeof val !== "object" || val === null || Array.isArray(val)) {
      continue;
    }
    const rec = val as Record<string, unknown>;
    const pointId = clean(rec.pointId, 40);
    const pointName = clean(rec.pointName, 120);
    if (!pointId || !pointName) continue;
    out[cleanKey] = {
      pointId,
      pointName,
      pointAddress: clean(rec.pointAddress, 220),
      pointPostcode: clean(rec.pointPostcode, 10),
      pointCity: clean(rec.pointCity, 80),
      pointState: clean(rec.pointState, 40),
    };
  }
  return out;
}

export function validateEasyParcelSenderSettings(
  input: unknown
): { ok: true; settings: EasyParcelSenderSettings } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "Invalid EasyParcel settings payload." };
  }
  const rec = input as Record<string, unknown>;
  const clean = (v: unknown, max: number) =>
    typeof v === "string"
      ? v.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max)
      : "";

  const enabled = rec.enabled !== false;
  const autoBookOnPaid = rec.autoBookOnPaid !== false;
  const fulfilmentMode: EasyParcelFulfilmentMode =
    rec.fulfilmentMode === "pickup" ? "pickup" : "dropoff";

  // Operational origin (default 40200 Shah Alam, Selangor)
  const originPostcode =
    clean(rec.originPostcode, 10).replace(/[^0-9]/g, "") ||
    BYLIANIESA_DEFAULT_ORIGIN_POSTCODE;
  const originCity = clean(rec.originCity, 80) || BYLIANIESA_DEFAULT_ORIGIN_CITY;
  const rawOriginState = clean(rec.originState, 40);
  if (!/^\d{5}$/.test(originPostcode)) {
    return {
      ok: false,
      error: "Origin postcode must be a valid 5-digit Malaysian postcode (e.g. 40200).",
    };
  }
  const inferredOriginState = resolveStateFromMalaysiaPostcode(originPostcode);
  if (!inferredOriginState) {
    return {
      ok: false,
      error: `Origin postcode ${originPostcode} is not a recognized Malaysian postcode.`,
    };
  }
  if (
    rawOriginState &&
    normalizeStateCode(rawOriginState) &&
    normalizeStateCode(rawOriginState) !== inferredOriginState
  ) {
    return {
      ok: false,
      error: `Origin postcode ${originPostcode} does not match selected origin state ${rawOriginState}.`,
    };
  }
  const originState: MalaysiaStateCode = inferredOriginState;

  // Pickup / sender contact address (independently editable for Pickup mode)
  const senderName = clean(rec.senderName, 100);
  const senderCompany = clean(rec.senderCompany, 100) || "Bylianiesa";
  const senderPhone = clean(rec.senderPhone, 24).replace(/[^0-9+\-\s()]/g, "");
  const senderMobile =
    clean(rec.senderMobile, 24).replace(/[^0-9+\-\s()]/g, "") || senderPhone;
  const senderAddressLine1 = clean(rec.senderAddressLine1, 160);
  const senderAddressLine2 = clean(rec.senderAddressLine2, 160);
  const senderCity = clean(rec.senderCity, 80);
  const senderPostcode = clean(rec.senderPostcode, 10).replace(/[^0-9]/g, "");
  const rawState = clean(rec.senderState, 40);
  let senderState: MalaysiaStateCode =
    normalizeStateCode(rawState) ?? BYLIANIESA_DEFAULT_ORIGIN_STATE;

  if (senderPostcode) {
    if (!/^\d{5}$/.test(senderPostcode)) {
      return {
        ok: false,
        error: "Pickup postcode must be a valid 5-digit Malaysian postcode.",
      };
    }
    const inferred = resolveStateFromMalaysiaPostcode(senderPostcode);
    if (!inferred) {
      return {
        ok: false,
        error: `Pickup postcode ${senderPostcode} is not a recognized Malaysian postcode.`,
      };
    }
    if (rawState && normalizeStateCode(rawState) && normalizeStateCode(rawState) !== inferred) {
      return {
        ok: false,
        error: `Pickup postcode ${senderPostcode} does not match selected pickup state ${rawState}.`,
      };
    }
    senderState = inferred;
  } else if (fulfilmentMode === "pickup") {
    return {
      ok: false,
      error: "Pickup postcode is required when Pickup fulfilment mode is selected.",
    };
  }

  const parsePositive = (
    raw: unknown,
    fallback: number,
    min: number,
    max: number,
    label: string
  ): { ok: true; value: number } | { ok: false; error: string } => {
    if (raw === undefined || raw === null || raw === "") {
      return { ok: true, value: fallback };
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num < min || num > max) {
      return {
        ok: false,
        error: `${label} must be a number between ${min} and ${max}.`,
      };
    }
    return { ok: true, value: Math.round(num * 100) / 100 };
  };

  const unitWeight = parsePositive(rec.defaultUnitWeightKg, 0.25, 0.05, 20, "Default unit weight (kg)");
  if (!unitWeight.ok) return unitWeight;
  const minWeight = parsePositive(rec.minParcelWeightKg, 0.5, 0.1, 20, "Minimum parcel weight (kg)");
  if (!minWeight.ok) return minWeight;
  const widthCm = parsePositive(rec.defaultWidthCm, 15, 5, 100, "Default width (cm)");
  if (!widthCm.ok) return widthCm;
  const lengthCm = parsePositive(rec.defaultLengthCm, 20, 5, 100, "Default length (cm)");
  if (!lengthCm.ok) return lengthCm;
  const heightCm = parsePositive(rec.defaultHeightCm, 5, 2, 100, "Default height (cm)");
  if (!heightCm.ok) return heightCm;

  const divisorRes = parsePositive(
    rec.volumetricDivisor,
    DEFAULT_VOLUMETRIC_DIVISOR,
    3000,
    10000,
    "Volumetric divisor"
  );
  if (!divisorRes.ok) return divisorRes;

  const defaultContentDescription =
    clean(rec.defaultContentDescription, 100) || "Charms and DIY Accessories";

  return {
    ok: true,
    settings: {
      enabled,
      autoBookOnPaid,
      fulfilmentMode,
      originPostcode,
      originCity,
      originState,
      volumetricDivisor: Math.trunc(divisorRes.value),
      preferredDropoffPoints: sanitizePreferredDropoffPoints(rec.preferredDropoffPoints),
      senderName,
      senderCompany,
      senderPhone,
      senderMobile,
      senderAddressLine1,
      senderAddressLine2,
      senderCity,
      senderState,
      senderPostcode: senderPostcode || originPostcode,
      defaultUnitWeightKg: unitWeight.value,
      minParcelWeightKg: minWeight.value,
      defaultWidthCm: widthCm.value,
      defaultLengthCm: lengthCm.value,
      defaultHeightCm: heightCm.value,
      defaultContentDescription,
      updatedAt: null,
    },
  };
}

/**
 * Validates and locks a customer-selected EasyParcel courier rate server-side:
 * - Rejects expired quotations (QUOTATION_EXPIRED)
 * - Computes authoritative actual + volumetric chargeable weight from catalog items
 * - Queries live EPRateCheckingBulk from the effective origin (40200 for Drop-off; pickup address for Pickup)
 * - Filters strictly by Admin's fulfilmentMode (dropoff vs pickup)
 * - Rejects unavailable couriers or price drift without ever trusting browser-supplied fees.
 */
export async function resolveAuthoritativeEasyParcelRate(params: {
  config: EasyParcelServerConfig;
  settings: EasyParcelSenderSettings;
  destinationPostcode: string;
  destinationState: MalaysiaStateCode;
  items?: ParcelItemInput[];
  totalQuantity?: number;
  requestedServiceId: string;
  expectedShippingSen?: number | null;
  quotationExpiresAt?: string | null;
  nowMs?: number;
  fetchOptions?: EasyParcelFetchOptions;
}): Promise<
  | {
      ok: true;
      rate: EasyParcelCourierRate;
      parcel: ComputedParcelProfile;
      fulfilmentMode: EasyParcelFulfilmentMode;
      originPostcode: string;
      originCity: string;
      originState: MalaysiaStateCode;
      quotedAt: string;
      expiresAt: string;
    }
  | {
      ok: false;
      code: string;
      status: number;
      messageMs: string;
      messageEn: string;
      previousShippingSen?: number;
      updatedShippingSen?: number;
      refreshedRates?: EasyParcelCourierRate[];
    }
> {
  const nowMs = params.nowMs ?? Date.now();

  if (params.quotationExpiresAt && isQuotationExpired(params.quotationExpiresAt, nowMs)) {
    return {
      ok: false,
      code: "QUOTATION_EXPIRED",
      status: 409,
      messageMs:
        "Sebut harga penghantaran telah tamat tempoh. Sila kira semula kadar kurier sebelum membuat bayaran.",
      messageEn:
        "Your shipping quotation has expired. Please recalculate courier rates before paying.",
    };
  }

  const serviceId = params.requestedServiceId.trim();
  if (!serviceId) {
    return {
      ok: false,
      code: "COURIER_SELECTION_REQUIRED",
      status: 422,
      messageMs: "Sila pilih kurier penghantaran sebelum meneruskan bayaran.",
      messageEn: "Please select a courier service before proceeding to payment.",
    };
  }

  const origin = resolveEffectiveOriginForSettings(params.settings);
  const parcelItems: ParcelItemInput[] =
    params.items && params.items.length > 0
      ? params.items
      : [
          {
            productId: "cart-aggregate",
            quantity: Math.max(1, params.totalQuantity ?? 1),
          },
        ];
  const parcel = calculateCartParcelProfile(parcelItems, params.settings);

  const ratesRes = await checkEasyParcelRates(
    params.config,
    {
      pickPostcode: origin.postcode,
      pickState: origin.state,
      sendPostcode: params.destinationPostcode,
      sendState: params.destinationState,
      weightKg: parcel.chargeableWeightKg,
      widthCm: parcel.widthCm,
      lengthCm: parcel.lengthCm,
      heightCm: parcel.heightCm,
      collectDate: resolveNextEasyParcelCollectDate(new Date(nowMs)),
    },
    params.fetchOptions
  );

  if (!ratesRes.ok) {
    return {
      ok: false,
      code: ratesRes.code,
      status: ratesRes.status,
      messageMs:
        "Tidak dapat mengesahkan kadar kurier EasyParcel buat masa ini. Sila cuba semula sebentar lagi.",
      messageEn:
        ratesRes.error || "Unable to verify live EasyParcel courier rates right now.",
    };
  }

  const eligibleRates = filterRatesByFulfilmentMode(
    ratesRes.data.rates,
    origin.fulfilmentMode
  );

  if (eligibleRates.length === 0) {
    return {
      ok: false,
      code: "NO_COURIER_AVAILABLE",
      status: 422,
      messageMs: "Tiada kurier tersedia untuk destinasi ini buat masa ini.",
      messageEn: "No courier services are currently available for this destination.",
    };
  }

  const matched = eligibleRates.find((r) => r.serviceId === serviceId);
  if (!matched) {
    return {
      ok: false,
      code: "COURIER_UNAVAILABLE",
      status: 422,
      messageMs:
        "Servis kurier yang dipilih tidak lagi tersedia untuk destinasi ini. Sila pilih kurier lain.",
      messageEn:
        "Selected courier service is no longer available for this destination. Please choose another courier.",
      refreshedRates: eligibleRates,
    };
  }

  if (
    typeof params.expectedShippingSen === "number" &&
    Number.isInteger(params.expectedShippingSen) &&
    params.expectedShippingSen !== matched.priceSen
  ) {
    return {
      ok: false,
      code: "SHIPPING_PRICE_CHANGED",
      status: 409,
      messageMs:
        "Harga penghantaran kurier telah berubah. Sila sahkan jumlah baharu sebelum meneruskan pembayaran.",
      messageEn:
        "Courier shipping fee changed since your quotation. Please confirm the updated total before paying.",
      previousShippingSen: params.expectedShippingSen,
      updatedShippingSen: matched.priceSen,
      refreshedRates: eligibleRates,
    };
  }

  const quotedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + QUOTATION_TTL_MINUTES * 60_000).toISOString();

  return {
    ok: true,
    rate: matched,
    parcel,
    fulfilmentMode: origin.fulfilmentMode,
    originPostcode: origin.postcode,
    originCity: origin.city,
    originState: origin.state,
    quotedAt,
    expiresAt,
  };
}

/**
 * Pure, testable EasyParcel post-payment booking and retry state machine:
 * 1. Strictly refuses any order whose paymentStatus !== "paid".
 * 2. Respects Admin fulfilmentMode (Drop-off with optional official pick_point vs Pickup address).
 * 3. Acquires an idempotent DB slot keyed on orderNumber (never double-books).
 * 4. If Step A created easyparcelOrderNo and Step B failed, skips EPSubmitOrderBulk on retry.
 */
export async function executeEasyParcelBookingWorkflow(params: {
  order: BookableOrderSnapshot;
  config: EasyParcelServerConfig;
  settings: EasyParcelSenderSettings;
  repo: BookingRepositoryAdapter;
  actor: string;
  overrideCourier?: {
    serviceId: string;
    courierId?: string;
    courierName?: string;
    serviceName?: string;
    serviceDetail?: string;
    deliveryEta?: string;
    priceSen?: number;
    dropoffPointId?: string | null;
    dropoffPointName?: string;
  };
  collectDate?: string;
  fetchOptions?: EasyParcelFetchOptions;
}): Promise<BookingWorkflowResult> {
  const { order, config, settings, repo, actor } = params;

  if (order.paymentStatus !== "paid") {
    return {
      ok: false,
      code: "PAYMENT_NOT_VERIFIED",
      error: "Cannot book EasyParcel shipment before Bayarcash payment is verified as PAID.",
      status: 422,
    };
  }

  if (!config.configured) {
    return {
      ok: false,
      code: "EASYPARCEL_NOT_CONFIGURED",
      error: "EASYPARCEL_API_KEY is not configured on the server.",
      status: 503,
    };
  }

  if (!isEasyParcelSenderConfiguredForBooking(settings)) {
    return {
      ok: false,
      code: "SENDER_ADDRESS_INCOMPLETE",
      error:
        "Complete EasyParcel sender/pickup contact details and address in Admin before booking.",
      status: 422,
    };
  }

  const destState =
    normalizeStateCode(order.shippingState) ??
    resolveStateFromMalaysiaPostcode(order.shippingPostcode);
  if (!destState || !/^\d{5}$/.test(order.shippingPostcode.trim())) {
    return {
      ok: false,
      code: "INVALID_DESTINATION",
      error: "Order has an invalid Malaysian destination postcode or state.",
      status: 422,
    };
  }

  const serviceId = (
    params.overrideCourier?.serviceId ||
    order.easyparcelServiceId ||
    ""
  ).trim();
  if (!serviceId) {
    return {
      ok: false,
      code: "SERVICE_ID_REQUIRED",
      error: "Select an EasyParcel courier service before booking this shipment.",
      status: 422,
    };
  }

  const origin = resolveEffectiveOriginForSettings(settings);
  const fulfilmentMode: EasyParcelFulfilmentMode =
    order.shippingFulfilmentMode === "pickup" || order.shippingFulfilmentMode === "dropoff"
      ? order.shippingFulfilmentMode
      : origin.fulfilmentMode;

  const fallbackParcel = calculateCartParcelProfile(
    [{ productId: "order-aggregate", quantity: order.totalItemQuantity }],
    settings
  );
  const weightKg =
    order.parcelWeightKg && order.parcelWeightKg > 0
      ? order.parcelWeightKg
      : fallbackParcel.chargeableWeightKg;
  const widthCm = order.parcelDimensionsCm?.width ?? fallbackParcel.widthCm;
  const lengthCm = order.parcelDimensionsCm?.length ?? fallbackParcel.lengthCm;
  const heightCm = order.parcelDimensionsCm?.height ?? fallbackParcel.heightCm;
  const volumetricWeightKg =
    Math.round(((lengthCm * widthCm * heightCm) / (settings.volumetricDivisor || DEFAULT_VOLUMETRIC_DIVISOR)) * 100) /
    100;
  const chargeableWeightKg = Math.max(weightKg, volumetricWeightKg);

  const collectDate =
    params.collectDate && /^\d{4}-\d{2}-\d{2}$/.test(params.collectDate)
      ? params.collectDate
      : resolveNextEasyParcelCollectDate();

  const courierId = params.overrideCourier?.courierId || order.easyparcelCourierId || "";
  const courierName =
    params.overrideCourier?.courierName || order.courierName || "EasyParcel Courier";
  const serviceName =
    params.overrideCourier?.serviceName || order.shippingMethodName || serviceId;
  const serviceDetail =
    params.overrideCourier?.serviceDetail ||
    (fulfilmentMode === "dropoff" ? "dropoff" : "pickup");
  const deliveryEta = params.overrideCourier?.deliveryEta || order.estimatedDelivery || "";
  const shipmentPriceSen = params.overrideCourier?.priceSen ?? order.shippingSen;

  // Resolve official drop-off point (only when Drop-off mode is active & selected by Admin)
  const savedDropoff =
    fulfilmentMode === "dropoff"
      ? settings.preferredDropoffPoints[serviceId] ??
        (courierId ? settings.preferredDropoffPoints[courierId] : undefined)
      : undefined;
  const dropoffPointId =
    fulfilmentMode === "dropoff"
      ? params.overrideCourier?.dropoffPointId ?? savedDropoff?.pointId ?? null
      : null;
  const dropoffPointName =
    fulfilmentMode === "dropoff"
      ? params.overrideCourier?.dropoffPointName ?? savedDropoff?.pointName ?? ""
      : "";

  // Origin coordinates for EPSubmitOrderBulk: Pickup uses Admin pickup address; Drop-off uses operational origin
  const pickPostcode =
    fulfilmentMode === "pickup" ? settings.senderPostcode : settings.originPostcode;
  const pickState =
    fulfilmentMode === "pickup" ? settings.senderState : settings.originState;
  const pickCity =
    fulfilmentMode === "pickup"
      ? settings.senderCity
      : settings.originCity || settings.senderCity;

  const pickupInfo: EasyParcelPickupInfo = {
    fulfilmentMode,
    senderCity: pickCity,
    senderState: pickState,
    senderPostcode: pickPostcode,
    collectDate,
    serviceDetail,
    ...(dropoffPointId ? { dropoffPointId, dropoffPointName } : {}),
  };

  const claim = await repo.claimBookingSlot({
    orderNumber: order.orderNumber,
    idempotencyKey: `ep_ship_${order.orderNumber}`,
    env: config.env,
    fulfilmentMode,
    quotationRef: order.easyparcelQuotationRef ?? null,
    dropoffPointId,
    dropoffPointName,
    courierId,
    courierName,
    serviceId,
    serviceName,
    serviceDetail,
    deliveryEta,
    pickupDate: collectDate,
    pickupInfo,
    weightKg,
    volumetricWeightKg,
    chargeableWeightKg,
    widthCm,
    lengthCm,
    heightCm,
    shipmentPriceSen,
    actor,
    forceResetService: Boolean(params.overrideCourier?.serviceId),
  });

  if (claim.outcome === "already_booked") {
    return { ok: true, reused: true, shipment: claim.shipment };
  }

  if (claim.outcome === "in_progress") {
    return {
      ok: false,
      code: "BOOKING_IN_PROGRESS",
      error: "A shipment booking request for this order is already in progress.",
      status: 409,
      shipment: claim.shipment,
    };
  }

  let currentShipment = claim.shipment;
  let easyparcelOrderNo = currentShipment.easyparcelOrderNo;

  // Step A: Submit order only if no EasyParcel order number was already persisted
  if (!easyparcelOrderNo) {
    const submitRes = await submitEasyParcelOrder(
      config,
      {
        serviceId: currentShipment.serviceId || serviceId,
        weightKg: currentShipment.chargeableWeightKg || currentShipment.weightKg,
        widthCm: currentShipment.widthCm,
        lengthCm: currentShipment.lengthCm,
        heightCm: currentShipment.heightCm,
        content: order.contentSummary || settings.defaultContentDescription,
        valueSen: order.subtotalSen,
        reference: order.orderNumber,
        collectDate,
        ...(dropoffPointId ? { pickPoint: dropoffPointId } : {}),
        pickName: settings.senderName,
        pickCompany: settings.senderCompany,
        pickContact: settings.senderPhone,
        pickMobile: settings.senderMobile || settings.senderPhone,
        pickAddr1: settings.senderAddressLine1,
        pickAddr2: settings.senderAddressLine2,
        pickCity,
        pickState,
        pickCode: pickPostcode,
        sendName: order.customerName,
        sendContact: order.customerPhone,
        sendMobile: order.customerPhone,
        sendEmail: order.customerEmail,
        sendAddr1: order.shippingAddressLine1,
        sendAddr2: order.shippingAddressLine2,
        sendCity: order.shippingCity,
        sendState: destState,
        sendCode: order.shippingPostcode,
      },
      params.fetchOptions
    );

    if (!submitRes.ok) {
      const failed = await repo.markFailed({
        orderNumber: order.orderNumber,
        errorCode: submitRes.code,
        errorMessage: submitRes.error,
        actor,
      });
      return {
        ok: false,
        code: submitRes.code,
        error: submitRes.error,
        status: submitRes.status,
        shipment: failed,
      };
    }

    easyparcelOrderNo = submitRes.data.orderNumber;
    currentShipment = await repo.markSubmitted({
      orderNumber: order.orderNumber,
      easyparcelOrderNo,
      parcelNumber: submitRes.data.parcelNumber,
      shipmentPriceSen: submitRes.data.priceSen,
      actor,
      detail: `Submitted EasyParcel order ${easyparcelOrderNo} (${fulfilmentMode}${dropoffPointId ? ` · drop-off ${dropoffPointId}` : ""})`,
    });
  }

  // Step B: Pay submitted EasyParcel order using EasyParcel account credit
  const payRes = await payEasyParcelOrder(config, easyparcelOrderNo, params.fetchOptions);
  if (!payRes.ok) {
    const failed = await repo.markFailed({
      orderNumber: order.orderNumber,
      errorCode: payRes.code,
      errorMessage: payRes.error,
      actor,
    });
    return {
      ok: false,
      code: payRes.code,
      error: payRes.error,
      status: payRes.status,
      shipment: failed,
    };
  }

  const booked = await repo.markBookedPaid({
    orderNumber: order.orderNumber,
    easyparcelOrderNo: payRes.data.orderNumber || easyparcelOrderNo,
    parcelNumber: payRes.data.parcelNumber ?? currentShipment.parcelNumber,
    awbNumber: payRes.data.awb,
    awbLabelUrl: payRes.data.awbLabelUrl,
    trackingUrl: payRes.data.trackingUrl,
    courierName: currentShipment.courierName || courierName,
    estimatedDelivery: currentShipment.deliveryEta || deliveryEta,
    actor,
    detail: payRes.data.awb
      ? `Paid with EasyParcel credit; AWB ${payRes.data.awb} generated`
      : `Paid with EasyParcel credit (${payRes.data.message})`,
  });

  return { ok: true, reused: false, shipment: booked };
}
