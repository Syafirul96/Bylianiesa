import crypto from "node:crypto";
import {
  acquireShortLock,
  getCachedJson,
  releaseShortLock,
  setCachedJson,
} from "@/lib/catalogCache";
import { getCatalogProducts } from "@/lib/cmsStorage";
import {
  buildDefaultEasyParcelSettings,
  buildEasyParcelRateCacheKey,
  BYLIANIESA_DEFAULT_ORIGIN_CITY,
  BYLIANIESA_DEFAULT_ORIGIN_POSTCODE,
  BYLIANIESA_DEFAULT_ORIGIN_STATE,
  calculateCartParcelProfile,
  checkEasyParcelRates,
  DEFAULT_VOLUMETRIC_DIVISOR,
  filterRatesByFulfilmentMode,
  getEasyParcelOrderStatus,
  getEasyParcelParcelStatus,
  getEasyParcelServerConfig,
  getEasyParcelTracking,
  isEasyParcelSenderConfiguredForBooking,
  normalizeEasyParcelShipmentStatus,
  resolveEffectiveOriginForSettings,
  resolveNextEasyParcelCollectDate,
  type EasyParcelCourierRate,
  type EasyParcelFulfilmentMode,
  type EasyParcelSenderSettings,
  type EasyParcelShipmentStatus,
  type EasyParcelTrackingEvent,
  type ParcelItemInput,
  type PreferredDropoffSelection,
} from "@/lib/easyparcel";
import {
  executeEasyParcelBookingWorkflow,
  isQuotationExpired,
  QUOTATION_TTL_MINUTES,
  resolveAuthoritativeEasyParcelRate,
  toCustomerSafeShipmentTracking,
  validateEasyParcelSenderSettings,
  type BookableOrderSnapshot,
  type BookingRepositoryAdapter,
  type BookingWorkflowResult,
  type CustomerSafeShipmentTracking,
  type EasyParcelHistoryEntry,
  type EasyParcelPickupInfo,
  type EasyParcelQuotationSnapshot,
  type EasyParcelShipmentRecord,
} from "@/lib/easyparcelBookingCore";
import {
  getEasyParcelOAuthConnectionSummary,
  withEasyParcelOAuthToken,
  type EasyParcelOAuthConnectionSummary,
} from "@/lib/easyparcelOAuthStorage";
import {
  openApiCancelShipment,
  openApiGetDropoffPoints,
  openApiGetQuotations,
  openApiGetShipmentDetails,
  openApiGetTrackingStatus,
  openApiSubmitOrder,
} from "@/lib/easyparcelOpenApi";
import {
  ensureNeonSchema,
  formatSafeNeonError,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";
import { getOrderByNumber, type OrderRecord } from "@/lib/orderStorage";
import {
  normalizeStateCode,
  resolveStateFromMalaysiaPostcode,
  type MalaysiaStateCode,
} from "@/lib/shippingEngine";

const IN_PROGRESS_STALE_MS = 60_000;
const CUSTOMER_TRACK_SYNC_INTERVAL_MS = 10 * 60_000;
const RATE_CACHE_TTL_SECONDS = 180;
const QUOTATION_STORE_TTL_SECONDS = 1800; // Keep 30m so 15m-expired quotes are explicitly detected

const memoryQuotationStore = new Map<string, EasyParcelQuotationSnapshot>();

function parseJsonObject<T extends object>(raw: unknown, fallback: T): T {
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        return { ...fallback, ...(parsed as Partial<T>) };
      }
    } catch {
      return fallback;
    }
  } else if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    return { ...fallback, ...(raw as Partial<T>) };
  }
  return fallback;
}

function parseJsonArray<T>(raw: unknown): T[] {
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(raw) ? (raw as T[]) : [];
}

function hydrateShipmentRow(row: Record<string, unknown>): EasyParcelShipmentRecord {
  const pickupInfo = parseJsonObject<EasyParcelPickupInfo>(row.pickup_info, {
    senderCity: "",
    senderState: "",
    senderPostcode: "",
    collectDate: null,
    serviceDetail: "",
  });

  return {
    id: Number(row.id) || 0,
    orderNumber: String(row.order_number || ""),
    idempotencyKey: String(row.idempotency_key || ""),
    easyparcelEnv: row.easyparcel_env === "live" ? "live" : "demo",
    fulfilmentMode: row.fulfilment_mode === "pickup" ? "pickup" : "dropoff",
    quotationRef:
      typeof row.quotation_ref === "string" && row.quotation_ref
        ? row.quotation_ref
        : null,
    dropoffPointId:
      typeof row.dropoff_point_id === "string" && row.dropoff_point_id
        ? row.dropoff_point_id
        : null,
    dropoffPointName: String(row.dropoff_point_name || ""),
    easyparcelOrderNo:
      typeof row.easyparcel_order_no === "string" && row.easyparcel_order_no
        ? row.easyparcel_order_no
        : null,
    parcelNumber:
      typeof row.parcel_number === "string" && row.parcel_number
        ? row.parcel_number
        : null,
    awbNumber: String(row.awb_number || ""),
    awbLabelUrl: String(row.awb_label_url || ""),
    trackingUrl: String(row.tracking_url || ""),
    courierId: String(row.courier_id || ""),
    courierName: String(row.courier_name || ""),
    serviceId: String(row.service_id || ""),
    serviceName: String(row.service_name || ""),
    serviceDetail: String(row.service_detail || ""),
    deliveryEta: String(row.delivery_eta || ""),
    pickupDate:
      typeof row.pickup_date === "string" && row.pickup_date ? row.pickup_date : null,
    pickupInfo,
    weightKg: Number(row.weight_kg) || 0.5,
    volumetricWeightKg:
      row.volumetric_weight_kg !== null && row.volumetric_weight_kg !== undefined
        ? Number(row.volumetric_weight_kg) || null
        : null,
    chargeableWeightKg:
      row.chargeable_weight_kg !== null && row.chargeable_weight_kg !== undefined
        ? Number(row.chargeable_weight_kg) || null
        : null,
    widthCm: Number(row.width_cm) || 15,
    lengthCm: Number(row.length_cm) || 20,
    heightCm: Number(row.height_cm) || 5,
    shipmentPriceSen: Number(row.shipment_price_sen) || 0,
    shipmentStatus: (String(row.shipment_status || "pending") as EasyParcelShipmentStatus),
    easyparcelOrderStatus: String(row.easyparcel_order_status || ""),
    easyparcelParcelStatus: String(row.easyparcel_parcel_status || ""),
    trackingEvents: parseJsonArray<EasyParcelTrackingEvent>(row.tracking_events),
    history: parseJsonArray<EasyParcelHistoryEntry>(row.history),
    bookedAt: parseNeonTimestamp(row.booked_at),
    lastSyncedAt: parseNeonTimestamp(row.last_synced_at),
    retryCount: Number(row.retry_count) || 0,
    lastErrorCode:
      typeof row.last_error_code === "string" && row.last_error_code
        ? row.last_error_code
        : null,
    lastErrorMessage: String(row.last_error_message || ""),
    lastAttemptAt: parseNeonTimestamp(row.last_attempt_at),
    createdAt: parseNeonTimestamp(row.created_at) ?? new Date().toISOString(),
    updatedAt: parseNeonTimestamp(row.updated_at) ?? new Date().toISOString(),
  };
}

function appendHistory(
  existing: EasyParcelHistoryEntry[],
  entry: EasyParcelHistoryEntry
): EasyParcelHistoryEntry[] {
  return [...existing.slice(-49), entry];
}

export async function getEasyParcelSettings(): Promise<EasyParcelSenderSettings> {
  const defaults = buildDefaultEasyParcelSettings();
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return defaults;

  try {
    const sql = await ensureNeonSchema(neonUrl);
    const rows = (await sql`
      SELECT * FROM easyparcel_settings WHERE config_key = 'default' LIMIT 1
    `) as Record<string, unknown>[];
    if (rows.length === 0) return defaults;

    const r = rows[0];
    const preferredDropoffPoints = parseJsonObject<
      Record<string, PreferredDropoffSelection>
    >(r.preferred_dropoff_points, {});

    return {
      enabled: Boolean(r.enabled),
      autoBookOnPaid: Boolean(r.auto_book_on_paid),
      fulfilmentMode: r.fulfilment_mode === "pickup" ? "pickup" : "dropoff",
      originPostcode:
        String(r.origin_postcode || "").trim() || BYLIANIESA_DEFAULT_ORIGIN_POSTCODE,
      originCity:
        String(r.origin_city || "").trim() || BYLIANIESA_DEFAULT_ORIGIN_CITY,
      originState:
        normalizeStateCode(String(r.origin_state || "")) ??
        BYLIANIESA_DEFAULT_ORIGIN_STATE,
      volumetricDivisor:
        Number(r.volumetric_divisor) >= 3000
          ? Math.trunc(Number(r.volumetric_divisor))
          : DEFAULT_VOLUMETRIC_DIVISOR,
      preferredDropoffPoints,
      senderName: String(r.sender_name || defaults.senderName),
      senderCompany: String(r.sender_company || defaults.senderCompany),
      senderPhone: String(r.sender_phone || defaults.senderPhone),
      senderMobile: String(r.sender_mobile || defaults.senderMobile),
      senderAddressLine1: String(r.sender_address_line1 || defaults.senderAddressLine1),
      senderAddressLine2: String(r.sender_address_line2 || defaults.senderAddressLine2),
      senderCity: String(r.sender_city || defaults.senderCity),
      senderState: normalizeStateCode(String(r.sender_state || "")) ?? defaults.senderState,
      senderPostcode: String(r.sender_postcode || defaults.senderPostcode),
      defaultUnitWeightKg: Number(r.default_unit_weight_kg) || defaults.defaultUnitWeightKg,
      minParcelWeightKg: Number(r.min_parcel_weight_kg) || defaults.minParcelWeightKg,
      defaultWidthCm: Number(r.default_width_cm) || defaults.defaultWidthCm,
      defaultLengthCm: Number(r.default_length_cm) || defaults.defaultLengthCm,
      defaultHeightCm: Number(r.default_height_cm) || defaults.defaultHeightCm,
      defaultContentDescription:
        String(r.default_content_description || defaults.defaultContentDescription),
      updatedAt: parseNeonTimestamp(r.updated_at),
    };
  } catch (err) {
    console.error("EasyParcel settings read fallback:", formatSafeNeonError(err));
    return defaults;
  }
}

