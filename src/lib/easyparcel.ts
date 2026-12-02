import {
  formatSenToDecimalInput,
  parseMyrStringToSen,
} from "./productEngine.ts";
import {
  normalizeStateCode,
  resolveStateFromMalaysiaPostcode,
  type MalaysiaStateCode,
} from "./shippingEngine.ts";

export type EasyParcelEnvironment = "demo" | "live";
export type EasyParcelFulfilmentMode = "dropoff" | "pickup";
export type EasyParcelConnectionState =
  | "connected"
  | "not_configured"
  | "auth_failed"
  | "api_unavailable";

export type EasyParcelAction =
  | "EPRateCheckingBulk"
  | "EPSubmitOrderBulk"
  | "EPPayOrderBulk"
  | "EPOrderStatusBulk"
  | "EPParcelStatusBulk"
  | "EPTrackingBulk"
  | "EPCheckCreditBalance";

export const EASYPARCEL_BASE_URLS: Record<EasyParcelEnvironment, string> = {
  demo: "http://demo.connect.easyparcel.my/",
  live: "https://connect.easyparcel.my/",
};

export const BYLIANIESA_DEFAULT_ORIGIN_POSTCODE = "40200";
export const BYLIANIESA_DEFAULT_ORIGIN_CITY = "Shah Alam";
export const BYLIANIESA_DEFAULT_ORIGIN_STATE: MalaysiaStateCode = "SGR";
export const BYLIANIESA_DEFAULT_FULFILMENT_MODE: EasyParcelFulfilmentMode = "dropoff";
export const DEFAULT_VOLUMETRIC_DIVISOR = 5000;
export const EASYPARCEL_DEFAULT_TIMEOUT_MS = 12_000;

export interface EasyParcelServerConfig {
  configured: boolean;
  env: EasyParcelEnvironment;
  baseUrl: string;
  apiKey: string;
}

export interface EasyParcelDropoffPoint {
  pointId: string;
  pointName: string;
  pointContact: string;
  pointAddr1: string;
  pointAddr2: string;
  pointPostcode: string;
  pointCity: string;
  pointState: string;
  priceSen: number;
}

export interface PreferredDropoffSelection {
  pointId: string;
  pointName: string;
  pointAddress: string;
  pointPostcode: string;
  pointCity: string;
  pointState: string;
}

export interface EasyParcelSenderSettings {
  enabled: boolean;
  autoBookOnPaid: boolean;
  fulfilmentMode: EasyParcelFulfilmentMode;
  originPostcode: string;
  originCity: string;
  originState: MalaysiaStateCode;
  volumetricDivisor: number;
  preferredDropoffPoints: Record<string, PreferredDropoffSelection>;
  // Pickup & contact address (used as pickup origin when fulfilmentMode === "pickup")
  senderName: string;
  senderCompany: string;
  senderPhone: string;
  senderMobile: string;
  senderAddressLine1: string;
  senderAddressLine2: string;
  senderCity: string;
  senderState: MalaysiaStateCode;
  senderPostcode: string;
  defaultUnitWeightKg: number;
  minParcelWeightKg: number;
  defaultWidthCm: number;
  defaultLengthCm: number;
  defaultHeightCm: number;
  defaultContentDescription: string;
  updatedAt: string | null;
}

export interface EasyParcelCourierRate {
  rateId: string;
  serviceId: string;
  serviceName: string;
  serviceType: string;
  serviceDetail: string;
  supportsDropoff: boolean;
  supportsPickup: boolean;
  dropoffPoints: EasyParcelDropoffPoint[];
  courierId: string;
  courierName: string;
  courierLogo: string | null;
  deliveryEta: string;
  pickupDate: string | null;
  priceSen: number;
  shipmentPriceSen: number;
  addonPriceSen: number;
}

export interface EasyParcelTrackingEvent {
  eventDate: string;
  eventTime: string;
  location: string;
  status: string;
}

export type EasyParcelShipmentStatus =
  | "pending"
  | "booking_in_progress"
  | "submitted"
  | "booked"
  | "collected"
  | "in_transit"
  | "delivered"
  | "returned"
  | "cancelled"
  | "failed";

export interface EasyParcelFetchOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface EasyParcelRateCheckInput {
  pickPostcode: string;
  pickState: MalaysiaStateCode;
  sendPostcode: string;
  sendState: MalaysiaStateCode;
  weightKg: number;
  widthCm?: number;
  lengthCm?: number;
  heightCm?: number;
  collectDate?: string;
}

export interface EasyParcelSubmitOrderInput {
  serviceId: string;
  weightKg: number;
  widthCm: number;
  lengthCm: number;
  heightCm: number;
  content: string;
  valueSen: number;
  reference: string;
  collectDate: string;
  pickPoint?: string;
  pickName: string;
  pickCompany: string;
  pickContact: string;
  pickMobile: string;
  pickEmail?: string;
  pickAddr1: string;
  pickAddr2: string;
  pickCity: string;
  pickState: MalaysiaStateCode;
  pickCode: string;
  sendName: string;
  sendCompany?: string;
  sendContact: string;
  sendMobile: string;
  sendEmail?: string;
  sendAddr1: string;
  sendAddr2: string;
  sendCity: string;
  sendState: MalaysiaStateCode;
  sendCode: string;
}

export interface EasyParcelSubmitResult {
  orderNumber: string;
  parcelNumber: string | null;
  priceSen: number | null;
  remarks: string;
}

export interface EasyParcelPayResult {
  orderNumber: string;
  parcelNumber: string | null;
  awb: string;
  awbLabelUrl: string;
  trackingUrl: string;
  message: string;
}

export interface EasyParcelOrderStatusItem {
  orderNumber: string;
  orderStatus: string;
  orderPayable: boolean;
  remarks: string;
}

export interface EasyParcelParcelStatusItem {
  orderNumber: string;
  parcelNumber: string | null;
  shipStatus: string;
  awb: string;
  awbLabelUrl: string;
  trackingUrl: string;
}

export interface EasyParcelTrackingItem {
  awb: string;
  latestStatus: string;
  latestUpdate: string;
  events: EasyParcelTrackingEvent[];
}

