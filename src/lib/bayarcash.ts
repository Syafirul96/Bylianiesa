import crypto from "node:crypto";
import {
  APPROVED_BAYARCASH_CHANNELS,
  APPROVED_BAYARCASH_CHANNEL_IDS,
  filterApprovedBayarcashChannels,
  isApprovedBayarcashChannelId,
  type ApprovedBayarcashChannelId,
  type BayarcashChannelInfo,
} from "./bayarcashChannels.ts";
import { formatSenToDecimalInput, parseMyrStringToSen } from "./productEngine.ts";
import {
  fetchWithTimeout,
  getCircuitBreakerSnapshot,
  getServiceBreaker,
  isTransientHttpStatus,
  retryWithBackoff,
  type CircuitBreakerSnapshot,
} from "./resilientClient.ts";

export {
  APPROVED_BAYARCASH_CHANNELS,
  APPROVED_BAYARCASH_CHANNEL_IDS,
  filterApprovedBayarcashChannels,
  isApprovedBayarcashChannelId,
  type ApprovedBayarcashChannelId,
  type BayarcashChannelInfo,
};

export interface BayarcashServerConfig {
  configured: boolean;
  sandbox: boolean;
  apiBaseUrl: string;
  apiToken: string;
  apiSecretKey: string;
  portalKey: string;
  envEnabledChannels: ApprovedBayarcashChannelId[] | null;
}

function cleanSecretEnv(raw: string | undefined): string {
  return (raw || "").trim().replace(/^["']+|["']+$/g, "").replace(/[\r\n]+/g, "");
}

export function getBayarcashServerConfig(): BayarcashServerConfig {
  const apiToken = cleanSecretEnv(process.env.BAYARCASH_API_TOKEN);
  const apiSecretKey = cleanSecretEnv(process.env.BAYARCASH_API_SECRET_KEY);
  const portalKey = cleanSecretEnv(process.env.BAYARCASH_PORTAL_KEY);
  const sandbox = cleanSecretEnv(process.env.BAYARCASH_SANDBOX).toLowerCase() === "true";

  const apiBaseUrl = sandbox
    ? "https://api.console.bayarcash-sandbox.com/v3"
    : "https://api.console.bayar.cash/v3";

  const rawChannels = cleanSecretEnv(process.env.BAYARCASH_ENABLED_CHANNELS);
  let envEnabledChannels: ApprovedBayarcashChannelId[] | null = null;
  if (rawChannels) {
    const parsed = rawChannels
      .split(",")
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n): n is ApprovedBayarcashChannelId =>
        isApprovedBayarcashChannelId(n)
      );
    envEnabledChannels = Array.from(new Set(parsed));
  }

  return {
    configured: Boolean(apiToken && apiSecretKey && portalKey),
    sandbox,
    apiBaseUrl,
    apiToken,
    apiSecretKey,
    portalKey,
    envEnabledChannels,
  };
}

/**
 * Generates an HMAC-SHA256 checksum using Bayarcash API v3's canonical rule:
 * 1. Extract the required fields (missing values treated as empty string "")
 * 2. Sort field names alphabetically (ASCII A-Z)
 * 3. Join their string values with pipe '|'
 * 4. Compute lowercase hex HMAC-SHA256 with API Secret Key
 */
export function computeBayarcashChecksum(
  apiSecretKey: string,
  payload: Record<string, unknown>,
  fields: readonly string[]
): string {
  const sortedKeys = [...fields].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const joined = sortedKeys
    .map((key) => {
      const val = payload[key];
      if (val === null || val === undefined) return "";
      if (Array.isArray(val)) return val.join(",");
      return String(val);
    })
    .join("|");

  return crypto
    .createHmac("sha256", apiSecretKey)
    .update(joined, "utf8")
    .digest("hex");
}

function timingSafeHexEquals(expectedHex: string, providedHex: string): boolean {
  const a = expectedHex.trim().toLowerCase();
  const b = providedHex.trim().toLowerCase();
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}

export const PAYMENT_INTENT_CHECKSUM_FIELDS = [
  "payment_channel",
  "order_number",
  "amount",
  "payer_name",
  "payer_email",
] as const;

export const TRANSACTION_CALLBACK_CHECKSUM_FIELDS = [
  "record_type",
  "transaction_id",
  "exchange_reference_number",
  "exchange_transaction_id",
  "order_number",
  "currency",
  "amount",
  "payer_name",
  "payer_email",
  "payer_bank_name",
  "status",
  "status_description",
  "datetime",
] as const;

export const PRE_TRANSACTION_CALLBACK_CHECKSUM_FIELDS = [
  "record_type",
  "exchange_reference_number",
  "order_number",
] as const;