export async function saveEasyParcelSettings(
  input: unknown
): Promise<
  | { ok: true; settings: EasyParcelSenderSettings }
  | { ok: false; status: number; error: string }
> {
  const validated = validateEasyParcelSenderSettings(input);
  if (!validated.ok) {
    return { ok: false, status: 400, error: validated.error };
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return {
      ok: false,
      status: 503,
      error: "Neon PostgreSQL is required to save EasyParcel settings.",
    };
  }

  const s = validated.settings;
  const nowIso = new Date().toISOString();
  const dropoffJson = JSON.stringify(s.preferredDropoffPoints);

  try {
    const sql = await ensureNeonSchema(neonUrl);
    await sql`
      INSERT INTO easyparcel_settings (
        config_key, enabled, auto_book_on_paid,
        fulfilment_mode, origin_postcode, origin_city, origin_state,
        volumetric_divisor, preferred_dropoff_points,
        sender_name, sender_company, sender_phone, sender_mobile,
        sender_address_line1, sender_address_line2, sender_city, sender_state, sender_postcode,
        default_unit_weight_kg, min_parcel_weight_kg,
        default_width_cm, default_length_cm, default_height_cm,
        default_content_description, updated_at
      ) VALUES (
        'default', ${s.enabled}, ${s.autoBookOnPaid},
        ${s.fulfilmentMode}, ${s.originPostcode}, ${s.originCity}, ${s.originState},
        ${s.volumetricDivisor}, ${dropoffJson}::jsonb,
        ${s.senderName}, ${s.senderCompany}, ${s.senderPhone}, ${s.senderMobile},
        ${s.senderAddressLine1}, ${s.senderAddressLine2}, ${s.senderCity}, ${s.senderState}, ${s.senderPostcode},
        ${s.defaultUnitWeightKg}, ${s.minParcelWeightKg},
        ${s.defaultWidthCm}, ${s.defaultLengthCm}, ${s.defaultHeightCm},
        ${s.defaultContentDescription}, ${nowIso}::timestamptz
      )
      ON CONFLICT (config_key) DO UPDATE SET
        enabled = EXCLUDED.enabled,
        auto_book_on_paid = EXCLUDED.auto_book_on_paid,
        fulfilment_mode = EXCLUDED.fulfilment_mode,
        origin_postcode = EXCLUDED.origin_postcode,
        origin_city = EXCLUDED.origin_city,
        origin_state = EXCLUDED.origin_state,
        volumetric_divisor = EXCLUDED.volumetric_divisor,
        preferred_dropoff_points = EXCLUDED.preferred_dropoff_points,
        sender_name = EXCLUDED.sender_name,
        sender_company = EXCLUDED.sender_company,
        sender_phone = EXCLUDED.sender_phone,
        sender_mobile = EXCLUDED.sender_mobile,
        sender_address_line1 = EXCLUDED.sender_address_line1,
        sender_address_line2 = EXCLUDED.sender_address_line2,
        sender_city = EXCLUDED.sender_city,
        sender_state = EXCLUDED.sender_state,
        sender_postcode = EXCLUDED.sender_postcode,
        default_unit_weight_kg = EXCLUDED.default_unit_weight_kg,
        min_parcel_weight_kg = EXCLUDED.min_parcel_weight_kg,
        default_width_cm = EXCLUDED.default_width_cm,
        default_length_cm = EXCLUDED.default_length_cm,
        default_height_cm = EXCLUDED.default_height_cm,
        default_content_description = EXCLUDED.default_content_description,
        updated_at = EXCLUDED.updated_at
    `;
    return {
      ok: true,
      settings: { ...s, updatedAt: nowIso },
    };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      error: `Failed to save EasyParcel settings: ${formatSafeNeonError(err)}`,
    };
  }
}

export async function saveIssuedQuotationSnapshot(
  snapshot: EasyParcelQuotationSnapshot
): Promise<void> {
  if (memoryQuotationStore.size >= 200) {
    memoryQuotationStore.clear();
  }
  memoryQuotationStore.set(snapshot.quotationId, snapshot);
  await setCachedJson(
    `bylianiesa:easyparcel:quote:${snapshot.quotationId}`,
    snapshot,
    QUOTATION_STORE_TTL_SECONDS
  );
}

export async function getIssuedQuotationSnapshot(
  quotationId: string
): Promise<EasyParcelQuotationSnapshot | null> {
  const cleaned = quotationId.trim();
  if (!/^epq_[a-f0-9]{16,40}$/i.test(cleaned)) return null;
  const fromRedis = await getCachedJson<EasyParcelQuotationSnapshot>(
    `bylianiesa:easyparcel:quote:${cleaned}`
  );
  if (fromRedis) return fromRedis;
  return memoryQuotationStore.get(cleaned) ?? null;
}

export type EasyParcelActiveAuthMode =
  | {
      mode: "oauth";
      env: "demo" | "live";
      oauth: EasyParcelOAuthConnectionSummary;
    }
  | {
      mode: "oauth_disconnected";
      env: "demo";
      oauth: EasyParcelOAuthConnectionSummary;
    }
  | {
      mode: "legacy_api_key";
      env: "demo" | "live";
      legacyConfig: ReturnType<typeof getEasyParcelServerConfig>;
    }
  | {
      mode: "unconfigured";
      env: "demo";
    };

export async function resolveEasyParcelActiveAuthMode(
  fallbackOrigin?: string
): Promise<EasyParcelActiveAuthMode> {
  const oauth = await getEasyParcelOAuthConnectionSummary(fallbackOrigin);
  if (oauth.oauthConfigured) {
    if (oauth.connected) {
      return {
        mode: "oauth",
        env: oauth.environment === "live" ? "live" : "demo",
        oauth,
      };
    }
    return {
      mode: "oauth_disconnected",
      env: "demo",
      oauth,
    };
  }

  const legacyConfig = getEasyParcelServerConfig();
  if (legacyConfig.configured) {
    return {
      mode: "legacy_api_key",
      env: legacyConfig.env,
      legacyConfig,
    };
  }

  return { mode: "unconfigured", env: "demo" };
}

const DIAGNOSTICS_CACHE_KEY = "bylianiesa:easyparcel:diagnostics:v1";
const DIAGNOSTICS_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface EasyParcelDiagnosticsSnapshot {
  environment: "live" | "sandbox" | "demo";
  lastResponseAt: string | null;
  lastOriginPostcode: string | null;
  lastDestinationPostcode: string | null;
  availableCourierCount: number | null;
  lastSuccess: {
    at: string;
    originPostcode: string;
    destinationPostcode: string;
    availableCourierCount: number;
    rawCourierCount: number;
    fulfilmentMode: EasyParcelFulfilmentMode;
    lowestPriceSen: number | null;
    fromCache: boolean;
  } | null;
  lastError: {
    at: string;
    code: string;
    message: string;
    httpStatus: number;
    originPostcode: string;
    destinationPostcode: string;
  } | null;
}

let inMemoryDiagnostics: EasyParcelDiagnosticsSnapshot | null = null;

export async function getEasyParcelDiagnostics(): Promise<EasyParcelDiagnosticsSnapshot | null> {
  const cached = await getCachedJson<EasyParcelDiagnosticsSnapshot>(
    DIAGNOSTICS_CACHE_KEY
  );
  if (cached && typeof cached === "object") {
    inMemoryDiagnostics = cached;
    return cached;
  }
  return inMemoryDiagnostics;
}

async function saveEasyParcelDiagnostics(
  updater: (
    prev: EasyParcelDiagnosticsSnapshot | null
  ) => EasyParcelDiagnosticsSnapshot
): Promise<void> {
  try {
    const prev = await getEasyParcelDiagnostics();
    const next = updater(prev);
    inMemoryDiagnostics = next;
    await setCachedJson(DIAGNOSTICS_CACHE_KEY, next, DIAGNOSTICS_TTL_SECONDS);
  } catch {
    // Non-fatal diagnostic telemetry
  }
}

export async function isEasyParcelProviderReady(): Promise<boolean> {
  const auth = await resolveEasyParcelActiveAuthMode();
  return auth.mode === "oauth" || auth.mode === "legacy_api_key";
}

/**
 * Fetches live EasyParcel courier rates (Open API OAuth 2.0 primary, legacy API key fallback)
 * with controlled Upstash Redis caching keyed on env, fulfilmentMode, origin, destination,
 * chargeable weight, dimensions, and collectDate. Never caches API failures or empty rate lists.
 */
export async function fetchControlledEasyParcelQuotation(params: {
  settings: EasyParcelSenderSettings;
  destinationPostcode: string;
  destinationState: MalaysiaStateCode;
  items: ParcelItemInput[];
  parcelValueSen?: number;
  bypassCache?: boolean;
}): Promise<
  | { ok: true; quotation: EasyParcelQuotationSnapshot }
  | { ok: false; code: string; status: number; error: string; retryable: boolean }