export interface ParcelItemInput {
  productId: string;
  nameEn?: string;
  quantity: number;
  weightKg?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
}

export interface ComputedParcelProfile {
  totalQuantity: number;
  actualWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  widthCm: number;
  lengthCm: number;
  heightCm: number;
  volumetricDivisor: number;
  usedFallbackWeight: boolean;
  usedFallbackDimensions: boolean;
  missingWeightProductIds: string[];
  missingDimensionProductIds: string[];
}

export type EasyParcelApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; error: string; status: number; retryable: boolean };

const EASYPARCEL_STATE_MAP: Record<MalaysiaStateCode, string> = {
  JHR: "jhr",
  KDH: "kdh",
  KTN: "ktn",
  MLK: "mlk",
  NSN: "nsn",
  PHG: "phg",
  PNG: "png",
  PRK: "prk",
  PLS: "pls",
  SGR: "sgr",
  TRG: "trg",
  KUL: "kul",
  PJY: "pjy",
  SBH: "sbh",
  SWK: "srw", // EasyParcel Appendix III uses "srw" for Sarawak
  LBN: "lbn",
};

function cleanEnvValue(raw: string | undefined): string {
  return (raw || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/[\r\n]+/g, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLen);
}

export function getEasyParcelServerConfig(): EasyParcelServerConfig {
  const apiKey = cleanEnvValue(process.env.EASYPARCEL_API_KEY);
  const rawEnv = cleanEnvValue(process.env.EASYPARCEL_ENV).toLowerCase();
  const env: EasyParcelEnvironment = rawEnv === "live" ? "live" : "demo";
  return {
    configured: apiKey.length >= 4,
    env,
    baseUrl: EASYPARCEL_BASE_URLS[env],
    apiKey,
  };
}

export function classifyEasyParcelConnectionState(
  config: EasyParcelServerConfig,
  balanceResult?: EasyParcelApiResult<{ balanceMyr: string; balanceSen: number; currency: "MYR" }>
): EasyParcelConnectionState {
  if (!config.configured) return "not_configured";
  if (!balanceResult) return "api_unavailable";
  if (balanceResult.ok) return "connected";
  if (
    balanceResult.status === 401 ||
    balanceResult.status === 403 ||
    balanceResult.code === "EP_1" ||
    balanceResult.code === "EP_3"
  ) {
    return "auth_failed";
  }
  return "api_unavailable";
}

export function getEasyParcelEnvPickupDefaults(): Partial<EasyParcelSenderSettings> {
  const state = normalizeStateCode(cleanEnvValue(process.env.EASYPARCEL_PICKUP_STATE));
  const postcode = cleanEnvValue(process.env.EASYPARCEL_PICKUP_POSTCODE).replace(
    /[^0-9]/g,
    ""
  );
  const originState = normalizeStateCode(cleanEnvValue(process.env.EASYPARCEL_ORIGIN_STATE));
  const originPostcode = cleanEnvValue(process.env.EASYPARCEL_ORIGIN_POSTCODE).replace(
    /[^0-9]/g,
    ""
  );
  const originCity = cleanEnvValue(process.env.EASYPARCEL_ORIGIN_CITY);
  const modeRaw = cleanEnvValue(process.env.EASYPARCEL_FULFILMENT_MODE).toLowerCase();

  const out: Partial<EasyParcelSenderSettings> = {};
  if (modeRaw === "pickup" || modeRaw === "dropoff") {
    out.fulfilmentMode = modeRaw;
  }
  if (/^\d{5}$/.test(originPostcode)) out.originPostcode = originPostcode;
  if (originCity) out.originCity = originCity;
  if (originState) out.originState = originState;

  const name = cleanEnvValue(process.env.EASYPARCEL_PICKUP_NAME);
  const company = cleanEnvValue(process.env.EASYPARCEL_PICKUP_COMPANY);
  const phone = cleanEnvValue(process.env.EASYPARCEL_PICKUP_PHONE);
  const addr1 = cleanEnvValue(process.env.EASYPARCEL_PICKUP_ADDR1);
  const addr2 = cleanEnvValue(process.env.EASYPARCEL_PICKUP_ADDR2);
  const city = cleanEnvValue(process.env.EASYPARCEL_PICKUP_CITY);
  if (name) out.senderName = name;
  if (company) out.senderCompany = company;
  if (phone) {
    out.senderPhone = phone;
    out.senderMobile = phone;
  }
  if (addr1) out.senderAddressLine1 = addr1;
  if (addr2) out.senderAddressLine2 = addr2;
  if (city) out.senderCity = city;
  if (state) out.senderState = state;
  if (/^\d{5}$/.test(postcode)) out.senderPostcode = postcode;
  return out;
}

export function buildDefaultEasyParcelSettings(): EasyParcelSenderSettings {
  const envDefaults = getEasyParcelEnvPickupDefaults();
  return {
    enabled: true,
    autoBookOnPaid: true,
    fulfilmentMode: envDefaults.fulfilmentMode ?? BYLIANIESA_DEFAULT_FULFILMENT_MODE,
    originPostcode: envDefaults.originPostcode ?? BYLIANIESA_DEFAULT_ORIGIN_POSTCODE,
    originCity: envDefaults.originCity ?? BYLIANIESA_DEFAULT_ORIGIN_CITY,
    originState: envDefaults.originState ?? BYLIANIESA_DEFAULT_ORIGIN_STATE,
    volumetricDivisor: DEFAULT_VOLUMETRIC_DIVISOR,
    preferredDropoffPoints: {},
    senderName: envDefaults.senderName ?? "",
    senderCompany: envDefaults.senderCompany ?? "Bylianiesa",
    senderPhone: envDefaults.senderPhone ?? "",
    senderMobile: envDefaults.senderMobile ?? "",
    senderAddressLine1: envDefaults.senderAddressLine1 ?? "",
    senderAddressLine2: envDefaults.senderAddressLine2 ?? "",
    senderCity: envDefaults.senderCity ?? BYLIANIESA_DEFAULT_ORIGIN_CITY,
    senderState: envDefaults.senderState ?? BYLIANIESA_DEFAULT_ORIGIN_STATE,
    senderPostcode: envDefaults.senderPostcode ?? BYLIANIESA_DEFAULT_ORIGIN_POSTCODE,
    defaultUnitWeightKg: 0.25,
    minParcelWeightKg: 0.5,
    defaultWidthCm: 15,
    defaultLengthCm: 20,
    defaultHeightCm: 5,
    defaultContentDescription: "Charms and DIY Accessories",
    updatedAt: null,
  };
}