export const RETURN_URL_CHECKSUM_FIELDS = [
  "transaction_id",
  "exchange_reference_number",
  "exchange_transaction_id",
  "order_number",
  "currency",
  "amount",
  "payer_bank_name",
  "status",
  "status_description",
] as const;

export function createPaymentIntentChecksum(
  apiSecretKey: string,
  data: {
    payment_channel: ApprovedBayarcashChannelId | number;
    order_number: string;
    amount: string;
    payer_name: string;
    payer_email: string;
  }
): string {
  return computeBayarcashChecksum(
    apiSecretKey,
    data,
    PAYMENT_INTENT_CHECKSUM_FIELDS
  );
}

export function verifyTransactionCallbackChecksum(
  apiSecretKey: string,
  payload: Record<string, unknown>
): boolean {
  const provided = typeof payload.checksum === "string" ? payload.checksum : "";
  if (!apiSecretKey || !provided) return false;
  const expected = computeBayarcashChecksum(
    apiSecretKey,
    payload,
    TRANSACTION_CALLBACK_CHECKSUM_FIELDS
  );
  return timingSafeHexEquals(expected, provided);
}

export function verifyPreTransactionCallbackChecksum(
  apiSecretKey: string,
  payload: Record<string, unknown>
): boolean {
  const provided = typeof payload.checksum === "string" ? payload.checksum : "";
  if (!apiSecretKey || !provided) return false;
  const expected = computeBayarcashChecksum(
    apiSecretKey,
    payload,
    PRE_TRANSACTION_CALLBACK_CHECKSUM_FIELDS
  );
  return timingSafeHexEquals(expected, provided);
}

export function verifyReturnUrlChecksum(
  apiSecretKey: string,
  payload: Record<string, unknown>
): boolean {
  const provided = typeof payload.checksum === "string" ? payload.checksum : "";
  if (!apiSecretKey || !provided) return false;
  const expected = computeBayarcashChecksum(
    apiSecretKey,
    payload,
    RETURN_URL_CHECKSUM_FIELDS
  );
  return timingSafeHexEquals(expected, provided);
}

export type MappedOrderPaymentStatus =
  | "pending"
  | "paid"
  | "failed"
  | "cancelled"
  | "abandoned"
  | "expired";

export const DEFAULT_PAYMENT_EXPIRY_MINUTES = 30;

export function isValidBayarcashCurrency(rawCurrency: unknown): boolean {
  if (typeof rawCurrency !== "string") return false;
  return rawCurrency.trim().toUpperCase() === "MYR";
}

export function isOrderPaymentExpired(
  paymentExpiresAtIso: string | null | undefined,
  paymentStatus: string,
  nowMs: number = Date.now()
): boolean {
  if (paymentStatus === "paid" || paymentStatus === "failed" || paymentStatus === "cancelled") {
    return false;
  }
  if (!paymentExpiresAtIso) return false;
  const expiryMs = Date.parse(paymentExpiresAtIso);
  if (Number.isNaN(expiryMs)) return false;
  return nowMs > expiryMs;
}

/**
 * Bayarcash Transaction Status Codes:
 * 0 = New, 1 = Pending, 2 = Unsuccessful, 3 = Successful (ONLY status allowed to mark PAID),
 * 4 = Cancelled, 5 = Abandoned.
 */
export function mapBayarcashStatusCode(code: number): MappedOrderPaymentStatus {
  switch (code) {
    case 3:
      return "paid";
    case 2:
      return "failed";
    case 4:
      return "cancelled";
    case 5:
      return "abandoned";
    case 0:
    case 1:
    default:
      return "pending";
  }
}

export function isBayarcashTransactionSuccessful(statusCode: number): boolean {
  return statusCode === 3;
}

export function parseBayarcashAmountToSen(rawAmount: unknown): number | null {
  if (typeof rawAmount === "number" && Number.isFinite(rawAmount)) {
    const asText = rawAmount.toFixed(2);
    const parsed = parseMyrStringToSen(asText, { allowZero: true });
    return parsed.ok ? parsed.value : null;
  }
  if (typeof rawAmount === "string" && rawAmount.trim() !== "") {
    const parsed = parseMyrStringToSen(rawAmount, { allowZero: true });
    return parsed.ok ? parsed.value : null;
  }
  return null;
}

/**
 * Fetches merchant portal enabled channels from Bayarcash `/v3/portals` and intersects
 * strictly with the 3 merchant-approved channels (1, 5, 6).
 */