> {
  const authMode = await resolveEasyParcelActiveAuthMode();
  if (authMode.mode === "oauth_disconnected") {
    return {
      ok: false,
      code: "OAUTH_NOT_CONNECTED",
      status: 503,
      error: "EasyParcel OAuth account is not connected yet. Connect in Admin -> EasyParcel Shipping.",
      retryable: false,
    };
  }
  if (authMode.mode === "unconfigured") {
    return {
      ok: false,
      code: "EASYPARCEL_NOT_CONFIGURED",
      status: 503,
      error: "EasyParcel credentials are not configured on the server.",
      retryable: false,
    };
  }

  const origin = resolveEffectiveOriginForSettings(params.settings);
  const parcel = calculateCartParcelProfile(params.items, params.settings);
  const collectDate = resolveNextEasyParcelCollectDate();
  const cacheKey = `${authMode.mode}:${buildEasyParcelRateCacheKey({
    env: authMode.env,
    fulfilmentMode: origin.fulfilmentMode,
    originPostcode: origin.postcode,
    destinationPostcode: params.destinationPostcode,
    chargeableWeightKg: parcel.chargeableWeightKg,
    lengthCm: parcel.lengthCm,
    widthCm: parcel.widthCm,
    heightCm: parcel.heightCm,
    collectDate,
  })}`;

  const diagEnv: "live" | "sandbox" | "demo" =
    authMode.mode === "oauth"
      ? authMode.oauth.environment
      : authMode.env === "live"
        ? "live"
        : "demo";

  let rates: EasyParcelCourierRate[] | null = null;
  let rawCourierCount = 0;
  let fromCache = false;

  if (!params.bypassCache) {
    const cached = await getCachedJson<{ rates: EasyParcelCourierRate[] }>(cacheKey);
    if (cached && Array.isArray(cached.rates) && cached.rates.length > 0) {
      rates = cached.rates;
      rawCourierCount = cached.rates.length;
      fromCache = true;
    }
  }

  if (!rates) {
    const liveRes =
      authMode.mode === "oauth"
        ? await withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
            openApiGetQuotations(
              accessToken,
              {
                pickPostcode: origin.postcode,
                pickState: origin.state,
                sendPostcode: params.destinationPostcode,
                sendState: params.destinationState,
                weightKg: parcel.chargeableWeightKg,
                widthCm: parcel.widthCm,
                lengthCm: parcel.lengthCm,
                heightCm: parcel.heightCm,
                parcelValueSen: params.parcelValueSen,
              },
              { apiBaseUrl }
            )
          )
        : await checkEasyParcelRates(authMode.legacyConfig, {
            pickPostcode: origin.postcode,
            pickState: origin.state,
            sendPostcode: params.destinationPostcode,
            sendState: params.destinationState,
            weightKg: parcel.chargeableWeightKg,
            widthCm: parcel.widthCm,
            lengthCm: parcel.lengthCm,
            heightCm: parcel.heightCm,
            collectDate,
          });

    if (!liveRes.ok) {
      const errorAt = new Date().toISOString();
      await saveEasyParcelDiagnostics((prev) => ({
        environment: diagEnv,
        lastResponseAt: errorAt,
        lastOriginPostcode: origin.postcode,
        lastDestinationPostcode: params.destinationPostcode,
        availableCourierCount: 0,
        lastSuccess: prev?.lastSuccess ?? null,
        lastError: {
          at: errorAt,
          code: liveRes.code,
          message: liveRes.error.slice(0, 220),
          httpStatus: liveRes.status,
          originPostcode: origin.postcode,
          destinationPostcode: params.destinationPostcode,
        },
      }));
      return {
        ok: false,
        code: liveRes.code,
        status: liveRes.status,
        error: liveRes.error,
        retryable: liveRes.retryable,
      };
    }

    rawCourierCount = liveRes.data.rates.length;
    const filtered = filterRatesByFulfilmentMode(
      liveRes.data.rates,
      origin.fulfilmentMode
    );
    if (filtered.length === 0) {
      const errorAt = new Date().toISOString();
      const errMsg = `EasyParcel returned ${rawCourierCount} courier(s), but none support ${origin.fulfilmentMode === "dropoff" ? "Drop-off" : "Pickup"} for postcode ${params.destinationPostcode}.`;
      await saveEasyParcelDiagnostics((prev) => ({
        environment: diagEnv,
        lastResponseAt: errorAt,
        lastOriginPostcode: origin.postcode,
        lastDestinationPostcode: params.destinationPostcode,
        availableCourierCount: 0,
        lastSuccess: prev?.lastSuccess ?? null,
        lastError: {
          at: errorAt,
          code: "NO_COURIER_FOR_FULFILMENT_MODE",
          message: errMsg.slice(0, 220),
          httpStatus: 422,
          originPostcode: origin.postcode,
          destinationPostcode: params.destinationPostcode,
        },
      }));
      return {
        ok: false,
        code: "NO_COURIER_FOR_FULFILMENT_MODE",
        status: 422,
        error: errMsg,
        retryable: true,
      };
    }

    rates = filtered;
    // Cache ONLY valid non-empty rate lists (never cache failures!)
    await setCachedJson(cacheKey, { rates }, RATE_CACHE_TTL_SECONDS);
  }

  const nowMs = Date.now();
  const quotedAtIso = new Date(nowMs).toISOString();
  await saveEasyParcelDiagnostics((prev) => ({
    environment: diagEnv,
    lastResponseAt: quotedAtIso,
    lastOriginPostcode: origin.postcode,
    lastDestinationPostcode: params.destinationPostcode,
    availableCourierCount: rates.length,
    lastSuccess: {
      at: quotedAtIso,
      originPostcode: origin.postcode,
      destinationPostcode: params.destinationPostcode,
      availableCourierCount: rates.length,
      rawCourierCount: Math.max(rawCourierCount, rates.length),
      fulfilmentMode: origin.fulfilmentMode,
      lowestPriceSen: rates[0]?.priceSen ?? null,
      fromCache,
    },
    lastError: prev?.lastError ?? null,
  }));

  const quotation: EasyParcelQuotationSnapshot = {
    quotationId: `epq_${crypto.randomBytes(10).toString("hex")}`,
    quotedAt: quotedAtIso,
    expiresAt: new Date(nowMs + QUOTATION_TTL_MINUTES * 60_000).toISOString(),
    env: authMode.env,
    fulfilmentMode: origin.fulfilmentMode,
    originPostcode: origin.postcode,
    originCity: origin.city,
    originState: origin.state,
    destinationPostcode: params.destinationPostcode,
    destinationState: params.destinationState,
    parcel,
    rates,
    fromCache,
  };

  await saveIssuedQuotationSnapshot(quotation);
  return { ok: true, quotation };
}

/**
 * Uncached live rate verification before Bayarcash payment intent creation.
 * Supports Open API OAuth 2.0 (primary) and legacy Individual API key (fallback).
 */
export async function resolveAuthoritativeEasyParcelRateWithActiveAuth(params: {
  settings: EasyParcelSenderSettings;
  destinationPostcode: string;
  destinationState: MalaysiaStateCode;
  items: ParcelItemInput[];
  parcelValueSen?: number;
  requestedServiceId: string;
  expectedShippingSen?: number | null;
  quotationExpiresAt?: string | null;
}): Promise<Awaited<ReturnType<typeof resolveAuthoritativeEasyParcelRate>>> {
  const authMode = await resolveEasyParcelActiveAuthMode();
  if (authMode.mode === "legacy_api_key") {
    return resolveAuthoritativeEasyParcelRate({
      config: authMode.legacyConfig,
      settings: params.settings,
      destinationPostcode: params.destinationPostcode,
      destinationState: params.destinationState,
      items: params.items,
      requestedServiceId: params.requestedServiceId,
      expectedShippingSen: params.expectedShippingSen,
      quotationExpiresAt: params.quotationExpiresAt,
    });
  }

  if (authMode.mode !== "oauth") {
    const disconnected = authMode.mode === "oauth_disconnected";
    return {
      ok: false,
      code: disconnected ? "OAUTH_NOT_CONNECTED" : "EASYPARCEL_NOT_CONFIGURED",
      status: 503,
      messageMs: disconnected
        ? "Akaun EasyParcel OAuth belum disambungkan oleh Admin."
        : "Integrasi EasyParcel belum dikonfigurasi pada pelayan.",
      messageEn: disconnected
        ? "EasyParcel OAuth account is not connected yet."
        : "EasyParcel shipping is not configured on the server.",
    };
  }

  if (params.quotationExpiresAt && isQuotationExpired(params.quotationExpiresAt)) {
    return {
      ok: false,
      code: "QUOTATION_EXPIRED",
      status: 409,
      messageMs:
        "Sebut harga penghantaran telah tamat tempoh. Sila semak semula kadar terkini sebelum membuat pembayaran.",
      messageEn:
        "Your shipping quotation has expired. Please refresh shipping rates and confirm the latest total.",
    };
  }

  const origin = resolveEffectiveOriginForSettings(params.settings);
  const parcel = calculateCartParcelProfile(params.items, params.settings);
  const liveRes = await withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
    openApiGetQuotations(
      accessToken,
      {
        pickPostcode: origin.postcode,
        pickState: origin.state,
        sendPostcode: params.destinationPostcode,
        sendState: params.destinationState,
        weightKg: parcel.chargeableWeightKg,
        widthCm: parcel.widthCm,
        lengthCm: parcel.lengthCm,
        heightCm: parcel.heightCm,
        parcelValueSen: params.parcelValueSen,
      },
      { apiBaseUrl }
    )
  );

  if (!liveRes.ok) {
    return {
      ok: false,
      code: liveRes.code,
      status: liveRes.status,
      messageMs: `Gagal mendapatkan kadar kurier EasyParcel: ${liveRes.error}`,
      messageEn: liveRes.error,
    };
  }

  const rates = filterRatesByFulfilmentMode(
    liveRes.data.rates,
    origin.fulfilmentMode
  );
  if (rates.length === 0) {
    return {
      ok: false,
      code: "NO_COURIER_AVAILABLE",
      status: 422,
      messageMs: `Tiada kurier EasyParcel yang menyokong mod penghantaran aktif bagi poskod ${params.destinationPostcode}.`,
      messageEn: `No EasyParcel courier supports ${origin.fulfilmentMode === "dropoff" ? "Drop-off" : "Pickup"} for postcode ${params.destinationPostcode}.`,
    };
  }

  const matched = rates.find((r) => r.serviceId === params.requestedServiceId.trim());
  if (!matched) {
    return {
      ok: false,
      code: "COURIER_UNAVAILABLE",
      status: 422,
      messageMs:
        "Perkhidmatan kurier yang dipilih tidak lagi tersedia bagi poskod ini. Sila pilih kurier lain.",
      messageEn:
        "The selected courier service is no longer available for this postcode. Please select another courier.",
      refreshedRates: rates,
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
        "Kadar penghantaran semasa kurier telah berubah. Sila sahkan jumlah baharu sebelum meneruskan pembayaran.",
      messageEn:
        "Live courier shipping price has changed. Please confirm the updated total before paying.",
      previousShippingSen: params.expectedShippingSen,
      updatedShippingSen: matched.priceSen,
      refreshedRates: rates,
    };
  }

  const nowMs = Date.now();
  return {
    ok: true,
    rate: matched,
    parcel,
    fulfilmentMode: origin.fulfilmentMode,
    originPostcode: origin.postcode,
    originCity: origin.city,
    originState: origin.state,
    quotedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + QUOTATION_TTL_MINUTES * 60_000).toISOString(),
  };
}