/**
 * Resolves the authoritative origin postcode/state/city for rate checking and booking:
 * - Drop-off mode uses Bylianiesa's configured operational origin (default 40200 Shah Alam, SGR).
 * - Pickup mode uses the Admin-configured pickup address (never forcing 40200 if pickup differs).
 */
export function resolveEffectiveOriginForSettings(
  settings: EasyParcelSenderSettings
): {
  fulfilmentMode: EasyParcelFulfilmentMode;
  postcode: string;
  city: string;
  state: MalaysiaStateCode;
} {
  if (settings.fulfilmentMode === "pickup") {
    const pickupPostcode = settings.senderPostcode.trim();
    const inferredState =
      resolveStateFromMalaysiaPostcode(pickupPostcode) ?? settings.senderState;
    return {
      fulfilmentMode: "pickup",
      postcode: pickupPostcode,
      city: settings.senderCity.trim() || settings.originCity.trim() || BYLIANIESA_DEFAULT_ORIGIN_CITY,
      state: inferredState,
    };
  }
  const originPostcode = settings.originPostcode.trim() || BYLIANIESA_DEFAULT_ORIGIN_POSTCODE;
  const inferredOriginState =
    resolveStateFromMalaysiaPostcode(originPostcode) ?? settings.originState;
  return {
    fulfilmentMode: "dropoff",
    postcode: originPostcode,
    city: settings.originCity.trim() || BYLIANIESA_DEFAULT_ORIGIN_CITY,
    state: inferredOriginState,
  };
}

export function isEasyParcelSenderConfiguredForQuoting(
  settings: EasyParcelSenderSettings
): boolean {
  if (!settings.enabled) return false;
  const origin = resolveEffectiveOriginForSettings(settings);
  if (!/^\d{5}$/.test(origin.postcode)) return false;
  return resolveStateFromMalaysiaPostcode(origin.postcode) !== null;
}

export function isEasyParcelSenderConfiguredForBooking(
  settings: EasyParcelSenderSettings
): boolean {
  if (!isEasyParcelSenderConfiguredForQuoting(settings)) return false;
  if (settings.fulfilmentMode === "pickup") {
    return (
      settings.senderName.trim().length >= 2 &&
      settings.senderPhone.replace(/[^0-9]/g, "").length >= 8 &&
      settings.senderAddressLine1.trim().length >= 5 &&
      settings.senderCity.trim().length >= 2 &&
      /^\d{5}$/.test(settings.senderPostcode.trim())
    );
  }
  // Drop-off still requires sender contact name, phone, and return/sender address for AWB label
  return (
    settings.senderName.trim().length >= 2 &&
    settings.senderPhone.replace(/[^0-9]/g, "").length >= 8 &&
    settings.senderAddressLine1.trim().length >= 5 &&
    /^\d{5}$/.test(settings.originPostcode.trim())
  );
}

export function toEasyParcelStateCode(
  raw: string | MalaysiaStateCode | null | undefined
): string | null {
  const code = normalizeStateCode(raw ?? null);
  if (!code) return null;
  return EASYPARCEL_STATE_MAP[code] ?? null;
}

export function sanitizeEasyParcelError(
  raw: unknown,
  apiKey?: string
): string {
  let msg =
    raw instanceof Error
      ? raw.message
      : typeof raw === "string"
        ? raw
        : "EasyParcel API request failed.";
  if (apiKey && apiKey.length >= 4) {
    msg = msg.split(apiKey).join("[redacted]");
  }
  msg = msg.replace(/api=[^&\s]+/gi, "api=[redacted]");
  return msg.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 240);
}

export function isSafeEasyParcelUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isEasyParcelHost =
      host === "easyparcel.com" ||
      host.endsWith(".easyparcel.com") ||
      host === "easyparcel.my" ||
      host.endsWith(".easyparcel.my");
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
    if (parsed.protocol === "http:" && isEasyParcelHost) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function computeParcelMetrics(
  totalQuantity: number,
  settings: Pick<
    EasyParcelSenderSettings,
    | "defaultUnitWeightKg"
    | "minParcelWeightKg"
    | "defaultWidthCm"
    | "defaultLengthCm"
    | "defaultHeightCm"
  >
): {
  weightKg: number;
  widthCm: number;
  lengthCm: number;
  heightCm: number;
} {
  const qty = Math.max(1, Math.min(999, Math.trunc(totalQuantity || 1)));
  const unitWeight = Math.max(0.05, Math.min(20, settings.defaultUnitWeightKg || 0.25));
  const minWeight = Math.max(0.1, Math.min(20, settings.minParcelWeightKg || 0.5));
  const rawWeight = Math.max(minWeight, qty * unitWeight);
  const weightKg = Math.min(50, Math.round(rawWeight * 100) / 100);

  const widthCm = Math.max(5, Math.min(100, Math.round((settings.defaultWidthCm || 15) * 100) / 100));
  const lengthCm = Math.max(5, Math.min(100, Math.round((settings.defaultLengthCm || 20) * 100) / 100));
  const baseHeight = Math.max(2, Math.min(100, settings.defaultHeightCm || 5));
  const extraLayers = Math.floor(Math.max(0, qty - 1) / 5);
  const heightCm = Math.min(100, Math.round((baseHeight + extraLayers * 2) * 100) / 100);

  return { weightKg, widthCm, lengthCm, heightCm };
}

/**
 * Aggregates real per-product weights, dimensions, and quantities with Admin-controlled
 * fallback defaults, computing both actual weight and volumetric weight (L x W x H / divisor).
 * Explicitly reports products missing weight or dimensions so Admin can complete them.
 */