export async function fetchMerchantPortalEnabledChannels(
  config: BayarcashServerConfig
): Promise<ApprovedBayarcashChannelId[] | null> {
  if (!config.configured) return null;
  const breaker = getServiceBreaker("bayarcash");
  if (!breaker.canRequest()) return null;

  try {
    const res = await retryWithBackoff(
      () =>
        fetchWithTimeout(
          `${config.apiBaseUrl}/portals`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${config.apiToken}`,
              Accept: "application/json",
            },
            cache: "no-store",
          },
          5_000
        ),
      {
        maxAttempts: 2,
        baseDelayMs: 200,
        shouldRetryResult: (r) => isTransientHttpStatus(r.status),
      }
    );
    if (!res.ok) {
      if (isTransientHttpStatus(res.status)) {
        breaker.recordFailure(`Bayarcash /portals HTTP ${res.status}`);
      }
      return null;
    }
    breaker.recordSuccess();
    const body = (await res.json()) as {
      data?: Array<{
        portal_key?: string;
        payment_channels?: Array<{ id?: number; status?: number | boolean }>;
      }>;
    };
    const portals = Array.isArray(body?.data) ? body.data : [];
    const matched = portals.find((p) => p.portal_key === config.portalKey);
    if (!matched || !Array.isArray(matched.payment_channels)) {
      return null;
    }

    const activeIds: ApprovedBayarcashChannelId[] = [];
    for (const ch of matched.payment_channels) {
      const enabled = ch.status === undefined || ch.status === 1 || ch.status === true;
      if (enabled && isApprovedBayarcashChannelId(ch.id)) {
        activeIds.push(ch.id);
      }
    }
    return Array.from(new Set(activeIds));
  } catch (err) {
    breaker.recordFailure(err);
    return null;
  }
}

export async function probeBayarcashHealth(
  config: BayarcashServerConfig,
  timeoutMs = 4_500
): Promise<{
  configured: boolean;
  connected: boolean;
  portalMatched: boolean;
  enabledChannels: ApprovedBayarcashChannelId[];
  latencyMs?: number;
  httpStatus?: number;
  error?: string;
  circuit: CircuitBreakerSnapshot;
}> {
  if (!config.configured) {
    return {
      configured: false,
      connected: false,
      portalMatched: false,
      enabledChannels: [],
      circuit: getCircuitBreakerSnapshot("bayarcash"),
    };
  }

  const breaker = getServiceBreaker("bayarcash");
  const startedAt = Date.now();
  try {
    const res = await fetchWithTimeout(
      `${config.apiBaseUrl}/portals`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${config.apiToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
      },
      timeoutMs
    );
    const latencyMs = Date.now() - startedAt;

    if (!res.ok) {
      const errMsg =
        res.status === 401 || res.status === 403
          ? `Bayarcash authentication rejected (HTTP ${res.status}). Verify BAYARCASH_API_TOKEN.`
          : `Bayarcash API responded with HTTP ${res.status}.`;
      breaker.recordFailure(errMsg);
      return {
        configured: true,
        connected: false,
        portalMatched: false,
        enabledChannels: [],
        latencyMs,
        httpStatus: res.status,
        error: errMsg,
        circuit: getCircuitBreakerSnapshot("bayarcash"),
      };
    }

    breaker.recordSuccess();
    const body = (await res.json().catch(() => ({}))) as {
      data?: Array<{
        portal_key?: string;
        payment_channels?: Array<{ id?: number; status?: number | boolean }>;
      }>;
    };
    const portals = Array.isArray(body?.data) ? body.data : [];
    const matched = portals.find((p) => p.portal_key === config.portalKey);
    const activeIds: ApprovedBayarcashChannelId[] = [];
    if (matched && Array.isArray(matched.payment_channels)) {
      for (const ch of matched.payment_channels) {
        const enabled = ch.status === undefined || ch.status === 1 || ch.status === true;
        if (enabled && isApprovedBayarcashChannelId(ch.id)) {
          activeIds.push(ch.id);
        }
      }
    }
    return {
      configured: true,
      connected: true,
      portalMatched: Boolean(matched),
      enabledChannels: Array.from(new Set(activeIds)),
      latencyMs,
      httpStatus: res.status,
      error: matched
        ? undefined
        : "Connected to Bayarcash API, but BAYARCASH_PORTAL_KEY did not match any returned portal.",
      circuit: getCircuitBreakerSnapshot("bayarcash"),
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const errMsg =
      err instanceof Error && err.name === "AbortError"
        ? `Bayarcash probe timed out after ${timeoutMs}ms.`
        : "Unable to reach Bayarcash API endpoint.";
    breaker.recordFailure(errMsg);
    return {
      configured: true,
      connected: false,
      portalMatched: false,
      enabledChannels: [],
      latencyMs,
      error: errMsg,
      circuit: getCircuitBreakerSnapshot("bayarcash"),
    };
  }
}

export interface CreateBayarcashIntentInput {
  orderNumber: string;
  amountSen: number;
  paymentChannel: ApprovedBayarcashChannelId;
  payerName: string;
  payerEmail: string;
  payerPhone: string;
  returnUrl: string;
  callbackUrl: string;
}

export async function createBayarcashPaymentIntent(
  config: BayarcashServerConfig,
  input: CreateBayarcashIntentInput
): Promise<
  | { ok: true; paymentIntentId: string; paymentUrl: string }
  | { ok: false; error: string; status: number }
> {
  if (!config.configured) {
    return {
      ok: false,
      error: "Bayarcash payment gateway is not configured on the server yet.",
      status: 503,
    };
  }

  const amountStr = formatSenToDecimalInput(input.amountSen);
  const checksum = createPaymentIntentChecksum(config.apiSecretKey, {
    payment_channel: input.paymentChannel,
    order_number: input.orderNumber,
    amount: amountStr,
    payer_name: input.payerName,
    payer_email: input.payerEmail,
  });

  const requestBody: Record<string, unknown> = {
    portal_key: config.portalKey,
    payment_channel: input.paymentChannel,
    order_number: input.orderNumber,
    amount: amountStr,
    payer_name: input.payerName,
    payer_email: input.payerEmail,
    payer_telephone_number: input.payerPhone,
    return_url: input.returnUrl,
    callback_url: input.callbackUrl,
    checksum,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${config.apiBaseUrl}/payment-intents`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
      cache: "no-store",
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      url?: string;
      payment_intent_id?: string;
      message?: string;
    };

    if (!res.ok || typeof data.url !== "string" || !data.url.startsWith("https://")) {
      return {
        ok: false,
        error:
          "Bayarcash rejected the payment request. Please verify your details or try another enabled channel.",
        status: res.status >= 400 && res.status < 500 ? 422 : 502,
      };
    }

    return {
      ok: true,
      paymentIntentId: String(data.id || data.payment_intent_id || input.orderNumber),
      paymentUrl: data.url,
    };
  } catch {
    return {
      ok: false,
      error: "Unable to reach Bayarcash payment gateway. Please try again shortly.",
      status: 502,
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface VerifiedBayarcashApiTransaction {
  transactionId: string;
  merchantReference: string;
  orderNumber: string;
  currency: string;
  amountSen: number;
  statusCode: number;
  statusDescription: string;
  paymentChannel: number | null;
  raw: Record<string, unknown>;
}

/**
 * Independently verifies a transaction directly against Bayarcash GET /v3/transactions/{id}.
 */
export async function fetchBayarcashTransactionFromApi(
  config: BayarcashServerConfig,
  transactionId: string
): Promise<VerifiedBayarcashApiTransaction | null> {
  if (!config.configured || !transactionId.trim()) return null;
  if (!/^[a-zA-Z0-9_-]{4,80}$/.test(transactionId.trim())) return null;

  const breaker = getServiceBreaker("bayarcash");
  if (!breaker.canRequest()) return null;

  try {
    const res = await retryWithBackoff(
      () =>
        fetchWithTimeout(
          `${config.apiBaseUrl}/transactions/${encodeURIComponent(transactionId.trim())}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${config.apiToken}`,
              Accept: "application/json",
            },
            cache: "no-store",
          },
          8_000
        ),
      {
        maxAttempts: 2,
        baseDelayMs: 250,
        shouldRetryResult: (r) => isTransientHttpStatus(r.status),
      }
    );
    if (!res.ok) {
      if (isTransientHttpStatus(res.status)) {
        breaker.recordFailure(`Bayarcash /transactions HTTP ${res.status}`);
      }
      return null;
    }
    breaker.recordSuccess();
    const raw = (await res.json()) as Record<string, unknown>;
    const payload =
      typeof raw.data === "object" && raw.data !== null && !Array.isArray(raw.data)
        ? (raw.data as Record<string, unknown>)
        : raw;

    const orderNumber =
      typeof payload.order_number === "string" ? payload.order_number.trim() : "";
    const statusCode = Number(payload.status);
    const amountSen = parseBayarcashAmountToSen(payload.amount);
    const currency =
      typeof payload.currency === "string" && payload.currency.trim()
        ? payload.currency.trim().toUpperCase()
        : "MYR";
    if (
      !orderNumber ||
      !Number.isInteger(statusCode) ||
      amountSen === null ||
      !isValidBayarcashCurrency(currency)
    ) {
      return null;
    }

    const paymentChannelNum = Number(payload.payment_channel);

    return {
      transactionId: String(payload.id || payload.transaction_id || transactionId.trim()),
      merchantReference: String(payload.exchange_reference_number || ""),
      orderNumber,
      currency,
      amountSen,
      statusCode,
      statusDescription:
        typeof payload.status_description === "string"
          ? payload.status_description
          : "",
      paymentChannel: Number.isInteger(paymentChannelNum) ? paymentChannelNum : null,
      raw: payload,
    };
  } catch (err) {
    breaker.recordFailure(err);
    return null;
  }
}