export async function fetchEasyParcelDropoffPointsForAdmin(params: {
  courierId: string;
  settings: EasyParcelSenderSettings;
}) {
  const origin = resolveEffectiveOriginForSettings(params.settings);
  return withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
    openApiGetDropoffPoints(
      accessToken,
      {
        courierId: params.courierId,
        postcode: origin.postcode,
        city: origin.city,
        state: origin.state,
      },
      { apiBaseUrl }
    )
  );
}

export interface ProductParcelSpecWarning {
  productId: string;
  sku: string;
  nameEn: string;
  missingWeight: boolean;
  missingDimensions: boolean;
}

export async function listProductsMissingParcelSpecs(): Promise<
  ProductParcelSpecWarning[]
> {
  try {
    const products = await getCatalogProducts({
      includeInactive: false,
      preferPrimary: true,
    });
    const warnings: ProductParcelSpecWarning[] = [];
    for (const p of products) {
      if (p.status !== "active" || p.archivedAt || p.purchaseMode === "live_only") {
        continue;
      }
      const missingWeight = !(typeof p.weightKg === "number" && p.weightKg > 0);
      const missingDimensions = !(
        typeof p.lengthCm === "number" &&
        p.lengthCm > 0 &&
        typeof p.widthCm === "number" &&
        p.widthCm > 0 &&
        typeof p.heightCm === "number" &&
        p.heightCm > 0
      );
      if (missingWeight || missingDimensions) {
        warnings.push({
          productId: p.id,
          sku: p.sku,
          nameEn: p.nameEn,
          missingWeight,
          missingDimensions,
        });
      }
    }
    return warnings;
  } catch {
    return [];
  }
}

export async function getEasyParcelShipmentByOrderNumber(
  orderNumber: string
): Promise<EasyParcelShipmentRecord | null> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return null;
  const sql = await ensureNeonSchema(neonUrl);
  const rows = (await sql`
    SELECT * FROM easyparcel_shipments WHERE order_number = ${orderNumber} LIMIT 1
  `) as Record<string, unknown>[];
  return rows.length > 0 ? hydrateShipmentRow(rows[0]) : null;
}

export interface AdminEasyParcelShipmentListItem {
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  paidAt: string | null;
  orderCreatedAt: string;
  subtotalSen: number;
  shippingSen: number;
  totalSen: number;
  customerName: string;
  customerPhone: string;
  shippingCity: string;
  shippingState: string;
  shippingPostcode: string;
  shippingProvider: string;
  shippingFulfilmentMode: EasyParcelFulfilmentMode | null;
  easyparcelQuotationRef: string | null;
  selectedServiceId: string | null;
  selectedCourierId: string | null;
  orderCourierName: string;
  orderTrackingNumber: string;
  shipment: EasyParcelShipmentRecord | null;
}

export async function listEasyParcelShipmentsForAdmin(options?: {
  status?: string;
  query?: string;
  limit?: number;
}): Promise<AdminEasyParcelShipmentListItem[]> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return [];
  const sql = await ensureNeonSchema(neonUrl);
  const safeLimit = Math.max(1, Math.min(200, options?.limit ?? 100));

  const rows = (await sql`
    SELECT
      o.order_number AS o_order_number,
      o.status AS o_status,
      o.payment_status AS o_payment_status,
      o.paid_at AS o_paid_at,
      o.created_at AS o_created_at,
      o.subtotal_sen AS o_subtotal_sen,
      o.shipping_sen AS o_shipping_sen,
      o.total_sen AS o_total_sen,
      o.customer_name AS o_customer_name,
      o.customer_phone AS o_customer_phone,
      o.shipping_city AS o_shipping_city,
      o.shipping_state AS o_shipping_state,
      o.shipping_postcode AS o_shipping_postcode,
      o.shipping_provider AS o_shipping_provider,
      o.shipping_fulfilment_mode AS o_shipping_fulfilment_mode,
      o.easyparcel_quotation_ref AS o_easyparcel_quotation_ref,
      o.easyparcel_service_id AS o_easyparcel_service_id,
      o.easyparcel_courier_id AS o_easyparcel_courier_id,
      o.courier_name AS o_courier_name,
      o.tracking_number AS o_tracking_number,
      s.id AS s_id,
      s.idempotency_key AS s_idempotency_key,
      s.easyparcel_env AS s_easyparcel_env,
      s.fulfilment_mode AS s_fulfilment_mode,
      s.quotation_ref AS s_quotation_ref,
      s.dropoff_point_id AS s_dropoff_point_id,
      s.dropoff_point_name AS s_dropoff_point_name,
      s.easyparcel_order_no AS s_easyparcel_order_no,
      s.parcel_number AS s_parcel_number,
      s.awb_number AS s_awb_number,
      s.awb_label_url AS s_awb_label_url,
      s.tracking_url AS s_tracking_url,
      s.courier_id AS s_courier_id,
      s.courier_name AS s_courier_name,
      s.service_id AS s_service_id,
      s.service_name AS s_service_name,
      s.service_detail AS s_service_detail,
      s.delivery_eta AS s_delivery_eta,
      s.pickup_date AS s_pickup_date,
      s.pickup_info AS s_pickup_info,
      s.weight_kg AS s_weight_kg,
      s.volumetric_weight_kg AS s_volumetric_weight_kg,
      s.chargeable_weight_kg AS s_chargeable_weight_kg,
      s.width_cm AS s_width_cm,
      s.length_cm AS s_length_cm,
      s.height_cm AS s_height_cm,
      s.shipment_price_sen AS s_shipment_price_sen,
      s.shipment_status AS s_shipment_status,
      s.easyparcel_order_status AS s_easyparcel_order_status,
      s.easyparcel_parcel_status AS s_easyparcel_parcel_status,
      s.tracking_events AS s_tracking_events,
      s.history AS s_history,
      s.booked_at AS s_booked_at,
      s.last_synced_at AS s_last_synced_at,
      s.retry_count AS s_retry_count,
      s.last_error_code AS s_last_error_code,
      s.last_error_message AS s_last_error_message,
      s.last_attempt_at AS s_last_attempt_at,
      s.created_at AS s_created_at,
      s.updated_at AS s_updated_at
    FROM orders o
    LEFT JOIN easyparcel_shipments s ON s.order_number = o.order_number
    WHERE o.payment_status = 'paid' OR s.id IS NOT NULL
    ORDER BY COALESCE(s.updated_at, o.paid_at, o.created_at) DESC
    LIMIT ${safeLimit}
  `) as Record<string, unknown>[];

  const mapped: AdminEasyParcelShipmentListItem[] = rows.map((r) => {
    const hasShipment = r.s_id !== null && r.s_id !== undefined;
    const shipment = hasShipment
      ? hydrateShipmentRow({
          id: r.s_id,
          order_number: r.o_order_number,
          idempotency_key: r.s_idempotency_key,
          easyparcel_env: r.s_easyparcel_env,
          fulfilment_mode: r.s_fulfilment_mode,
          quotation_ref: r.s_quotation_ref,
          dropoff_point_id: r.s_dropoff_point_id,
          dropoff_point_name: r.s_dropoff_point_name,
          easyparcel_order_no: r.s_easyparcel_order_no,
          parcel_number: r.s_parcel_number,
          awb_number: r.s_awb_number,
          awb_label_url: r.s_awb_label_url,
          tracking_url: r.s_tracking_url,
          courier_id: r.s_courier_id,
          courier_name: r.s_courier_name,
          service_id: r.s_service_id,
          service_name: r.s_service_name,
          service_detail: r.s_service_detail,
          delivery_eta: r.s_delivery_eta,
          pickup_date: r.s_pickup_date,
          pickup_info: r.s_pickup_info,
          weight_kg: r.s_weight_kg,
          volumetric_weight_kg: r.s_volumetric_weight_kg,
          chargeable_weight_kg: r.s_chargeable_weight_kg,
          width_cm: r.s_width_cm,
          length_cm: r.s_length_cm,
          height_cm: r.s_height_cm,
          shipment_price_sen: r.s_shipment_price_sen,
          shipment_status: r.s_shipment_status,
          easyparcel_order_status: r.s_easyparcel_order_status,
          easyparcel_parcel_status: r.s_easyparcel_parcel_status,
          tracking_events: r.s_tracking_events,
          history: r.s_history,
          booked_at: r.s_booked_at,
          last_synced_at: r.s_last_synced_at,
          retry_count: r.s_retry_count,
          last_error_code: r.s_last_error_code,
          last_error_message: r.s_last_error_message,
          last_attempt_at: r.s_last_attempt_at,
          created_at: r.s_created_at,
          updated_at: r.s_updated_at,
        })
      : null;

    return {
      orderNumber: String(r.o_order_number || ""),
      orderStatus: String(r.o_status || ""),
      paymentStatus: String(r.o_payment_status || ""),
      paidAt: parseNeonTimestamp(r.o_paid_at),
      orderCreatedAt: parseNeonTimestamp(r.o_created_at) ?? new Date().toISOString(),
      subtotalSen: Number(r.o_subtotal_sen) || 0,
      shippingSen: Number(r.o_shipping_sen) || 0,
      totalSen: Number(r.o_total_sen) || 0,
      customerName: String(r.o_customer_name || ""),
      customerPhone: String(r.o_customer_phone || ""),
      shippingCity: String(r.o_shipping_city || ""),
      shippingState: String(r.o_shipping_state || ""),
      shippingPostcode: String(r.o_shipping_postcode || ""),
      shippingProvider: String(r.o_shipping_provider || "zone"),
      shippingFulfilmentMode:
        r.o_shipping_fulfilment_mode === "pickup"
          ? "pickup"
          : r.o_shipping_fulfilment_mode === "dropoff"
            ? "dropoff"
            : null,
      easyparcelQuotationRef:
        typeof r.o_easyparcel_quotation_ref === "string"
          ? r.o_easyparcel_quotation_ref
          : null,
      selectedServiceId:
        typeof r.o_easyparcel_service_id === "string"
          ? r.o_easyparcel_service_id
          : null,
      selectedCourierId:
        typeof r.o_easyparcel_courier_id === "string"
          ? r.o_easyparcel_courier_id
          : null,
      orderCourierName: String(r.o_courier_name || ""),
      orderTrackingNumber: String(r.o_tracking_number || ""),
      shipment,
    };
  });

  const statusFilter = (options?.status || "all").toLowerCase();
  const q = (options?.query || "").trim().toLowerCase();

  return mapped.filter((item) => {
    const effectiveStatus = item.shipment?.shipmentStatus ?? "pending";
    if (statusFilter === "pending") {
      if (effectiveStatus !== "pending" && effectiveStatus !== "submitted" && effectiveStatus !== "failed") {
        return false;
      }
    } else if (statusFilter !== "all" && effectiveStatus !== statusFilter) {
      return false;
    }

    if (!q) return true;
    return (
      item.orderNumber.toLowerCase().includes(q) ||
      item.customerName.toLowerCase().includes(q) ||
      (item.shipment?.awbNumber || "").toLowerCase().includes(q) ||
      (item.shipment?.easyparcelOrderNo || "").toLowerCase().includes(q) ||
      (item.shipment?.courierName || item.orderCourierName).toLowerCase().includes(q)
    );
  });
}