export function calculateCartParcelProfile(
  items: ParcelItemInput[],
  settings: Pick<
    EasyParcelSenderSettings,
    | "defaultUnitWeightKg"
    | "minParcelWeightKg"
    | "defaultWidthCm"
    | "defaultLengthCm"
    | "defaultHeightCm"
    | "volumetricDivisor"
  >
): ComputedParcelProfile {
  const unitFallbackWeight = Math.max(0.05, Math.min(20, settings.defaultUnitWeightKg || 0.25));
  const minWeight = Math.max(0.1, Math.min(20, settings.minParcelWeightKg || 0.5));
  const fallbackLength = Math.max(5, Math.min(200, settings.defaultLengthCm || 20));
  const fallbackWidth = Math.max(5, Math.min(200, settings.defaultWidthCm || 15));
  const fallbackHeight = Math.max(2, Math.min(200, settings.defaultHeightCm || 5));
  const volumetricDivisor = Math.max(
    3000,
    Math.min(10000, Math.trunc(settings.volumetricDivisor || DEFAULT_VOLUMETRIC_DIVISOR))
  );

  let totalQuantity = 0;
  let sumWeightKg = 0;
  let maxLengthCm = 0;
  let maxWidthCm = 0;
  let totalHeightCm = 0;
  let hasRealDimensions = false;
  const missingWeightSet = new Set<string>();
  const missingDimensionSet = new Set<string>();

  for (const item of items) {
    const qty = Math.max(1, Math.min(999, Math.trunc(item.quantity || 1)));
    totalQuantity += qty;

    const hasWeight = typeof item.weightKg === "number" && Number.isFinite(item.weightKg) && item.weightKg > 0;
    if (hasWeight) {
      sumWeightKg += item.weightKg! * qty;
    } else {
      sumWeightKg += unitFallbackWeight * qty;
      missingWeightSet.add(item.productId);
    }

    const hasDims =
      typeof item.lengthCm === "number" &&
      item.lengthCm > 0 &&
      typeof item.widthCm === "number" &&
      item.widthCm > 0 &&
      typeof item.heightCm === "number" &&
      item.heightCm > 0;

    if (hasDims) {
      hasRealDimensions = true;
      maxLengthCm = Math.max(maxLengthCm, item.lengthCm!);
      maxWidthCm = Math.max(maxWidthCm, item.widthCm!);
      totalHeightCm += item.heightCm! * qty;
    } else {
      missingDimensionSet.add(item.productId);
    }
  }

  if (totalQuantity === 0) {
    totalQuantity = 1;
    sumWeightKg = minWeight;
  }

  let lengthCm: number;
  let widthCm: number;
  let heightCm: number;

  if (hasRealDimensions && missingDimensionSet.size === 0) {
    lengthCm = Math.min(200, Math.round(maxLengthCm * 100) / 100);
    widthCm = Math.min(200, Math.round(maxWidthCm * 100) / 100);
    heightCm = Math.min(200, Math.round(Math.max(1, totalHeightCm) * 100) / 100);
  } else {
    const fallbackBox = computeParcelMetrics(totalQuantity, settings);
    lengthCm = Math.max(fallbackLength, maxLengthCm, fallbackBox.lengthCm);
    widthCm = Math.max(fallbackWidth, maxWidthCm, fallbackBox.widthCm);
    heightCm = Math.min(
      200,
      Math.round(Math.max(fallbackHeight, totalHeightCm, fallbackBox.heightCm) * 100) / 100
    );
  }

  const actualWeightKg = Math.min(
    50,
    Math.round(Math.max(minWeight, sumWeightKg) * 100) / 100
  );
  const volumetricWeightKg = Math.min(
    100,
    Math.round(((lengthCm * widthCm * heightCm) / volumetricDivisor) * 100) / 100
  );
  const chargeableWeightKg = Math.max(actualWeightKg, volumetricWeightKg);

  return {
    totalQuantity,
    actualWeightKg,
    volumetricWeightKg,
    chargeableWeightKg,
    widthCm,
    lengthCm,
    heightCm,
    volumetricDivisor,
    usedFallbackWeight: missingWeightSet.size > 0,
    usedFallbackDimensions: missingDimensionSet.size > 0,
    missingWeightProductIds: Array.from(missingWeightSet),
    missingDimensionProductIds: Array.from(missingDimensionSet),
  };
}

export function supportsFulfilmentMode(
  rate: Pick<EasyParcelCourierRate, "serviceDetail" | "supportsDropoff" | "supportsPickup" | "dropoffPoints">,
  mode: EasyParcelFulfilmentMode
): boolean {
  if (mode === "dropoff") {
    return rate.supportsDropoff || rate.dropoffPoints.length > 0;
  }
  return rate.supportsPickup;
}

export function filterRatesByFulfilmentMode(
  rates: EasyParcelCourierRate[],
  mode: EasyParcelFulfilmentMode
): EasyParcelCourierRate[] {
  return rates.filter((rate) => supportsFulfilmentMode(rate, mode));
}

export function buildEasyParcelRateCacheKey(params: {
  env: EasyParcelEnvironment;
  fulfilmentMode: EasyParcelFulfilmentMode;
  originPostcode: string;
  destinationPostcode: string;
  chargeableWeightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  collectDate: string;
}): string {
  return [
    "bylianiesa:easyparcel:rates:v2",
    params.env,
    params.fulfilmentMode,
    params.originPostcode.trim(),
    params.destinationPostcode.trim(),
    params.chargeableWeightKg.toFixed(2),
    `${params.lengthCm}x${params.widthCm}x${params.heightCm}`,
    params.collectDate,
  ].join(":");
}

/**
 * Returns the next valid Malaysia pickup date (YYYY-MM-DD in Asia/Kuala_Lumpur).
 * Rolls to the following day after 15:00 MYT and skips Sunday.
 */