function orderToBookableSnapshot(order: OrderRecord): BookableOrderSnapshot {
  const totalQty = order.items.reduce((sum, i) => sum + Math.max(1, i.quantity), 0);
  const firstNames = order.items
    .slice(0, 2)
    .map((i) => i.nameEn || i.nameMs)
    .filter(Boolean)
    .join(", ");

  return {
    orderNumber: order.orderNumber,
    paymentStatus: order.paymentStatus,
    status: order.status,
    subtotalSen: order.subtotalSen,
    shippingSen: order.shippingSen,
    totalSen: order.totalSen,
    shippingProvider: order.shippingProvider || "zone",
    shippingFulfilmentMode: order.shippingFulfilmentMode ?? null,
    easyparcelQuotationRef: order.easyparcelQuotationRef ?? null,
    easyparcelServiceId: order.easyparcelServiceId ?? null,
    easyparcelCourierId: order.easyparcelCourierId ?? null,
    courierName: order.courierName,
    estimatedDelivery: order.estimatedDelivery,
    shippingMethodName: order.shippingMethodName,
    parcelWeightKg: order.parcelWeightKg ?? null,
    parcelDimensionsCm: order.parcelDimensionsCm ?? null,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    shippingAddressLine1: order.shippingAddressLine1,
    shippingAddressLine2: order.shippingAddressLine2,
    shippingCity: order.shippingCity,
    shippingState: order.shippingState,
    shippingPostcode: order.shippingPostcode,
    totalItemQuantity: Math.max(1, totalQty),
    contentSummary: firstNames ? firstNames.slice(0, 95) : "Charms and DIY Accessories",
  };
}

function createNeonBookingRepo(neonUrl: string): BookingRepositoryAdapter {
  return {
    async claimBookingSlot(params) {
      const sql = await ensureNeonSchema(neonUrl);
      const nowIso = new Date().toISOString();
      const pickupJson = JSON.stringify(params.pickupInfo);

      let outcome: "claimed" | "already_booked" | "in_progress" = "claimed";

      await sql.transaction((txn) => [
        txn`SELECT pg_advisory_xact_lock(72819409)`,
        txn`
          INSERT INTO easyparcel_shipments (
            order_number, idempotency_key, easyparcel_env,
            fulfilment_mode, quotation_ref, dropoff_point_id, dropoff_point_name,
            courier_id, courier_name, service_id, service_name, service_detail,
            delivery_eta, pickup_date, pickup_info,
            weight_kg, volumetric_weight_kg, chargeable_weight_kg,
            width_cm, length_cm, height_cm,
            shipment_price_sen, shipment_status, retry_count, last_attempt_at,
            history, created_at, updated_at
          ) VALUES (
            ${params.orderNumber}, ${params.idempotencyKey}, ${params.env},
            ${params.fulfilmentMode}, ${params.quotationRef},
            ${params.dropoffPointId}, ${params.dropoffPointName},
            ${params.courierId}, ${params.courierName}, ${params.serviceId},
            ${params.serviceName}, ${params.serviceDetail},
            ${params.deliveryEta}, ${params.pickupDate}, ${pickupJson}::jsonb,
            ${params.weightKg}, ${params.volumetricWeightKg}, ${params.chargeableWeightKg},
            ${params.widthCm}, ${params.lengthCm}, ${params.heightCm},
            ${params.shipmentPriceSen}, 'booking_in_progress', 1, ${nowIso}::timestamptz,
            ${JSON.stringify([
              {
                at: nowIso,
                actor: params.actor,
                event: "booking_started",
                detail: `Initiated EasyParcel ${params.fulfilmentMode} booking (${params.courierName} / ${params.serviceId})`,
              },
            ])}::jsonb,
            ${nowIso}::timestamptz, ${nowIso}::timestamptz
          )
          ON CONFLICT (order_number) DO UPDATE SET
            easyparcel_env = CASE
              WHEN easyparcel_shipments.shipment_status IN ('booked', 'collected', 'in_transit', 'delivered')
                OR easyparcel_shipments.awb_number <> ''
              THEN easyparcel_shipments.easyparcel_env
              ELSE EXCLUDED.easyparcel_env
            END,
            fulfilment_mode = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL THEN EXCLUDED.fulfilment_mode
              ELSE easyparcel_shipments.fulfilment_mode
            END,
            dropoff_point_id = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL THEN EXCLUDED.dropoff_point_id
              ELSE easyparcel_shipments.dropoff_point_id
            END,
            dropoff_point_name = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL THEN EXCLUDED.dropoff_point_name
              ELSE easyparcel_shipments.dropoff_point_name
            END,
            courier_id = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL AND ${params.forceResetService}
              THEN EXCLUDED.courier_id
              WHEN easyparcel_shipments.courier_id = '' THEN EXCLUDED.courier_id
              ELSE easyparcel_shipments.courier_id
            END,
            courier_name = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL AND ${params.forceResetService}
              THEN EXCLUDED.courier_name
              WHEN easyparcel_shipments.courier_name = '' THEN EXCLUDED.courier_name
              ELSE easyparcel_shipments.courier_name
            END,
            service_id = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL AND ${params.forceResetService}
              THEN EXCLUDED.service_id
              WHEN easyparcel_shipments.service_id = '' THEN EXCLUDED.service_id
              ELSE easyparcel_shipments.service_id
            END,
            service_name = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL AND ${params.forceResetService}
              THEN EXCLUDED.service_name
              WHEN easyparcel_shipments.service_name = '' THEN EXCLUDED.service_name
              ELSE easyparcel_shipments.service_name
            END,
            service_detail = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL AND ${params.forceResetService}
              THEN EXCLUDED.service_detail
              WHEN easyparcel_shipments.service_detail = '' THEN EXCLUDED.service_detail
              ELSE easyparcel_shipments.service_detail
            END,
            delivery_eta = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL AND ${params.forceResetService}
              THEN EXCLUDED.delivery_eta
              WHEN easyparcel_shipments.delivery_eta = '' THEN EXCLUDED.delivery_eta
              ELSE easyparcel_shipments.delivery_eta
            END,
            pickup_date = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL THEN EXCLUDED.pickup_date
              ELSE easyparcel_shipments.pickup_date
            END,
            pickup_info = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL THEN EXCLUDED.pickup_info
              ELSE easyparcel_shipments.pickup_info
            END,
            shipment_price_sen = CASE
              WHEN easyparcel_shipments.easyparcel_order_no IS NULL AND ${params.forceResetService}
              THEN EXCLUDED.shipment_price_sen
              ELSE easyparcel_shipments.shipment_price_sen
            END,
            shipment_status = CASE
              WHEN easyparcel_shipments.shipment_status IN ('booked', 'collected', 'in_transit', 'delivered')
                OR easyparcel_shipments.awb_number <> ''
              THEN easyparcel_shipments.shipment_status
              WHEN easyparcel_shipments.shipment_status = 'booking_in_progress'
                AND easyparcel_shipments.last_attempt_at IS NOT NULL
                AND easyparcel_shipments.last_attempt_at > NOW() - INTERVAL '60 seconds'
              THEN 'booking_in_progress'
              ELSE 'booking_in_progress'
            END,
            retry_count = CASE
              WHEN easyparcel_shipments.shipment_status IN ('booked', 'collected', 'in_transit', 'delivered')
                OR easyparcel_shipments.awb_number <> ''
                OR (
                  easyparcel_shipments.shipment_status = 'booking_in_progress'
                  AND easyparcel_shipments.last_attempt_at IS NOT NULL
                  AND easyparcel_shipments.last_attempt_at > NOW() - INTERVAL '60 seconds'
                )
              THEN easyparcel_shipments.retry_count
              ELSE easyparcel_shipments.retry_count + 1
            END,
            last_attempt_at = CASE
              WHEN easyparcel_shipments.shipment_status IN ('booked', 'collected', 'in_transit', 'delivered')
                OR easyparcel_shipments.awb_number <> ''
                OR (
                  easyparcel_shipments.shipment_status = 'booking_in_progress'
                  AND easyparcel_shipments.last_attempt_at IS NOT NULL
                  AND easyparcel_shipments.last_attempt_at > NOW() - INTERVAL '60 seconds'
                )
              THEN easyparcel_shipments.last_attempt_at
              ELSE EXCLUDED.last_attempt_at
            END,
            updated_at = NOW()
        `,
      ]);

      const current = await getEasyParcelShipmentByOrderNumber(params.orderNumber);
      if (!current) {
        throw new Error("Failed to load EasyParcel shipment record after claim.");
      }

      if (
        current.awbNumber !== "" ||
        current.shipmentStatus === "booked" ||
        current.shipmentStatus === "collected" ||
        current.shipmentStatus === "in_transit" ||
        current.shipmentStatus === "delivered"
      ) {
        outcome = "already_booked";
      } else if (
        current.shipmentStatus === "booking_in_progress" &&
        current.lastAttemptAt &&
        current.lastAttemptAt !== nowIso &&
        Date.now() - Date.parse(current.lastAttemptAt) < IN_PROGRESS_STALE_MS
      ) {
        outcome = "in_progress";
      } else {
        outcome = "claimed";
      }

      return { outcome, shipment: current };
    },

    async markSubmitted(params) {
      const sql = await ensureNeonSchema(neonUrl);
      const existing = await getEasyParcelShipmentByOrderNumber(params.orderNumber);
      const nowIso = new Date().toISOString();
      const history = appendHistory(existing?.history ?? [], {
        at: nowIso,
        actor: params.actor,
        event: "order_submitted",
        detail: params.detail,
      });

      await sql`
        UPDATE easyparcel_shipments
        SET easyparcel_order_no = ${params.easyparcelOrderNo},
            parcel_number = COALESCE(${params.parcelNumber}, parcel_number),
            shipment_price_sen = COALESCE(${params.shipmentPriceSen}, shipment_price_sen),
            shipment_status = 'submitted',
            easyparcel_order_status = 'Submitted (Pending Credit Payment)',
            history = ${JSON.stringify(history)}::jsonb,
            updated_at = NOW()
        WHERE order_number = ${params.orderNumber}
      `;

      const updated = await getEasyParcelShipmentByOrderNumber(params.orderNumber);
      if (!updated) throw new Error("Shipment record missing after submit.");
      return updated;
    },

    async markBookedPaid(params) {
      const sql = await ensureNeonSchema(neonUrl);
      const existing = await getEasyParcelShipmentByOrderNumber(params.orderNumber);
      const nowIso = new Date().toISOString();
      const history = appendHistory(existing?.history ?? [], {
        at: nowIso,
        actor: params.actor,
        event: "booked_paid",
        detail: params.detail,
      });

      await sql.transaction((txn) => [
        txn`
          UPDATE easyparcel_shipments
          SET easyparcel_order_no = ${params.easyparcelOrderNo},
              parcel_number = COALESCE(${params.parcelNumber}, parcel_number),
              awb_number = ${params.awbNumber},
              awb_label_url = ${params.awbLabelUrl},
              tracking_url = ${params.trackingUrl},
              shipment_status = 'booked',
              easyparcel_order_status = 'Paid',
              booked_at = COALESCE(booked_at, NOW()),
              last_synced_at = NOW(),
              last_error_code = NULL,
              last_error_message = '',
              history = ${JSON.stringify(history)}::jsonb,
              updated_at = NOW()
          WHERE order_number = ${params.orderNumber}
        `,
        txn`
          UPDATE orders
          SET tracking_number = CASE WHEN ${params.awbNumber} <> '' THEN ${params.awbNumber} ELSE tracking_number END,
              courier_name = CASE WHEN ${params.courierName} <> '' THEN ${params.courierName} ELSE courier_name END,
              estimated_delivery = CASE WHEN ${params.estimatedDelivery} <> '' THEN ${params.estimatedDelivery} ELSE estimated_delivery END,
              status = CASE WHEN status = 'paid' THEN 'processing' ELSE status END,
              updated_at = NOW()
          WHERE order_number = ${params.orderNumber}
        `,
      ]);

      const updated = await getEasyParcelShipmentByOrderNumber(params.orderNumber);
      if (!updated) throw new Error("Shipment record missing after booking.");
      return updated;
    },

    async markFailed(params) {
      const sql = await ensureNeonSchema(neonUrl);
      const existing = await getEasyParcelShipmentByOrderNumber(params.orderNumber);
      const nowIso = new Date().toISOString();
      const history = appendHistory(existing?.history ?? [], {
        at: nowIso,
        actor: params.actor,
        event: "booking_failed",
        detail: `[${params.errorCode}] ${params.errorMessage}`,
      });

      await sql`
        UPDATE easyparcel_shipments
        SET shipment_status = 'failed',
            last_error_code = ${params.errorCode.slice(0, 80)},
            last_error_message = ${params.errorMessage.slice(0, 240)},
            history = ${JSON.stringify(history)}::jsonb,
            updated_at = NOW()
        WHERE order_number = ${params.orderNumber}
      `;

      const updated = await getEasyParcelShipmentByOrderNumber(params.orderNumber);
      if (!updated) throw new Error("Shipment record missing after failure update.");
      return updated;
    },
  };
}

export async function bookEasyParcelShipmentForPaidOrder(params: {
  orderNumber: string;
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
}): Promise<BookingWorkflowResult> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return {
      ok: false,
      code: "DB_UNAVAILABLE",
      error: "Neon PostgreSQL is required for EasyParcel shipment booking.",
      status: 503,
    };
  }

  const order = await getOrderByNumber(params.orderNumber);
  if (!order) {
    return {
      ok: false,
      code: "ORDER_NOT_FOUND",
      error: "Order not found.",
      status: 404,
    };
  }

  const lockKey = `bylianiesa:easyparcel:book:${order.orderNumber}`;
  const acquired = await acquireShortLock(lockKey, 25);
  if (!acquired) {
    return {
      ok: false,
      code: "BOOKING_IN_PROGRESS",
      error: "A shipment booking request for this order is already in progress.",
      status: 409,
    };
  }

  try {
    const authMode = await resolveEasyParcelActiveAuthMode();
    const settings = await getEasyParcelSettings();
    const repo = createNeonBookingRepo(neonUrl);
    const snapshot = orderToBookableSnapshot(order);

    if (authMode.mode === "legacy_api_key") {
      return await executeEasyParcelBookingWorkflow({
        order: snapshot,
        config: authMode.legacyConfig,
        settings,
        repo,
        actor: params.actor,
        overrideCourier: params.overrideCourier,
        collectDate: params.collectDate,
      });
    }

    if (authMode.mode !== "oauth") {
      return {
        ok: false,
        code:
          authMode.mode === "oauth_disconnected"
            ? "OAUTH_NOT_CONNECTED"
            : "EASYPARCEL_NOT_CONFIGURED",
        error:
          authMode.mode === "oauth_disconnected"
            ? "Connect your EasyParcel account via OAuth 2.0 in Admin before booking shipments."
            : "EasyParcel credentials are not configured on the server.",
        status: 503,
      };
    }

    // Strict Bayarcash server-side verification guard
    if (snapshot.paymentStatus !== "paid") {
      return {
        ok: false,
        code: "PAYMENT_NOT_VERIFIED",
        error: "Shipment cannot be booked before Bayarcash payment is verified as PAID.",
        status: 422,
      };
    }

    if (!isEasyParcelSenderConfiguredForBooking(settings)) {
      return {
        ok: false,
        code: "SENDER_SETTINGS_INCOMPLETE",
        error:
          "Complete sender contact name, phone, and address in Admin -> EasyParcel Shipping before booking.",
        status: 422,
      };
    }

    const receiverState =
      normalizeStateCode(snapshot.shippingState) ??
      resolveStateFromMalaysiaPostcode(snapshot.shippingPostcode);
    if (!receiverState || !/^\d{5}$/.test(snapshot.shippingPostcode.trim())) {
      return {
        ok: false,
        code: "INVALID_RECEIVER_ADDRESS",
        error: "Order destination postcode or Malaysian state is invalid.",
        status: 422,
      };
    }

    const serviceId = (
      params.overrideCourier?.serviceId ||
      snapshot.easyparcelServiceId ||
      ""
    ).trim();
    if (!serviceId) {
      return {
        ok: false,
        code: "MISSING_SERVICE_ID",
        error: "Select an EasyParcel courier service before booking this shipment.",
        status: 422,
      };
    }

    const fulfilmentMode = snapshot.shippingFulfilmentMode ?? settings.fulfilmentMode;
    const origin = resolveEffectiveOriginForSettings({
      ...settings,
      fulfilmentMode,
    });
    const courierId = (
      params.overrideCourier?.courierId ??
      snapshot.easyparcelCourierId ??
      ""
    ).trim();
    const courierName = (
      params.overrideCourier?.courierName ??
      snapshot.courierName ??
      ""
    ).trim();
    const serviceName = (
      params.overrideCourier?.serviceName ??
      snapshot.shippingMethodName ??
      ""
    ).trim();
    const serviceDetail = (
      params.overrideCourier?.serviceDetail ??
      fulfilmentMode
    ).trim();
    const deliveryEta = (
      params.overrideCourier?.deliveryEta ??
      snapshot.estimatedDelivery ??
      ""
    ).trim();
    const shipmentPriceSen =
      params.overrideCourier?.priceSen ?? snapshot.shippingSen;
    const collectDate =
      params.collectDate && /^\d{4}-\d{2}-\d{2}$/.test(params.collectDate)
        ? params.collectDate
        : resolveNextEasyParcelCollectDate();

    const savedDropoff =
      settings.preferredDropoffPoints[serviceId] ??
      (courierId ? settings.preferredDropoffPoints[courierId] : undefined);
    let dropoffPointId =
      fulfilmentMode === "dropoff"
        ? (params.overrideCourier?.dropoffPointId ?? savedDropoff?.pointId ?? null)
        : null;
    let dropoffPointName =
      fulfilmentMode === "dropoff"
        ? (params.overrideCourier?.dropoffPointName ?? savedDropoff?.pointName ?? "")
        : "";

    // Open API 2026-09 requires sender.point_code for Drop-off services
    if (fulfilmentMode === "dropoff" && !dropoffPointId && courierId) {
      const pointsRes = await fetchEasyParcelDropoffPointsForAdmin({
        courierId,
        settings,
      });
      if (pointsRes.ok && pointsRes.data.points[0]) {
        dropoffPointId = pointsRes.data.points[0].pointId;
        dropoffPointName = pointsRes.data.points[0].pointName;
      }
    }

    const fallbackParcel = calculateCartParcelProfile(
      [{ productId: "order-aggregate", quantity: Math.max(1, snapshot.totalItemQuantity) }],
      settings
    );
    const weightKg = snapshot.parcelWeightKg ?? fallbackParcel.chargeableWeightKg;
    const widthCm = snapshot.parcelDimensionsCm?.width ?? fallbackParcel.widthCm;
    const lengthCm = snapshot.parcelDimensionsCm?.length ?? fallbackParcel.lengthCm;
    const heightCm = snapshot.parcelDimensionsCm?.height ?? fallbackParcel.heightCm;
    const overrideServiceSuffix = params.overrideCourier?.serviceId
      ? `_${params.overrideCourier.serviceId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24)}`
      : "";
    const idempotencyKey = `ep_ship_${snapshot.orderNumber}${overrideServiceSuffix}`;

    const claim = await repo.claimBookingSlot({
      orderNumber: snapshot.orderNumber,
      idempotencyKey,
      env: authMode.env,
      fulfilmentMode,
      quotationRef: snapshot.easyparcelQuotationRef ?? null,
      dropoffPointId,
      dropoffPointName,
      courierId,
      courierName,
      serviceId,
      serviceName,
      serviceDetail,
      deliveryEta,
      pickupDate: collectDate,
      pickupInfo: {
        fulfilmentMode,
        senderCity: origin.city,
        senderState: origin.state,
        senderPostcode: origin.postcode,
        collectDate,
        serviceDetail,
        dropoffPointId,
        dropoffPointName,
      },
      weightKg,
      volumetricWeightKg: fallbackParcel.volumetricWeightKg,
      chargeableWeightKg: weightKg,
      widthCm,
      lengthCm,
      heightCm,
      shipmentPriceSen,
      actor: params.actor,
      forceResetService: Boolean(params.overrideCourier?.serviceId),
    });

    if (claim.outcome === "already_booked") {
      return { ok: true, reused: true, shipment: claim.shipment };
    }
    if (claim.outcome === "in_progress") {
      return {
        ok: false,
        code: "BOOKING_IN_PROGRESS",
        error: "Shipment booking is already running for this order. Please wait a moment.",
        status: 409,
        shipment: claim.shipment,
      };
    }

    const submitRes = await withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
      openApiSubmitOrder(
        accessToken,
        {
          reference: snapshot.orderNumber,
          serviceId,
          collectionDate: collectDate,
          weightKg,
          widthCm,
          lengthCm,
          heightCm,
          content: snapshot.contentSummary || settings.defaultContentDescription,
          valueSen: snapshot.subtotalSen,
          quantity: Math.max(1, snapshot.totalItemQuantity),
          senderName: settings.senderName,
          senderCompany: settings.senderCompany || "Bylianiesa",
          senderPhone: settings.senderPhone || settings.senderMobile,
          senderAddr1: settings.senderAddressLine1,
          senderAddr2: settings.senderAddressLine2,
          senderPostcode: origin.postcode,
          senderCity: origin.city,
          senderState: origin.state,
          senderPointCode: dropoffPointId,
          receiverName: snapshot.customerName,
          receiverPhone: snapshot.customerPhone,
          receiverEmail: snapshot.customerEmail,
          receiverAddr1: snapshot.shippingAddressLine1,
          receiverAddr2: snapshot.shippingAddressLine2,
          receiverPostcode: snapshot.shippingPostcode.trim(),
          receiverCity: snapshot.shippingCity,
          receiverState,
        },
        idempotencyKey,
        { apiBaseUrl }
      )
    );

    if (!submitRes.ok) {
      const failed = await repo.markFailed({
        orderNumber: snapshot.orderNumber,
        errorCode: submitRes.code,
        errorMessage: submitRes.error,
        actor: params.actor,
      });
      return {
        ok: false,
        code: submitRes.code,
        error: submitRes.error,
        status: submitRes.status,
        shipment: failed,
      };
    }

    let awbNumber = submitRes.data.awbNumber;
    let awbLabelUrl = submitRes.data.awbLabelUrl;
    let trackingUrl = submitRes.data.trackingUrl;

    // Open API may generate AWB asynchronously right after submit; check details once if empty
    if (!awbNumber && submitRes.data.shipmentNumber) {
      const detailsRes = await withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
        openApiGetShipmentDetails(accessToken, submitRes.data.shipmentNumber, {
          apiBaseUrl,
        })
      );
      if (detailsRes.ok) {
        if (detailsRes.data.awbNumber) awbNumber = detailsRes.data.awbNumber;
        if (detailsRes.data.awbLabelUrl) awbLabelUrl = detailsRes.data.awbLabelUrl;
        if (detailsRes.data.trackingUrl) trackingUrl = detailsRes.data.trackingUrl;
      }
    }

    const booked = await repo.markBookedPaid({
      orderNumber: snapshot.orderNumber,
      easyparcelOrderNo: submitRes.data.orderNumber,
      parcelNumber: submitRes.data.shipmentNumber,
      awbNumber,
      awbLabelUrl,
      trackingUrl,
      courierName: submitRes.data.courierName || courierName,
      estimatedDelivery: deliveryEta,
      actor: params.actor,
      detail: `Open API booked & paid (${submitRes.data.shipmentNumber}${awbNumber ? `, AWB ${awbNumber}` : ", AWB pending sync"}).`,
    });

    return { ok: true, reused: false, shipment: booked };
  } finally {
    await releaseShortLock(lockKey);
  }
}