export function resolveNextEasyParcelCollectDate(now = new Date()): string {
  const mytMs = now.getTime() + 8 * 60 * 60 * 1000;
  const myt = new Date(mytMs);
  if (myt.getUTCHours() >= 15) {
    myt.setUTCDate(myt.getUTCDate() + 1);
  }
  if (myt.getUTCDay() === 0) {
    myt.setUTCDate(myt.getUTCDate() + 1);
  }
  const y = myt.getUTCFullYear();
  const m = String(myt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(myt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Encodes EasyParcel POST parameters into PHP http_build_query-compatible
 * application/x-www-form-urlencoded format (e.g. bulk[0][pick_code]=40200).
 */
export function encodeEasyParcelFormBody(
  payload: Record<string, string | number | boolean | Array<Record<string, string | number | boolean | undefined>> | undefined>
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      value.forEach((item, idx) => {
        for (const [field, fieldVal] of Object.entries(item)) {
          if (fieldVal === undefined) continue;
          params.append(`${key}[${idx}][${field}]`, String(fieldVal));
        }
      });
    } else {
      params.append(key, String(value));
    }
  }
  return params.toString();
}

export function normalizeEasyParcelShipmentStatus(params: {
  orderStatus?: string | null;
  parcelStatus?: string | null;
  latestTrackingStatus?: string | null;
  hasAwb?: boolean;
  hasOrderNo?: boolean;
}): EasyParcelShipmentStatus {
  const combined = [
    params.latestTrackingStatus || "",
    params.parcelStatus || "",
    params.orderStatus || "",
  ]
    .join(" ")
    .toLowerCase();

  if (/\bcancel/.test(combined)) return "cancelled";
  if (/\breturn(ed|ing)?\b/.test(combined)) return "returned";
  if (/\b(delivered|successfully delivered|parcel delivered)\b/.test(combined)) {
    return "delivered";
  }
  if (
    /\b(in transit|delivering|out for delivery|arrived at|departed|hub|sorting|customs)\b/.test(
      combined
    )
  ) {
    return "in_transit";
  }
  if (/\b(collected|picked up|dropped off|accepted)\b/.test(combined)) {
    return "collected";
  }
  if (params.hasAwb || /\b(paid|schedule|pending for collection|ready)\b/.test(combined)) {
    return "booked";
  }
  if (params.hasOrderNo) {
    return "submitted";
  }
  return "pending";
}

function parsePriceToSen(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const parsed = parseMyrStringToSen(raw.toFixed(2), { allowZero: true });
    return parsed.ok ? parsed.value : null;
  }
  if (typeof raw === "string" && raw.trim()) {
    const parsed = parseMyrStringToSen(raw, { allowZero: true });
    return parsed.ok ? parsed.value : null;
  }
  return null;
}

function parseDropoffPoints(raw: unknown): EasyParcelDropoffPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: EasyParcelDropoffPoint[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const pointId = cleanText(entry.point_id, 40);
    const pointName = cleanText(entry.point_name, 120);
    if (!pointId || !pointName || seen.has(pointId)) continue;
    seen.add(pointId);
    points.push({
      pointId,
      pointName,
      pointContact: cleanText(entry.point_contact, 40),
      pointAddr1: cleanText(entry.point_addr1, 160),
      pointAddr2: cleanText(entry.point_addr2, 160),
      pointPostcode: cleanText(entry.point_postcode, 10),
      pointCity: cleanText(entry.point_city, 80),
      pointState: cleanText(entry.point_state, 40),
      priceSen: parsePriceToSen(entry.price) ?? 0,
    });
  }
  return points.slice(0, 30);
}