export async function maybeAutoBookEasyParcelForPaidOrder(
  order: OrderRecord
): Promise<void> {
  if (order.paymentStatus !== "paid") return;
  if (order.shippingProvider !== "easyparcel" || !order.easyparcelServiceId) return;

  const ready = await isEasyParcelProviderReady();
  if (!ready) return;

  const settings = await getEasyParcelSettings();
  if (!settings.enabled || !settings.autoBookOnPaid) return;
  if (!isEasyParcelSenderConfiguredForBooking(settings)) return;

  await bookEasyParcelShipmentForPaidOrder({
    orderNumber: order.orderNumber,
    actor: "bayarcash-auto-book",
  });
}

export async function syncEasyParcelShipmentStatus(
  orderNumber: string,
  actor = "admin"
): Promise<
  | { ok: true; shipment: EasyParcelShipmentRecord }
  | { ok: false; status: number; code: string; error: string }
> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return {
      ok: false,
      status: 503,
      code: "DB_UNAVAILABLE",
      error: "Database unavailable.",
    };
  }

  const shipment = await getEasyParcelShipmentByOrderNumber(orderNumber);
  if (!shipment) {
    return {
      ok: false,
      status: 404,
      code: "SHIPMENT_NOT_FOUND",
      error: "No EasyParcel shipment record exists for this order yet.",
    };
  }

  const authMode = await resolveEasyParcelActiveAuthMode();
  if (authMode.mode !== "oauth" && authMode.mode !== "legacy_api_key") {
    return {
      ok: false,
      status: 503,
      code:
        authMode.mode === "oauth_disconnected"
          ? "OAUTH_NOT_CONNECTED"
          : "EASYPARCEL_NOT_CONFIGURED",
      error:
        authMode.mode === "oauth_disconnected"
          ? "EasyParcel OAuth account is not connected yet."
          : "EasyParcel credentials are not configured on the server.",
    };
  }

  if (shipment.easyparcelEnv !== authMode.env) {
    return {
      ok: false,
      status: 409,
      code: "EASYPARCEL_ENV_MISMATCH",
      error: `Shipment ${orderNumber} was booked in ${shipment.easyparcelEnv === "live" ? "Live" : "Sandbox/Demo"}, but the currently connected EasyParcel account is ${authMode.env === "live" ? "Live" : "Sandbox/Demo"}.`,
    };
  }

  let nextOrderStatus = shipment.easyparcelOrderStatus;
  let nextParcelStatus = shipment.easyparcelParcelStatus;
  let nextAwb = shipment.awbNumber;
  let nextParcelNo = shipment.parcelNumber;
  let nextLabelUrl = shipment.awbLabelUrl;
  let nextTrackingUrl = shipment.trackingUrl;
  let nextEvents = shipment.trackingEvents;
  let latestTrackStatus = "";
  let openApiNormalizedStatus: EasyParcelShipmentStatus | null = null;
  let trackingUnavailableError: string | null = null;

  if (authMode.mode === "oauth") {
    if (shipment.parcelNumber) {
      const detailRes = await withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
        openApiGetShipmentDetails(accessToken, shipment.parcelNumber!, { apiBaseUrl })
      );
      if (detailRes.ok) {
        nextParcelStatus = detailRes.data.shipmentStatus || nextParcelStatus;
        openApiNormalizedStatus = detailRes.data.normalizedStatus;
        if (detailRes.data.awbNumber) nextAwb = detailRes.data.awbNumber;
        if (detailRes.data.awbLabelUrl) nextLabelUrl = detailRes.data.awbLabelUrl;
        if (detailRes.data.trackingUrl) nextTrackingUrl = detailRes.data.trackingUrl;
      } else if (!nextAwb) {
        return {
          ok: false,
          status: detailRes.status,
          code: detailRes.code,
          error: detailRes.error,
        };
      }
    }

    if (nextAwb) {
      const trackRes = await withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
        openApiGetTrackingStatus(accessToken, [nextAwb], { apiBaseUrl })
      );
      if (trackRes.ok && trackRes.data.results[0]) {
        const t = trackRes.data.results[0];
        latestTrackStatus = t.latestStatus;
        openApiNormalizedStatus = t.normalizedStatus;
        if (t.events.length > 0) {
          nextEvents = t.events;
        }
      } else if (!trackRes.ok) {
        trackingUnavailableError = trackRes.error;
      }
    }
  } else {
    const config = authMode.legacyConfig;
    if (shipment.easyparcelOrderNo) {
      const [orderRes, parcelRes] = await Promise.all([
        getEasyParcelOrderStatus(config, [shipment.easyparcelOrderNo]),
        getEasyParcelParcelStatus(config, [shipment.easyparcelOrderNo]),
      ]);

      if (orderRes.ok && orderRes.data.items[0]) {
        nextOrderStatus = orderRes.data.items[0].orderStatus || nextOrderStatus;
      }
      if (parcelRes.ok && parcelRes.data.items[0]) {
        const p = parcelRes.data.items[0];
        nextParcelStatus = p.shipStatus || nextParcelStatus;
        if (p.awb) nextAwb = p.awb;
        if (p.parcelNumber) nextParcelNo = p.parcelNumber;
        if (p.awbLabelUrl) nextLabelUrl = p.awbLabelUrl;
        if (p.trackingUrl) nextTrackingUrl = p.trackingUrl;
      }
      if (!orderRes.ok && !parcelRes.ok && !nextAwb) {
        return {
          ok: false,
          status: orderRes.status,
          code: "TRACKING_SERVICE_UNAVAILABLE",
          error: orderRes.error || "EasyParcel status service is currently unavailable.",
        };
      }
    }

    if (nextAwb) {
      const trackRes = await getEasyParcelTracking(config, [nextAwb]);
      if (trackRes.ok && trackRes.data.items[0]) {
        const t = trackRes.data.items[0];
        latestTrackStatus = t.latestStatus;
        if (t.events.length > 0) {
          nextEvents = t.events;
        }
      } else if (!trackRes.ok) {
        trackingUnavailableError = trackRes.error;
      }
    }
  }

  if (trackingUnavailableError && !shipment.easyparcelOrderNo && !shipment.parcelNumber) {
    return {
      ok: false,
      status: 502,
      code: "TRACKING_SERVICE_UNAVAILABLE",
      error: trackingUnavailableError,
    };
  }

  const normalizedStatus =
    openApiNormalizedStatus ??
    normalizeEasyParcelShipmentStatus({
      orderStatus: nextOrderStatus,
      parcelStatus: nextParcelStatus,
      latestTrackingStatus: latestTrackStatus,
      hasAwb: Boolean(nextAwb),
      hasOrderNo: Boolean(shipment.easyparcelOrderNo),
    });

  const nowIso = new Date().toISOString();
  const history = appendHistory(shipment.history, {
    at: nowIso,
    actor,
    event: "status_synced",
    detail: `Status: ${normalizedStatus} (order: ${nextOrderStatus || "-"}, parcel: ${nextParcelStatus || "-"})`,
  });

  const sql = await ensureNeonSchema(neonUrl);
  const advanceToShipped =
    normalizedStatus === "collected" || normalizedStatus === "in_transit";
  const advanceToCompleted = normalizedStatus === "delivered";

  await sql.transaction((txn) => [
    txn`
      UPDATE easyparcel_shipments
      SET parcel_number = COALESCE(${nextParcelNo}, parcel_number),
          awb_number = ${nextAwb},
          awb_label_url = ${nextLabelUrl},
          tracking_url = ${nextTrackingUrl},
          shipment_status = ${normalizedStatus},
          easyparcel_order_status = ${nextOrderStatus},
          easyparcel_parcel_status = ${nextParcelStatus},
          tracking_events = ${JSON.stringify(nextEvents)}::jsonb,
          history = ${JSON.stringify(history)}::jsonb,
          last_synced_at = NOW(),
          updated_at = NOW()
      WHERE order_number = ${orderNumber}
    `,
    txn`
      UPDATE orders
      SET tracking_number = CASE WHEN ${nextAwb} <> '' THEN ${nextAwb} ELSE tracking_number END,
          status = CASE
            WHEN ${advanceToCompleted} AND payment_status = 'paid' AND status NOT IN ('cancelled', 'refunded') THEN 'completed'
            WHEN ${advanceToShipped} AND payment_status = 'paid' AND status IN ('paid', 'processing') THEN 'shipped'
            ELSE status
          END,
          shipped_at = CASE
            WHEN (${advanceToShipped} OR ${advanceToCompleted}) AND shipped_at IS NULL THEN NOW()
            ELSE shipped_at
          END,
          updated_at = NOW()
      WHERE order_number = ${orderNumber}
    `,
  ]);

  const updated = await getEasyParcelShipmentByOrderNumber(orderNumber);
  if (!updated) {
    return {
      ok: false,
      status: 500,
      code: "SYNC_LOAD_FAILED",
      error: "Failed to reload shipment after sync.",
    };
  }
  return { ok: true, shipment: updated };
}

export async function cancelEasyParcelShipment(
  orderNumber: string,
  actor: string,
  remark = "Cancelled by merchant admin"
): Promise<
  | { ok: true; shipment: EasyParcelShipmentRecord; message: string }
  | { ok: false; status: number; code: string; error: string }
> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return {
      ok: false,
      status: 503,
      code: "DB_UNAVAILABLE",
      error: "Database unavailable.",
    };
  }

  const shipment = await getEasyParcelShipmentByOrderNumber(orderNumber);
  if (!shipment) {
    return {
      ok: false,
      status: 404,
      code: "SHIPMENT_NOT_FOUND",
      error: "No EasyParcel shipment record exists for this order.",
    };
  }

  if (!shipment.easyparcelOrderNo && !shipment.parcelNumber) {
    const sql = await ensureNeonSchema(neonUrl);
    const nowIso = new Date().toISOString();
    const history = appendHistory(shipment.history, {
      at: nowIso,
      actor,
      event: "local_cancelled",
      detail: "Cancelled unsubmitted local shipment draft.",
    });
    await sql`
      UPDATE easyparcel_shipments
      SET shipment_status = 'cancelled',
          history = ${JSON.stringify(history)}::jsonb,
          updated_at = NOW()
      WHERE order_number = ${orderNumber}
    `;
    const updated = (await getEasyParcelShipmentByOrderNumber(orderNumber))!;
    return {
      ok: true,
      shipment: updated,
      message: "Local unsubmitted shipment draft marked as cancelled.",
    };
  }

  const authMode = await resolveEasyParcelActiveAuthMode();
  if (
    (authMode.mode === "oauth" || authMode.mode === "legacy_api_key") &&
    shipment.easyparcelEnv !== authMode.env
  ) {
    return {
      ok: false,
      status: 409,
      code: "EASYPARCEL_ENV_MISMATCH",
      error: `Cannot cancel ${shipment.easyparcelEnv === "live" ? "Live" : "Sandbox/Demo"} shipment ${orderNumber} while connected to ${authMode.env === "live" ? "Live" : "Sandbox/Demo"}.`,
    };
  }
  if (authMode.mode === "oauth" && shipment.parcelNumber) {
    const cancelRes = await withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
      openApiCancelShipment(accessToken, shipment.parcelNumber!, remark, {
        apiBaseUrl,
      })
    );
    if (!cancelRes.ok) {
      return {
        ok: false,
        status: cancelRes.status,
        code: cancelRes.code,
        error: cancelRes.error,
      };
    }

    const sql = await ensureNeonSchema(neonUrl);
    const nowIso = new Date().toISOString();
    const history = appendHistory(shipment.history, {
      at: nowIso,
      actor,
      event: "remote_cancelled",
      detail: `EasyParcel Open API cancelled ${shipment.parcelNumber}: ${cancelRes.data.message}`,
    });
    await sql`
      UPDATE easyparcel_shipments
      SET shipment_status = 'cancelled',
          easyparcel_parcel_status = 'Cancel',
          history = ${JSON.stringify(history)}::jsonb,
          last_synced_at = NOW(),
          updated_at = NOW()
      WHERE order_number = ${orderNumber}
    `;
    await sql`
      UPDATE orders
      SET tracking_number = '',
          updated_at = NOW()
      WHERE order_number = ${orderNumber}
        AND tracking_number = ${shipment.awbNumber}
    `;
    const updated = (await getEasyParcelShipmentByOrderNumber(orderNumber))!;
    return {
      ok: true,
      shipment: updated,
      message: `Shipment ${shipment.parcelNumber} cancelled via EasyParcel Open API and credit wallet refunded.`,
    };
  }

  const synced = await syncEasyParcelShipmentStatus(orderNumber, actor);
  if (synced.ok && synced.shipment.shipmentStatus === "cancelled") {
    return {
      ok: true,
      shipment: synced.shipment,
      message: "Shipment cancellation confirmed from EasyParcel.",
    };
  }

  return {
    ok: false,
    status: 422,
    code: "REMOTE_CANCEL_UNSUPPORTED",
    error:
      "Programmatic cancellation requires an active EasyParcel Open API OAuth 2.0 connection with a shipment number (ES-...). Otherwise cancel in EasyParcel Dashboard and click Sync Status.",
  };
}

export async function getCustomerSafeShipmentTracking(
  orderNumber: string,
  options?: { allowLiveRefresh?: boolean }
): Promise<CustomerSafeShipmentTracking | null> {
  const shipment = await getEasyParcelShipmentByOrderNumber(orderNumber);
  if (!shipment) return null;

  const shouldRefresh =
    options?.allowLiveRefresh &&
    shipment.awbNumber !== "" &&
    shipment.shipmentStatus !== "delivered" &&
    shipment.shipmentStatus !== "cancelled" &&
    (!shipment.lastSyncedAt ||
      Date.now() - Date.parse(shipment.lastSyncedAt) > CUSTOMER_TRACK_SYNC_INTERVAL_MS);

  if (shouldRefresh) {
    const authMode = await resolveEasyParcelActiveAuthMode();
    if (authMode.mode === "oauth" && shipment.easyparcelEnv === authMode.env) {
      try {
        const trackRes = await withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
          openApiGetTrackingStatus(accessToken, [shipment.awbNumber], {
            apiBaseUrl,
            timeoutMs: 5000,
          })
        );
        if (trackRes.ok && trackRes.data.results[0]) {
          const t = trackRes.data.results[0];
          const neonUrl = getNeonConnectionString();
          if (neonUrl) {
            const sql = await ensureNeonSchema(neonUrl);
            await sql`
              UPDATE easyparcel_shipments
              SET shipment_status = ${t.normalizedStatus},
                  tracking_events = ${JSON.stringify(
                    t.events.length > 0 ? t.events : shipment.trackingEvents
                  )}::jsonb,
                  last_synced_at = NOW(),
                  updated_at = NOW()
              WHERE order_number = ${orderNumber}
            `;
            const refreshed = await getEasyParcelShipmentByOrderNumber(orderNumber);
            if (refreshed) return toCustomerSafeShipmentTracking(refreshed);
          }
        }
      } catch {
        // Non-fatal: serve last synced tracking snapshot cleanly.
      }
    } else if (
      authMode.mode === "legacy_api_key" &&
      shipment.easyparcelEnv === authMode.env
    ) {
      try {
        const trackRes = await getEasyParcelTracking(
          authMode.legacyConfig,
          [shipment.awbNumber],
          { timeoutMs: 5000 }
        );
        if (trackRes.ok && trackRes.data.items[0]) {
          const t = trackRes.data.items[0];
          const normalized = normalizeEasyParcelShipmentStatus({
            orderStatus: shipment.easyparcelOrderStatus,
            parcelStatus: shipment.easyparcelParcelStatus,
            latestTrackingStatus: t.latestStatus,
            hasAwb: true,
            hasOrderNo: Boolean(shipment.easyparcelOrderNo),
          });
          const neonUrl = getNeonConnectionString();
          if (neonUrl) {
            const sql = await ensureNeonSchema(neonUrl);
            await sql`
              UPDATE easyparcel_shipments
              SET shipment_status = ${normalized},
                  tracking_events = ${JSON.stringify(
                    t.events.length > 0 ? t.events : shipment.trackingEvents
                  )}::jsonb,
                  last_synced_at = NOW(),
                  updated_at = NOW()
              WHERE order_number = ${orderNumber}
            `;
            const refreshed = await getEasyParcelShipmentByOrderNumber(orderNumber);
            if (refreshed) return toCustomerSafeShipmentTracking(refreshed);
          }
        }
      } catch {
        // Non-fatal: serve last synced tracking snapshot cleanly.
      }
    }
  }

  return toCustomerSafeShipmentTracking(shipment);
}