async function callEasyParcelApi(
  config: EasyParcelServerConfig,
  action: EasyParcelAction,
  bodyParams: Record<
    string,
    string | number | boolean | Array<Record<string, string | number | boolean | undefined>> | undefined
  >,
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<Record<string, unknown>>> {
  if (!config.configured) {
    return {
      ok: false,
      code: "EASYPARCEL_NOT_CONFIGURED",
      error: "EasyParcel API key is not configured on the server.",
      status: 503,
      retryable: false,
    };
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? EASYPARCEL_DEFAULT_TIMEOUT_MS;
  const url = `${config.baseUrl}?ac=${encodeURIComponent(action)}`;
  const formBody = encodeEasyParcelFormBody({
    api: config.apiKey,
    ...bodyParams,
  });

  try {
    const res = await fetchFn(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: formBody,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

    const rawText = await res.text();
    let json: unknown = null;
    try {
      json = rawText ? JSON.parse(rawText) : null;
    } catch {
      return {
        ok: false,
        code: "EASYPARCEL_INVALID_RESPONSE",
        error: `EasyParcel returned a non-JSON response (HTTP ${res.status}).`,
        status: 502,
        retryable: true,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        code: `EASYPARCEL_HTTP_${res.status}`,
        error: `EasyParcel API returned HTTP ${res.status}.`,
        status: res.status === 401 || res.status === 403 ? 401 : res.status >= 500 ? 502 : 422,
        retryable: res.status >= 500 || res.status === 429,
      };
    }

    if (!isRecord(json)) {
      return {
        ok: false,
        code: "EASYPARCEL_INVALID_RESPONSE",
        error: "EasyParcel returned an unexpected payload format.",
        status: 502,
        retryable: true,
      };
    }

    const apiStatus = String(json.api_status ?? "").trim().toLowerCase();
    const errorCode = String(json.error_code ?? "0").trim();
    const errorRemark = sanitizeEasyParcelError(
      String(json.error_remark ?? ""),
      config.apiKey
    );

    if (apiStatus !== "success" || (errorCode !== "0" && errorCode !== "")) {
      const retryable = errorCode === "500" || errorCode === "503" || errorCode === "429";
      return {
        ok: false,
        code: errorCode && errorCode !== "0" ? `EP_${errorCode}` : "EASYPARCEL_API_ERROR",
        error: errorRemark || `EasyParcel rejected ${action} (code ${errorCode || "unknown"}).`,
        status: errorCode === "1" || errorCode === "3" ? 401 : 422,
        retryable,
      };
    }

    return { ok: true, data: json };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" ||
        err.name === "AbortError" ||
        /timeout|aborted/i.test(err.message));
    return {
      ok: false,
      code: isTimeout ? "EASYPARCEL_TIMEOUT" : "EASYPARCEL_NETWORK_ERROR",
      error: isTimeout
        ? `EasyParcel ${action} timed out after ${timeoutMs}ms.`
        : sanitizeEasyParcelError(err, config.apiKey),
      status: isTimeout ? 504 : 502,
      retryable: true,
    };
  }
}

export async function checkEasyParcelCreditBalance(
  config: EasyParcelServerConfig,
  options?: EasyParcelFetchOptions
): Promise<
  EasyParcelApiResult<{
    balanceMyr: string;
    balanceSen: number;
    currency: "MYR";
  }>
> {
  const res = await callEasyParcelApi(config, "EPCheckCreditBalance", {}, options);
  if (!res.ok) return res;

  const rawBalance = res.data.result;
  const balanceSen = parsePriceToSen(rawBalance);
  if (balanceSen === null) {
    return {
      ok: false,
      code: "EASYPARCEL_INVALID_BALANCE",
      error: "EasyParcel credit balance response could not be parsed.",
      status: 502,
      retryable: true,
    };
  }

  return {
    ok: true,
    data: {
      balanceMyr: formatSenToDecimalInput(balanceSen),
      balanceSen,
      currency: "MYR",
    },
  };
}

export async function checkEasyParcelRates(
  config: EasyParcelServerConfig,
  input: EasyParcelRateCheckInput,
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<{ rates: EasyParcelCourierRate[] }>> {
  const pickPostcode = input.pickPostcode.trim();
  const sendPostcode = input.sendPostcode.trim();
  if (!/^\d{5}$/.test(pickPostcode) || !resolveStateFromMalaysiaPostcode(pickPostcode)) {
    return {
      ok: false,
      code: "INVALID_SENDER_POSTCODE",
      error: "Sender origin postcode is invalid.",
      status: 422,
      retryable: false,
    };
  }
  if (!/^\d{5}$/.test(sendPostcode) || !resolveStateFromMalaysiaPostcode(sendPostcode)) {
    return {
      ok: false,
      code: "INVALID_POSTCODE",
      error: "Destination postcode is not a valid Malaysian 5-digit postcode.",
      status: 422,
      retryable: false,
    };
  }

  const pickEpState = toEasyParcelStateCode(input.pickState);
  const sendEpState = toEasyParcelStateCode(input.sendState);
  if (!pickEpState || !sendEpState) {
    return {
      ok: false,
      code: "UNSUPPORTED_DESTINATION",
      error: "Unsupported Malaysian state code for EasyParcel.",
      status: 422,
      retryable: false,
    };
  }

  const bulkRow: Record<string, string | number | undefined> = {
    pick_code: pickPostcode,
    pick_state: pickEpState,
    pick_country: "MY",
    send_code: sendPostcode,
    send_state: sendEpState,
    send_country: "MY",
    weight: Math.max(0.1, Number(input.weightKg.toFixed(2))).toFixed(2),
    width: input.widthCm ? Math.max(0, Number(input.widthCm.toFixed(2))).toFixed(2) : "0",
    length: input.lengthCm ? Math.max(0, Number(input.lengthCm.toFixed(2))).toFixed(2) : "0",
    height: input.heightCm ? Math.max(0, Number(input.heightCm.toFixed(2))).toFixed(2) : "0",
  };
  if (input.collectDate && /^\d{4}-\d{2}-\d{2}$/.test(input.collectDate)) {
    bulkRow.date_coll = input.collectDate;
  }

  const res = await callEasyParcelApi(
    config,
    "EPRateCheckingBulk",
    { bulk: [bulkRow] },
    options
  );
  if (!res.ok) return res;

  const resultArr = Array.isArray(res.data.result) ? res.data.result : [];
  const firstEntry = isRecord(resultArr[0]) ? resultArr[0] : null;
  if (!firstEntry) {
    return {
      ok: false,
      code: "NO_COURIER_RATES",
      error: "EasyParcel returned no rate results for this destination.",
      status: 422,
      retryable: false,
    };
  }

  const entryStatus = String(firstEntry.status ?? "Success").trim().toLowerCase();
  if (entryStatus !== "success") {
    return {
      ok: false,
      code: "RATE_CHECK_FAILED",
      error:
        sanitizeEasyParcelError(String(firstEntry.remarks || ""), config.apiKey) ||
        "No courier services available for this postcode.",
      status: 422,
      retryable: false,
    };
  }

  const rawRates = Array.isArray(firstEntry.rates) ? firstEntry.rates : [];
  const rates: EasyParcelCourierRate[] = [];
  const seenServices = new Set<string>();

  for (const item of rawRates) {
    if (!isRecord(item)) continue;
    const serviceId = cleanText(item.service_id, 80);
    const courierName = cleanText(item.courier_name, 100);
    const serviceName = cleanText(item.service_name, 120) || courierName;
    const priceSen = parsePriceToSen(item.price ?? item.shipment_price);
    if (!serviceId || !courierName || priceSen === null || priceSen <= 0) {
      continue;
    }
    if (seenServices.has(serviceId)) continue;
    seenServices.add(serviceId);

    const shipmentPriceSen = parsePriceToSen(item.shipment_price) ?? priceSen;
    const addonPriceSen = parsePriceToSen(item.addon_price) ?? 0;
    const serviceDetailRaw = cleanText(item.service_detail, 60) || "pickup";
    const detailLower = serviceDetailRaw.toLowerCase();
    const dropoffPoints = parseDropoffPoints(item.dropoff_point);
    const supportsDropoff =
      detailLower.includes("dropoff") ||
      detailLower.includes("drop-off") ||
      dropoffPoints.length > 0;
    const supportsPickup =
      detailLower.includes("pickup") ||
      detailLower.includes("pick-up") ||
      !supportsDropoff;

    rates.push({
      rateId: cleanText(item.rate_id, 80) || serviceId,
      serviceId,
      serviceName,
      serviceType: cleanText(item.service_type, 40) || "parcel",
      serviceDetail: serviceDetailRaw,
      supportsDropoff,
      supportsPickup,
      dropoffPoints,
      courierId:
        cleanText(item.courier_id, 80) ||
        courierName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      courierName,
      courierLogo: isSafeEasyParcelUrl(item.courier_logo),
      deliveryEta: cleanText(item.delivery, 80) || "",
      pickupDate:
        cleanText(item.pickup_date, 20) ||
        cleanText(item.scheduled_start_date, 20) ||
        null,
      priceSen,
      shipmentPriceSen,
      addonPriceSen,
    });
  }

  if (rates.length === 0) {
    return {
      ok: false,
      code: "NO_COURIER_RATES",
      error: "No courier services are currently available for this destination.",
      status: 422,
      retryable: false,
    };
  }

  rates.sort(
    (a, b) =>
      a.priceSen - b.priceSen || a.courierName.localeCompare(b.courierName)
  );

  return { ok: true, data: { rates } };
}

export async function submitEasyParcelOrder(
  config: EasyParcelServerConfig,
  input: EasyParcelSubmitOrderInput,
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<EasyParcelSubmitResult>> {
  const pickEpState = toEasyParcelStateCode(input.pickState);
  const sendEpState = toEasyParcelStateCode(input.sendState);
  if (!pickEpState || !sendEpState) {
    return {
      ok: false,
      code: "INVALID_STATE",
      error: "Invalid Malaysian state code for shipment submission.",
      status: 422,
      retryable: false,
    };
  }

  const bulkRow: Record<string, string | number | undefined> = {
    weight: Math.max(0.1, Number(input.weightKg.toFixed(2))).toFixed(2),
    width: Math.max(1, Number(input.widthCm.toFixed(2))).toFixed(2),
    length: Math.max(1, Number(input.lengthCm.toFixed(2))).toFixed(2),
    height: Math.max(1, Number(input.heightCm.toFixed(2))).toFixed(2),
    content: cleanText(input.content, 100) || "Charms and DIY Accessories",
    value: formatSenToDecimalInput(Math.max(100, input.valueSen)),
    service_id: cleanText(input.serviceId, 80),
    pick_name: cleanText(input.pickName, 100),
    pick_company: cleanText(input.pickCompany, 100),
    pick_contact: cleanText(input.pickContact, 30),
    pick_mobile: cleanText(input.pickMobile || input.pickContact, 30),
    pick_addr1: cleanText(input.pickAddr1, 160),
    pick_addr2: cleanText(input.pickAddr2, 160),
    pick_city: cleanText(input.pickCity, 80),
    pick_state: pickEpState,
    pick_code: cleanText(input.pickCode, 10),
    pick_country: "MY",
    send_name: cleanText(input.sendName, 100),
    send_company: cleanText(input.sendCompany || "", 100),
    send_contact: cleanText(input.sendContact, 30),
    send_mobile: cleanText(input.sendMobile || input.sendContact, 30),
    send_addr1: cleanText(input.sendAddr1, 160),
    send_addr2: cleanText(input.sendAddr2, 160),
    send_city: cleanText(input.sendCity, 80),
    send_state: sendEpState,
    send_code: cleanText(input.sendCode, 10),
    send_country: "MY",
    collect_date: cleanText(input.collectDate, 20),
    reference: cleanText(input.reference, 80),
  };

  if (input.pickPoint) {
    bulkRow.pick_point = cleanText(input.pickPoint, 40);
  }
  if (input.pickEmail) bulkRow.pick_email = cleanText(input.pickEmail, 120);
  if (input.sendEmail) bulkRow.send_email = cleanText(input.sendEmail, 120);

  const res = await callEasyParcelApi(
    config,
    "EPSubmitOrderBulk",
    { bulk: [bulkRow] },
    options
  );
  if (!res.ok) return res;

  const resultArr = Array.isArray(res.data.result) ? res.data.result : [];
  const firstEntry = isRecord(resultArr[0]) ? resultArr[0] : null;
  if (!firstEntry) {
    return {
      ok: false,
      code: "SUBMIT_ORDER_EMPTY",
      error: "EasyParcel returned an empty submission response.",
      status: 502,
      retryable: true,
    };
  }

  const entryStatus = String(firstEntry.status ?? "").trim().toLowerCase();
  const orderNumber =
    cleanText(firstEntry.order_number, 80) || cleanText(firstEntry.order_no, 80);
  const remarks = sanitizeEasyParcelError(
    String(firstEntry.remarks ?? ""),
    config.apiKey
  );

  if ((entryStatus && entryStatus !== "success") || !orderNumber) {
    return {
      ok: false,
      code: "SUBMIT_ORDER_REJECTED",
      error: remarks || "EasyParcel rejected the shipment order submission.",
      status: 422,
      retryable: false,
    };
  }

  return {
    ok: true,
    data: {
      orderNumber,
      parcelNumber: cleanText(firstEntry.parcel_number, 80) || null,
      priceSen: parsePriceToSen(firstEntry.price),
      remarks,
    },
  };
}

export async function payEasyParcelOrder(
  config: EasyParcelServerConfig,
  easyParcelOrderNo: string,
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<EasyParcelPayResult>> {
  const orderNo = cleanText(easyParcelOrderNo, 80);
  if (!orderNo) {
    return {
      ok: false,
      code: "MISSING_ORDER_NO",
      error: "EasyParcel order number is required to pay shipment.",
      status: 400,
      retryable: false,
    };
  }

  const res = await callEasyParcelApi(
    config,
    "EPPayOrderBulk",
    { bulk: [{ order_no: orderNo }] },
    options
  );
  if (!res.ok) return res;

  const resultArr = Array.isArray(res.data.result) ? res.data.result : [];
  const firstEntry = isRecord(resultArr[0]) ? resultArr[0] : null;
  if (!firstEntry) {
    return {
      ok: false,
      code: "PAY_ORDER_EMPTY",
      error: "EasyParcel returned an empty payment response.",
      status: 502,
      retryable: true,
    };
  }

  const message = sanitizeEasyParcelError(
    String(firstEntry.messagenow ?? firstEntry.remarks ?? ""),
    config.apiKey
  );
  const parcels = Array.isArray(firstEntry.parcel) ? firstEntry.parcel : [];
  const firstParcel = isRecord(parcels[0]) ? parcels[0] : null;

  const awb =
    cleanText(firstParcel?.awb, 80) || cleanText(firstEntry.awb, 80);
  const parcelNumber =
    cleanText(firstParcel?.parcelno, 80) ||
    cleanText(firstParcel?.parcel_number, 80) ||
    cleanText(firstEntry.parcelno, 80) ||
    null;
  const awbLabelUrl =
    isSafeEasyParcelUrl(firstParcel?.awb_id_link) ||
    isSafeEasyParcelUrl(firstEntry.awb_id_link) ||
    "";
  const trackingUrl =
    isSafeEasyParcelUrl(firstParcel?.tracking_url) ||
    isSafeEasyParcelUrl(firstEntry.tracking_url) ||
    "";

  const msgLower = message.toLowerCase();
  const explicitFailure =
    /insufficient|not enough|fail|invalid|error|unpaid|expired/.test(msgLower) &&
    !/already paid|payment done|success/.test(msgLower);

  if (explicitFailure || (!awb && !parcelNumber && !/already paid|payment done|success/.test(msgLower))) {
    const isInsufficient = /insufficient|not enough|credit/.test(msgLower);
    return {
      ok: false,
      code: isInsufficient ? "INSUFFICIENT_CREDIT" : "PAY_ORDER_FAILED",
      error:
        message ||
        "EasyParcel credit payment failed. Check your EasyParcel credit balance and retry.",
      status: 422,
      retryable: !isInsufficient,
    };
  }

  return {
    ok: true,
    data: {
      orderNumber: cleanText(firstEntry.orderno, 80) || orderNo,
      parcelNumber,
      awb,
      awbLabelUrl,
      trackingUrl,
      message: message || "Payment Done",
    },
  };
}

export async function getEasyParcelOrderStatus(
  config: EasyParcelServerConfig,
  orderNumbers: string[],
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<{ items: EasyParcelOrderStatusItem[] }>> {
  const cleaned = orderNumbers.map((o) => cleanText(o, 80)).filter(Boolean);
  if (cleaned.length === 0) {
    return { ok: true, data: { items: [] } };
  }

  const res = await callEasyParcelApi(
    config,
    "EPOrderStatusBulk",
    { bulk: cleaned.map((order_no) => ({ order_no })) },
    options
  );
  if (!res.ok) return res;

  const resultArr = Array.isArray(res.data.result) ? res.data.result : [];
  const items: EasyParcelOrderStatusItem[] = [];
  for (const row of resultArr) {
    if (!isRecord(row)) continue;
    const orderNumber = cleanText(row.order_no, 80) || cleanText(row.orderno, 80);
    if (!orderNumber) continue;
    const payableRaw = String(row.order_payable ?? "").trim().toLowerCase();
    items.push({
      orderNumber,
      orderStatus: cleanText(row.order_status, 80),
      orderPayable: payableRaw === "true" || payableRaw === "1",
      remarks: sanitizeEasyParcelError(String(row.remarks ?? ""), config.apiKey),
    });
  }

  return { ok: true, data: { items } };
}

export async function getEasyParcelParcelStatus(
  config: EasyParcelServerConfig,
  orderNumbers: string[],
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<{ items: EasyParcelParcelStatusItem[] }>> {
  const cleaned = orderNumbers.map((o) => cleanText(o, 80)).filter(Boolean);
  if (cleaned.length === 0) {
    return { ok: true, data: { items: [] } };
  }

  const res = await callEasyParcelApi(
    config,
    "EPParcelStatusBulk",
    { bulk: cleaned.map((order_no) => ({ order_no })) },
    options
  );
  if (!res.ok) return res;

  const resultArr = Array.isArray(res.data.result) ? res.data.result : [];
  const items: EasyParcelParcelStatusItem[] = [];

  for (const row of resultArr) {
    if (!isRecord(row)) continue;
    const orderNumber = cleanText(row.order_no, 80) || cleanText(row.orderno, 80);
    const parcels = Array.isArray(row.parcel) ? row.parcel : [row];
    for (const p of parcels) {
      if (!isRecord(p)) continue;
      items.push({
        orderNumber: orderNumber || cleanText(p.order_no, 80),
        parcelNumber:
          cleanText(p.parcel_number, 80) || cleanText(p.parcelno, 80) || null,
        shipStatus: cleanText(p.ship_status, 120) || cleanText(p.status, 120),
        awb: cleanText(p.awb, 80) || cleanText(p.awb_no, 80),
        awbLabelUrl: isSafeEasyParcelUrl(p.awb_id_link) || "",
        trackingUrl: isSafeEasyParcelUrl(p.tracking_url) || "",
      });
    }
  }

  return { ok: true, data: { items } };
}

export async function getEasyParcelTracking(
  config: EasyParcelServerConfig,
  awbNumbers: string[],
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<{ items: EasyParcelTrackingItem[] }>> {
  const cleaned = awbNumbers.map((a) => cleanText(a, 80)).filter(Boolean);
  if (cleaned.length === 0) {
    return { ok: true, data: { items: [] } };
  }

  const res = await callEasyParcelApi(
    config,
    "EPTrackingBulk",
    { bulk: cleaned.map((awb_no) => ({ awb_no })) },
    options
  );
  if (!res.ok) return res;

  const resultArr = Array.isArray(res.data.result) ? res.data.result : [];
  const items: EasyParcelTrackingItem[] = [];

  for (const row of resultArr) {
    if (!isRecord(row)) continue;
    const awb = cleanText(row.awb, 80) || cleanText(row.awb_no, 80);
    if (!awb) continue;
    const rawList = Array.isArray(row.status_list) ? row.status_list : [];
    const events: EasyParcelTrackingEvent[] = [];
    for (const ev of rawList) {
      if (!isRecord(ev)) continue;
      const status = cleanText(ev.status, 240) || cleanText(ev.ep_status, 240);
      if (!status) continue;
      events.push({
        eventDate: cleanText(ev.event_date, 40),
        eventTime: cleanText(ev.event_time, 40),
        location: cleanText(ev.location, 140),
        status,
      });
    }
    items.push({
      awb,
      latestStatus: cleanText(row.latest_status, 160) || events[0]?.status || "",
      latestUpdate: cleanText(row.latest_update, 60),
      events,
    });
  }

  return { ok: true, data: { items } };
}
