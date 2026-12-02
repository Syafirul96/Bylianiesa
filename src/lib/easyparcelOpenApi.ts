import crypto from "node:crypto";
import {
  EASYPARCEL_DEFAULT_TIMEOUT_MS,
  normalizeEasyParcelShipmentStatus,
  sanitizeEasyParcelError,
  type EasyParcelApiResult,
  type EasyParcelCourierRate,
  type EasyParcelDropoffPoint,
  type EasyParcelFetchOptions,
  type EasyParcelShipmentStatus,
  type EasyParcelTrackingEvent,
} from "./easyparcel.ts";
import { parseMyrStringToSen } from "./productEngine.ts";
import {
  normalizeStateCode,
  resolveStateFromMalaysiaPostcode,
  type MalaysiaStateCode,
} from "./shippingEngine.ts";
import { DEFAULT_PUBLIC_SITE_URL } from "./siteUrl.ts";

export const EASYPARCEL_OAUTH_LOGIN_URL = "https://api.easyparcel.com/oauth/login";
export const EASYPARCEL_OAUTH_TOKEN_URL = "https://api.easyparcel.com/oauth/token";
export const EASYPARCEL_OPEN_API_HOST = "api.easyparcel.com";
export const EASYPARCEL_OPEN_API_DEFAULT_VERSION = "2026-09";
export const EASYPARCEL_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
export const EASYPARCEL_OAUTH_STATE_COOKIE = "bylianiesa_ep_oauth_state";
export const EASYPARCEL_ACCESS_TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

export type EasyParcelOAuthEnvironment = "sandbox" | "live";

export interface EasyParcelOAuthConfig {
  configured: boolean;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  apiVersion: string;
  apiBaseUrl: string;
}

export interface EasyParcelOAuthTokenResponse {
  tokenType: string;
  accessToken: string;
  refreshToken: string;
  expiresInSec: number;
  expiresAt: string;
  refreshTokenExpiresInSec: number | null;
  refreshTokenExpiresAt: string | null;
  clientId: string;
  redirectUris: string[];
}

export interface EasyParcelOAuthStatePayload {
  nonce: string;
  env: EasyParcelOAuthEnvironment;
  actor: string;
  redirectUri: string;
  iat: number;
  exp: number;
}

export interface EasyParcelOpenApiWallet {
  balanceMyr: string;
  balanceSen: number;
  freeCreditMyr: string;
  freeCreditSen: number;
  currency: string;
}

export interface EasyParcelOpenApiAccountInfo {
  accountName: string;
  accountType: string;
  pickupPostcode: string;
  pickupCity: string;
  pickupState: string;
}

export interface EasyParcelOpenApiQuotationInput {
  pickPostcode: string;
  pickState: MalaysiaStateCode;
  sendPostcode: string;
  sendState: MalaysiaStateCode;
  weightKg: number;
  widthCm?: number;
  lengthCm?: number;
  heightCm?: number;
  parcelValueSen?: number;
}

export interface EasyParcelOpenApiDropoffPointsInput {
  courierId: string;
  postcode: string;
  city: string;
  state: MalaysiaStateCode;
}

export interface EasyParcelOpenApiSubmitOrderInput {
  reference: string;
  serviceId: string;
  collectionDate: string;
  weightKg: number;
  widthCm: number;
  lengthCm: number;
  heightCm: number;
  content: string;
  valueSen: number;
  quantity: number;
  senderName: string;
  senderCompany: string;
  senderPhone: string;
  senderEmail?: string;
  senderAddr1: string;
  senderAddr2: string;
  senderPostcode: string;
  senderCity: string;
  senderState: MalaysiaStateCode;
  senderPointCode?: string | null;
  receiverName: string;
  receiverCompany?: string;
  receiverPhone: string;
  receiverEmail?: string;
  receiverAddr1: string;
  receiverAddr2: string;
  receiverPostcode: string;
  receiverCity: string;
  receiverState: MalaysiaStateCode;
}

export interface EasyParcelOpenApiSubmitOrderResult {
  orderNumber: string;
  shipmentNumber: string;
  awbNumber: string;
  awbLabelUrl: string;
  trackingUrl: string;
  courierName: string;
  paidAmountSen: number | null;
}

export interface EasyParcelOpenApiShipmentDetails {
  shipmentNumber: string;
  orderNumber: string;
  statusCode: number | null;
  shipmentStatus: string;
  normalizedStatus: EasyParcelShipmentStatus;
  awbNumber: string;
  awbLabelUrl: string;
  trackingUrl: string;
  collectDate: string | null;
  courierName: string;
  serviceId: string;
}

export interface EasyParcelOpenApiTrackingResult {
  awbNumber: string;
  shipmentNumber: string;
  orderNumber: string;
  latestStatusCode: number | null;
  latestStatus: string;
  latestEventDate: string;
  normalizedStatus: EasyParcelShipmentStatus;
  events: EasyParcelTrackingEvent[];
}

export interface EasyParcelOpenApiCancelResult {
  shipmentNumber: string;
  cancelled: boolean;
  message: string;
}

const MY_ISO_3166_2: Record<MalaysiaStateCode, string> = {
  JHR: "MY-01",
  KDH: "MY-02",
  KTN: "MY-03",
  MLK: "MY-04",
  NSN: "MY-05",
  PHG: "MY-06",
  PNG: "MY-07",
  PRK: "MY-08",
  PLS: "MY-09",
  SGR: "MY-10",
  TRG: "MY-11",
  SBH: "MY-12",
  SWK: "MY-13",
  KUL: "MY-14",
  LBN: "MY-15",
  PJY: "MY-16",
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function cleanText(v: unknown, maxLen: number): string {
  if (typeof v !== "string") return "";
  return v.trim().replace(/\s+/g, " ").slice(0, maxLen);
}

function cleanSafeUrl(v: unknown): string {
  if (typeof v !== "string") return "";
  const trimmed = v.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isEasyParcelHost =
      host === "easyparcel.com" ||
      host.endsWith(".easyparcel.com") ||
      host === "easyparcel.my" ||
      host.endsWith(".easyparcel.my") ||
      host === "easytrack.com" ||
      host.endsWith(".easytrack.com");
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
    if (parsed.protocol === "http:" && isEasyParcelHost) {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

export function formatOpenApiDeliveryDuration(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (isRecord(raw)) {
    const type = cleanText(raw.type, 24).toLowerCase();
    const val =
      typeof raw.value === "number"
        ? String(raw.value)
        : cleanText(raw.value, 40);
    if (!val) return "";
    if (type === "days" || type === "day") {
      return val === "1" ? "1 working day" : `${val} working days`;
    }
    if (type === "hours" || type === "hour") {
      return val === "1" ? "1 hour" : `${val} hours`;
    }
    return type ? `${val} ${type}` : val;
  }
  const text = cleanText(raw, 120);
  if (!text) return "";
  if (text.startsWith("{") && text.endsWith("}")) {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (isRecord(parsed)) {
        return formatOpenApiDeliveryDuration(parsed);
      }
    } catch {
      // Fall through to plain text cleaning
    }
  }
  return text.slice(0, 80);
}

function parseAmountToSen(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const parsed = parseMyrStringToSen(raw.toFixed(2), { allowZero: true });
    return parsed.ok ? parsed.value : null;
  }
  if (typeof raw === "string" && raw.trim()) {
    const cleaned = raw.trim().replace(/^MYR\s*/i, "");
    const parsed = parseMyrStringToSen(cleaned, { allowZero: true });
    return parsed.ok ? parsed.value : null;
  }
  return null;
}

export function toMalaysiaIso3166Subdivision(
  state: string | MalaysiaStateCode | null | undefined
): string | null {
  const code = normalizeStateCode(state ?? null);
  if (!code) return null;
  return MY_ISO_3166_2[code] ?? null;
}

/**
 * Normalizes a Malaysian phone number for EasyParcel Open API 2026-09
 * where phone_number_country_code="MY" and phone_number omits leading 0 / +60.
 */
export function formatMalaysiaOpenApiPhone(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("60") && digits.length >= 10) {
    return digits.slice(2);
  }
  if (digits.startsWith("0") && digits.length >= 9) {
    return digits.slice(1);
  }
  return digits;
}

export function mapOpenApiShipmentStatusCode(
  code: number | null | undefined,
  statusText?: string,
  hasAwb?: boolean
): EasyParcelShipmentStatus {
  switch (code) {
    case 0:
      return "cancelled";
    case 2:
    case 7:
    case 8:
    case 11:
      return "booked";
    case 3:
      return "collected";
    case 4:
      return "in_transit";
    case 5:
      return "delivered";
    case 6:
      return "returned";
    default:
      return normalizeEasyParcelShipmentStatus({
        parcelStatus: statusText,
        latestTrackingStatus: statusText,
        hasAwb,
      });
  }
}

function isLocalOAuthHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower === "[::1]" ||
    lower === "::1" ||
    lower.endsWith(".local")
  );
}

function normalizeOAuthOrigin(
  raw: string | undefined,
  isProduction: boolean
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "undefined" || trimmed === "null") return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (isProduction && isLocalOAuthHostname(parsed.hostname)) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length === 0 || aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Resolves the trusted application origin for EasyParcel OAuth redirect URIs
 * and post-callback Admin redirects. Never trusts localhost or forged request
 * headers in production, falling back to DEFAULT_PUBLIC_SITE_URL.
 */
export function resolveEasyParcelAppOrigin(
  fallbackOrigin?: string,
  envObj: Record<string, string | undefined> = process.env
): string {
  const isProduction = envObj.NODE_ENV === "production";
  const explicitRedirectOrigin = normalizeOAuthOrigin(
    envObj.EASYPARCEL_REDIRECT_URI,
    isProduction
  );
  if (explicitRedirectOrigin) return explicitRedirectOrigin;

  const candidates = isProduction
    ? [
        envObj.NEXT_PUBLIC_SITE_URL,
        envObj.VERCEL_PROJECT_PRODUCTION_URL,
        envObj.VERCEL_URL,
      ]
    : [
        envObj.NEXT_PUBLIC_SITE_URL,
        fallbackOrigin,
        envObj.VERCEL_PROJECT_PRODUCTION_URL,
        envObj.VERCEL_URL,
      ];

  for (const candidate of candidates) {
    const origin = normalizeOAuthOrigin(candidate, isProduction);
    if (origin) return origin;
  }

  return isProduction ? DEFAULT_PUBLIC_SITE_URL : "http://localhost:3000";
}

export function getEasyParcelOAuthConfig(
  fallbackOrigin?: string,
  envObj: Record<string, string | undefined> = process.env
): EasyParcelOAuthConfig {
  const clientId = (envObj.EASYPARCEL_CLIENT_ID || "").trim();
  const clientSecret = (envObj.EASYPARCEL_CLIENT_SECRET || "").trim();
  const versionRaw = (envObj.EASYPARCEL_OPEN_API_VERSION || "").trim();
  const apiVersion = /^\d{4}-\d{2}$/.test(versionRaw)
    ? versionRaw
    : EASYPARCEL_OPEN_API_DEFAULT_VERSION;

  const explicitRedirect = (envObj.EASYPARCEL_REDIRECT_URI || "").trim();
  let redirectUri = explicitRedirect;
  if (!redirectUri) {
    const base = resolveEasyParcelAppOrigin(fallbackOrigin, envObj);
    redirectUri = `${base}/api/admin/easyparcel/oauth/callback`;
  }

  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri,
    apiVersion,
    apiBaseUrl: `https://${EASYPARCEL_OPEN_API_HOST}/open_api/${apiVersion}`,
  };
}

export const EASYPARCEL_MIN_TOKEN_ENCRYPTION_KEY_LENGTH = 32;

const EASYPARCEL_PROD_ENCRYPTION_KEY_ERROR =
  "EasyParcel token encryption is misconfigured: EASYPARCEL_TOKEN_ENCRYPTION_KEY must be set to at least 32 characters in production.";

export class EasyParcelEncryptionConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EasyParcelEncryptionConfigError";
  }
}

export function validateEasyParcelTokenEncryptionConfig(
  envObj: Record<string, string | undefined> = process.env
): { ok: true; keyMaterial: string } | { ok: false; error: string } {
  const isProduction = envObj.NODE_ENV === "production";
  const dedicated = (envObj.EASYPARCEL_TOKEN_ENCRYPTION_KEY || "").trim();

  if (isProduction) {
    if (dedicated.length < EASYPARCEL_MIN_TOKEN_ENCRYPTION_KEY_LENGTH) {
      return {
        ok: false,
        error: EASYPARCEL_PROD_ENCRYPTION_KEY_ERROR,
      };
    }
    return { ok: true, keyMaterial: dedicated };
  }

  const clientSecret = (envObj.EASYPARCEL_CLIENT_SECRET || "").trim();
  const adminSecret = (envObj.ADMIN_SESSION_SECRET || "").trim();
  const ikm = dedicated || `${clientSecret}:${adminSecret}`;
  if (!ikm || ikm === ":") {
    return {
      ok: false,
      error:
        "Missing server secret for EasyParcel OAuth token encryption (set EASYPARCEL_TOKEN_ENCRYPTION_KEY or EASYPARCEL_CLIENT_SECRET).",
    };
  }
  return { ok: true, keyMaterial: ikm };
}

function deriveTokenEncryptionKey(
  envObj: Record<string, string | undefined> = process.env
): Buffer {
  const validated = validateEasyParcelTokenEncryptionConfig(envObj);
  if (!validated.ok) {
    throw new EasyParcelEncryptionConfigError(validated.error);
  }
  const derived = crypto.hkdfSync(
    "sha256",
    Buffer.from(validated.keyMaterial, "utf8"),
    Buffer.from("bylianiesa:easyparcel-oauth-token-salt:v1", "utf8"),
    Buffer.from("aes-256-gcm-token-key", "utf8"),
    32
  );
  return Buffer.from(derived);
}

/**
 * Encrypts sensitive OAuth tokens using AES-256-GCM with a random 96-bit IV.
 * Output format: v1:<ivBase64Url>:<authTagBase64Url>:<ciphertextBase64Url>
 */
export function encryptEasyParcelToken(
  plaintext: string,
  envObj: Record<string, string | undefined> = process.env
): string {
  const key = deriveTokenEncryptionKey(envObj);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptEasyParcelToken(
  payload: string,
  envObj: Record<string, string | undefined> = process.env
): string | null {
  const key = deriveTokenEncryptionKey(envObj);
  if (!payload || !payload.startsWith("v1:")) return null;
  const parts = payload.split(":");
  if (parts.length !== 4) return null;
  try {
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const ciphertext = Buffer.from(parts[3], "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

function getOAuthStateSigningSecret(
  envObj: Record<string, string | undefined> = process.env
): string {
  const secret =
    (envObj.ADMIN_SESSION_SECRET || "").trim() ||
    (envObj.EASYPARCEL_CLIENT_SECRET || "").trim() ||
    (envObj.EASYPARCEL_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!secret) {
    throw new Error("Missing server secret for OAuth state signing.");
  }
  return secret;
}

export function createSignedOAuthState(
  params: {
    env: EasyParcelOAuthEnvironment;
    actor: string;
    redirectUri: string;
    nowMs?: number;
  },
  envObj: Record<string, string | undefined> = process.env
): { state: string; payload: EasyParcelOAuthStatePayload } {
  const now = params.nowMs ?? Date.now();
  const payload: EasyParcelOAuthStatePayload = {
    nonce: crypto.randomBytes(16).toString("base64url"),
    env: params.env,
    actor: params.actor,
    redirectUri: params.redirectUri,
    iat: now,
    exp: now + EASYPARCEL_OAUTH_STATE_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getOAuthStateSigningSecret(envObj))
    .update(body)
    .digest("base64url");
  return { state: `${body}.${sig}`, payload };
}

export function verifySignedOAuthState(
  stateToken: string,
  envObj: Record<string, string | undefined> = process.env,
  nowMs: number = Date.now()
): { ok: true; payload: EasyParcelOAuthStatePayload } | { ok: false; error: string } {
  const parts = stateToken.trim().split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "Malformed OAuth state parameter." };
  }
  const [body, sig] = parts;
  let expectedSig: string;
  try {
    expectedSig = crypto
      .createHmac("sha256", getOAuthStateSigningSecret(envObj))
      .update(body)
      .digest("base64url");
  } catch {
    return { ok: false, error: "OAuth state verification key is unavailable." };
  }

  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: "Invalid OAuth state signature." };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as EasyParcelOAuthStatePayload;
    if (
      !parsed ||
      typeof parsed.nonce !== "string" ||
      (parsed.env !== "sandbox" && parsed.env !== "live") ||
      typeof parsed.actor !== "string" ||
      typeof parsed.redirectUri !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return { ok: false, error: "Invalid OAuth state payload." };
    }
    if (nowMs > parsed.exp) {
      return { ok: false, error: "OAuth authorization session expired. Please try connecting again." };
    }
    return { ok: true, payload: parsed };
  } catch {
    return { ok: false, error: "Corrupted OAuth state payload." };
  }
}

export function buildEasyParcelAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(EASYPARCEL_OAUTH_LOGIN_URL);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  return url.toString();
}

function scrubSecrets(msg: string, secrets: Array<string | undefined>): string {
  let out = msg;
  for (const s of secrets) {
    if (s && s.length >= 6) {
      out = out.split(s).join("[redacted]");
    }
  }
  return out;
}

function parseTokenPayload(
  raw: Record<string, unknown>,
  fallbackClientId: string
): EasyParcelApiResult<EasyParcelOAuthTokenResponse> {
  const statusCode =
    typeof raw.status_code === "number" ? raw.status_code : null;
  if (statusCode && statusCode >= 400) {
    const msg =
      cleanText(raw.msg, 240) ||
      cleanText(raw.message, 240) ||
      "EasyParcel OAuth token request failed.";
    return {
      ok: false,
      code: statusCode === 401 || statusCode === 503 ? "OAUTH_AUTH_FAILED" : `OAUTH_${statusCode}`,
      error: msg,
      status: statusCode === 503 ? 401 : statusCode,
      retryable: statusCode >= 500 && statusCode !== 503,
    };
  }

  const accessToken =
    typeof raw.access_token === "string" ? raw.access_token.trim() : "";
  if (!accessToken) {
    const errMsg =
      cleanText(raw.error_description, 240) ||
      cleanText(raw.msg, 240) ||
      cleanText(raw.message, 240) ||
      cleanText(raw.error, 160) ||
      "EasyParcel OAuth response did not include an access_token.";
    return {
      ok: false,
      code: "OAUTH_NO_TOKEN",
      error: errMsg,
      status: 401,
      retryable: false,
    };
  }

  const refreshToken =
    typeof raw.refresh_token === "string" ? raw.refresh_token.trim() : "";
  const expiresInSec =
    typeof raw.expires_in === "number" && Number.isFinite(raw.expires_in) && raw.expires_in > 0
      ? Math.round(raw.expires_in)
      : 36_000;
  const expiresAt =
    typeof raw.expires_at === "string" && !Number.isNaN(Date.parse(raw.expires_at))
      ? new Date(raw.expires_at).toISOString()
      : new Date(Date.now() + expiresInSec * 1000).toISOString();

  const refreshExpiresInSec =
    typeof raw.refresh_token_expires_in === "number" &&
    Number.isFinite(raw.refresh_token_expires_in) &&
    raw.refresh_token_expires_in > 0
      ? Math.round(raw.refresh_token_expires_in)
      : null;
  const refreshTokenExpiresAt =
    typeof raw.refresh_token_expires_at === "string" &&
    !Number.isNaN(Date.parse(raw.refresh_token_expires_at))
      ? new Date(raw.refresh_token_expires_at).toISOString()
      : refreshExpiresInSec
        ? new Date(Date.now() + refreshExpiresInSec * 1000).toISOString()
        : null;

  const appObj = isRecord(raw.app) ? raw.app : null;
  const clientId = cleanText(appObj?.client_id, 80) || fallbackClientId;
  const redirectUris = Array.isArray(appObj?.redirectUris)
    ? appObj.redirectUris.filter((u): u is string => typeof u === "string")
    : [];

  return {
    ok: true,
    data: {
      tokenType: cleanText(raw.token_type, 24) || "Bearer",
      accessToken,
      refreshToken,
      expiresInSec,
      expiresAt,
      refreshTokenExpiresInSec: refreshExpiresInSec,
      refreshTokenExpiresAt,
      clientId,
      redirectUris,
    },
  };
}

async function callEasyParcelOAuthTokenEndpoint(
  config: EasyParcelOAuthConfig,
  formParams: Record<string, string>,
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<EasyParcelOAuthTokenResponse>> {
  if (!config.configured) {
    return {
      ok: false,
      code: "OAUTH_NOT_CONFIGURED",
      error: "EASYPARCEL_CLIENT_ID and EASYPARCEL_CLIENT_SECRET are not configured on the server.",
      status: 503,
      retryable: false,
    };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? EASYPARCEL_DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const basicAuth = Buffer.from(
    `${config.clientId}:${config.clientSecret}`,
    "utf8"
  ).toString("base64");

  try {
    const res = await fetchImpl(EASYPARCEL_OAUTH_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams(formParams).toString(),
      cache: "no-store",
      signal: controller.signal,
    });

    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        code: "OAUTH_INVALID_RESPONSE",
        error: `EasyParcel OAuth endpoint returned a non-JSON response (HTTP ${res.status}).`,
        status: res.status >= 500 ? 502 : 502,
        retryable: true,
      };
    }

    if (!isRecord(parsed)) {
      return {
        ok: false,
        code: "OAUTH_INVALID_RESPONSE",
        error: "EasyParcel OAuth endpoint returned an unexpected payload.",
        status: 502,
        retryable: true,
      };
    }

    const tokenRes = parseTokenPayload(parsed, config.clientId);
    if (!tokenRes.ok) {
      return {
        ...tokenRes,
        error: scrubSecrets(tokenRes.error, [
          config.clientSecret,
          formParams.code,
          formParams.refresh_token,
        ]),
      };
    }
    return tokenRes;
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError");
    return {
      ok: false,
      code: isAbort ? "EASYPARCEL_TIMEOUT" : "EASYPARCEL_NETWORK_ERROR",
      error: isAbort
        ? "EasyParcel OAuth token request timed out. Please try again."
        : scrubSecrets(sanitizeEasyParcelError(err, config.clientSecret), [
            config.clientSecret,
            formParams.refresh_token,
          ]),
      status: isAbort ? 504 : 502,
      retryable: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function exchangeEasyParcelAuthorizationCode(
  params: {
    config: EasyParcelOAuthConfig;
    code: string;
    redirectUri: string;
    state?: string;
  },
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<EasyParcelOAuthTokenResponse>> {
  const form: Record<string, string> = {
    grant_type: "authorization_code",
    code: params.code.trim(),
    redirect_uri: params.redirectUri,
  };
  if (params.state) {
    form.state = params.state;
  }
  return callEasyParcelOAuthTokenEndpoint(params.config, form, options);
}

export async function refreshEasyParcelAccessToken(
  params: {
    config: EasyParcelOAuthConfig;
    refreshToken: string;
    redirectUri: string;
  },
  options?: EasyParcelFetchOptions
): Promise<EasyParcelApiResult<EasyParcelOAuthTokenResponse>> {
  return callEasyParcelOAuthTokenEndpoint(
    params.config,
    {
      grant_type: "refresh_token",
      refresh_token: params.refreshToken.trim(),
      redirect_uri: params.redirectUri,
    },
    options
  );
}

async function callEasyParcelOpenApi(params: {
  accessToken: string;
  method: "GET" | "POST";
  path: string;
  body?: unknown;
  idempotencyKey?: string;
  apiBaseUrl?: string;
  options?: EasyParcelFetchOptions;
}): Promise<EasyParcelApiResult<Record<string, unknown>>> {
  const token = params.accessToken.trim();
  if (!token) {
    return {
      ok: false,
      code: "OAUTH_NOT_CONNECTED",
      error: "EasyParcel OAuth account is not connected.",
      status: 401,
      retryable: false,
    };
  }

  const baseUrl = (
    params.apiBaseUrl ||
    `https://${EASYPARCEL_OPEN_API_HOST}/open_api/${EASYPARCEL_OPEN_API_DEFAULT_VERSION}`
  ).replace(/\/+$/, "");
  const cleanPath = params.path.startsWith("/") ? params.path : `/${params.path}`;
  const url = `${baseUrl}${cleanPath}`;

  const fetchImpl = params.options?.fetchImpl ?? fetch;
  const timeoutMs = params.options?.timeoutMs ?? EASYPARCEL_DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  if (params.method === "POST") {
    headers["Content-Type"] = "application/json";
  }
  if (params.idempotencyKey) {
    headers["Idempotency-Key"] = params.idempotencyKey.slice(0, 255);
  }

  try {
    const res = await fetchImpl(url, {
      method: params.method,
      headers,
      body: params.method === "POST" ? JSON.stringify(params.body ?? {}) : undefined,
      cache: "no-store",
      signal: controller.signal,
    });

    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        code: "EASYPARCEL_INVALID_RESPONSE",
        error: `EasyParcel Open API returned a non-JSON response (HTTP ${res.status}).`,
        status: res.status === 401 ? 401 : 502,
        retryable: res.status >= 500,
      };
    }

    if (!isRecord(parsed)) {
      return {
        ok: false,
        code: "EASYPARCEL_INVALID_RESPONSE",
        error: "EasyParcel Open API returned an unexpected payload.",
        status: 502,
        retryable: true,
      };
    }

    // Open API 2026-09 returns status_code inside the JSON body even on HTTP 200
    const bodyStatus =
      typeof parsed.status_code === "number" ? parsed.status_code : res.status;

    if (res.status === 401 || bodyStatus === 401) {
      return {
        ok: false,
        code: "OAUTH_UNAUTHORIZED",
        error:
          cleanText(parsed.message, 240) ||
          "EasyParcel OAuth access token is expired or unauthorized.",
        status: 401,
        retryable: false,
      };
    }

    if (res.status === 429 || bodyStatus === 429) {
      return {
        ok: false,
        code: "EASYPARCEL_RATE_LIMITED",
        error:
          cleanText(parsed.message, 240) ||
          "EasyParcel API rate limit reached. Please retry shortly.",
        status: 429,
        retryable: true,
      };
    }

    if (bodyStatus === 409) {
      const detail =
        typeof parsed.data === "string"
          ? parsed.data
          : cleanText(parsed.message, 240);
      return {
        ok: false,
        code: "EASYPARCEL_DUPLICATE_IN_PROGRESS",
        error: detail || "Duplicate request with this idempotency key is still processing.",
        status: 409,
        retryable: true,
      };
    }

    if (res.status >= 400 || bodyStatus >= 400) {
      const msg =
        cleanText(parsed.message, 240) ||
        cleanText(parsed.msg, 240) ||
        `EasyParcel Open API error (status ${bodyStatus}).`;
      return {
        ok: false,
        code: `EP_OPEN_${bodyStatus}`,
        error: scrubSecrets(msg, [token]),
        status: bodyStatus >= 500 ? 502 : bodyStatus,
        retryable: bodyStatus >= 500,
      };
    }

    return { ok: true, data: parsed };
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError");
    return {
      ok: false,
      code: isAbort ? "EASYPARCEL_TIMEOUT" : "EASYPARCEL_NETWORK_ERROR",
      error: isAbort
        ? "EasyParcel Open API request timed out. Please retry."
        : scrubSecrets(sanitizeEasyParcelError(err, token), [token]),
      status: isAbort ? 504 : 502,
      retryable: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function openApiGetWalletBalance(
  accessToken: string,
  options?: EasyParcelFetchOptions & { apiBaseUrl?: string }
): Promise<EasyParcelApiResult<EasyParcelOpenApiWallet>> {
  const res = await callEasyParcelOpenApi({
    accessToken,
    method: "GET",
    path: "/wallet",
    apiBaseUrl: options?.apiBaseUrl,
    options,
  });
  if (!res.ok) return res;

  const dataObj = isRecord(res.data.data) ? res.data.data : null;
  const walletArr = Array.isArray(dataObj?.wallet) ? dataObj.wallet : [];
  const freeArr = Array.isArray(dataObj?.free_credit_wallet)
    ? dataObj.free_credit_wallet
    : [];

  const primary =
    walletArr.find(
      (w) => isRecord(w) && String(w.currency || "").toUpperCase() === "MYR"
    ) ?? walletArr[0];
  const freePrimary =
    freeArr.find(
      (w) => isRecord(w) && String(w.currency || "").toUpperCase() === "MYR"
    ) ?? freeArr[0];

  const balanceSen = isRecord(primary) ? parseAmountToSen(primary.balance) ?? 0 : 0;
  const freeCreditSen = isRecord(freePrimary)
    ? parseAmountToSen(freePrimary.balance) ?? 0
    : 0;
  const currency =
    (isRecord(primary) && cleanText(primary.currency, 8).toUpperCase()) || "MYR";

  return {
    ok: true,
    data: {
      balanceMyr: (balanceSen / 100).toFixed(2),
      balanceSen,
      freeCreditMyr: (freeCreditSen / 100).toFixed(2),
      freeCreditSen,
      currency,
    },
  };
}

export async function openApiGetAccountInfo(
  accessToken: string,
  options?: EasyParcelFetchOptions & { apiBaseUrl?: string }
): Promise<EasyParcelApiResult<EasyParcelOpenApiAccountInfo>> {
  const res = await callEasyParcelOpenApi({
    accessToken,
    method: "GET",
    path: "/account/get_account_information",
    apiBaseUrl: options?.apiBaseUrl,
    options,
  });
  if (!res.ok) return res;

  const dataObj = isRecord(res.data.data) ? res.data.data : null;
  const account = isRecord(dataObj?.account) ? dataObj.account : null;
  const address = isRecord(dataObj?.address) ? dataObj.address : null;
  const pickup = isRecord(address?.pickup_address) ? address.pickup_address : null;

  return {
    ok: true,
    data: {
      accountName: cleanText(account?.name, 120),
      accountType: cleanText(account?.account_type, 40),
      pickupPostcode: cleanText(pickup?.postcode, 10),
      pickupCity: cleanText(pickup?.city, 80),
      pickupState: cleanText(pickup?.province_code, 20),
    },
  };
}

export async function openApiGetQuotations(
  accessToken: string,
  input: EasyParcelOpenApiQuotationInput,
  options?: EasyParcelFetchOptions & { apiBaseUrl?: string }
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

  const pickSubdivision = toMalaysiaIso3166Subdivision(input.pickState);
  const sendSubdivision = toMalaysiaIso3166Subdivision(input.sendState);
  if (!pickSubdivision || !sendSubdivision) {
    return {
      ok: false,
      code: "UNSUPPORTED_DESTINATION",
      error: "Unsupported Malaysian state code for EasyParcel Open API.",
      status: 422,
      retryable: false,
    };
  }

  const shipmentPayload: Record<string, unknown> = {
    sender: {
      postcode: pickPostcode,
      subdivision_code: pickSubdivision,
      country: "MY",
    },
    receiver: {
      postcode: sendPostcode,
      subdivision_code: sendSubdivision,
      country: "MY",
    },
    weight: Math.max(0.1, Number(input.weightKg.toFixed(2))),
  };
  if (input.widthCm && input.widthCm > 0) {
    shipmentPayload.width = Number(input.widthCm.toFixed(2));
  }
  if (input.lengthCm && input.lengthCm > 0) {
    shipmentPayload.length = Number(input.lengthCm.toFixed(2));
  }
  if (input.heightCm && input.heightCm > 0) {
    shipmentPayload.height = Number(input.heightCm.toFixed(2));
  }
  if (typeof input.parcelValueSen === "number" && input.parcelValueSen > 0) {
    shipmentPayload.parcel_value = Number((input.parcelValueSen / 100).toFixed(2));
  }

  const res = await callEasyParcelOpenApi({
    accessToken,
    method: "POST",
    path: "/shipment/quotations",
    body: {
      shipment: [shipmentPayload],
    },
    apiBaseUrl: options?.apiBaseUrl,
    options,
  });
  if (!res.ok) return res;

  const dataArr = Array.isArray(res.data.data) ? res.data.data : [];
  const firstEntry = isRecord(dataArr[0]) ? dataArr[0] : null;
  if (!firstEntry) {
    return {
      ok: false,
      code: "NO_COURIER_RATES",
      error: "EasyParcel returned no quotation results for this destination.",
      status: 422,
      retryable: false,
    };
  }

  const entryStatus = cleanText(firstEntry.status, 30).toLowerCase();
  if (entryStatus && entryStatus !== "success") {
    return {
      ok: false,
      code: "RATE_CHECK_FAILED",
      error:
        cleanText(firstEntry.message, 200) ||
        "No courier services available for this destination.",
      status: 422,
      retryable: false,
    };
  }

  const rawQuotes = Array.isArray(firstEntry.quotations)
    ? firstEntry.quotations
    : [];
  if (rawQuotes.length === 0) {
    return {
      ok: false,
      code: "NO_COURIER_RATES",
      error: "EasyParcel returned no courier services for this origin and destination route.",
      status: 422,
      retryable: true,
    };
  }

  const rates: EasyParcelCourierRate[] = [];
  const seen = new Set<string>();
  let skippedDeliverToPointOnly = 0;

  for (const raw of rawQuotes) {
    if (!isRecord(raw)) continue;
    // EasyParcel Open API 2026-09 nests metadata under `courier` and amounts under `pricing`.
    // Support both the official nested 2026-09 response and legacy flat mock structures.
    const courierObj = isRecord(raw.courier) ? raw.courier : raw;
    const pricingObj = isRecord(raw.pricing) ? raw.pricing : raw;

    const serviceId = cleanText(courierObj.service_id, 80);
    const courierName = cleanText(courierObj.courier_name, 100);
    const supportsDropoff =
      courierObj.is_dropoff === true ||
      courierObj.is_dropoff === 1 ||
      courierObj.is_dropoff === "1";
    const supportsPickup =
      courierObj.is_pickup === true ||
      courierObj.is_pickup === 1 ||
      courierObj.is_pickup === "1";
    const deliverToPoint =
      courierObj.is_deliver_to_point === true ||
      courierObj.is_deliver_to_point === 1 ||
      courierObj.is_deliver_to_point === "1";

    // Exclude deliver-to-point-only services that require customer-selected receiver.point_code
    if (deliverToPoint && !supportsDropoff && !supportsPickup) {
      skippedDeliverToPointOnly += 1;
      continue;
    }

    const priceSen =
      parseAmountToSen(pricingObj.total_amount) ??
      parseAmountToSen(pricingObj.seller_payable_amount) ??
      parseAmountToSen(pricingObj.shipment_price);

    if (!serviceId || !courierName || priceSen === null || priceSen <= 0) {
      continue;
    }
    if (seen.has(serviceId)) continue;
    seen.add(serviceId);

    const serviceDetail =
      supportsDropoff && supportsPickup
        ? "dropoff/pickup"
        : supportsDropoff
          ? "dropoff"
          : supportsPickup
            ? "pickup"
            : "";

    const shipmentPriceSen =
      parseAmountToSen(pricingObj.shipment_price) ?? priceSen;
    const addonPriceSen =
      parseAmountToSen(pricingObj.total_features_price) ?? 0;

    rates.push({
      rateId: serviceId,
      serviceId,
      serviceName: cleanText(courierObj.service_name, 120) || courierName,
      serviceType: "parcel",
      serviceDetail,
      supportsDropoff,
      supportsPickup,
      dropoffPoints: [],
      courierId: cleanText(courierObj.courier_id, 80),
      courierName,
      courierLogo: cleanSafeUrl(courierObj.courier_logo) || null,
      deliveryEta: formatOpenApiDeliveryDuration(courierObj.delivery_duration),
      pickupDate: null,
      priceSen,
      shipmentPriceSen,
      addonPriceSen,
    });
  }

  rates.sort((a, b) => a.priceSen - b.priceSen || a.courierName.localeCompare(b.courierName));

  if (rates.length === 0) {
    if (skippedDeliverToPointOnly === rawQuotes.length) {
      return {
        ok: false,
        code: "NO_COURIER_RATES",
        error:
          "EasyParcel only returned deliver-to-point courier services for this route.",
        status: 422,
        retryable: true,
      };
    }
    return {
      ok: false,
      code: "EASYPARCEL_UNPARSABLE_RATES",
      error: `EasyParcel returned ${rawQuotes.length} quotation entries but none contained valid MYR courier pricing.`,
      status: 502,
      retryable: true,
    };
  }

  return { ok: true, data: { rates } };
}

export async function openApiGetDropoffPoints(
  accessToken: string,
  input: EasyParcelOpenApiDropoffPointsInput,
  options?: EasyParcelFetchOptions & { apiBaseUrl?: string }
): Promise<EasyParcelApiResult<{ points: EasyParcelDropoffPoint[] }>> {
  const stateCode = toMalaysiaIso3166Subdivision(input.state);
  if (!input.courierId.trim() || !stateCode || !/^\d{5}$/.test(input.postcode.trim())) {
    return {
      ok: false,
      code: "INVALID_DROPOFF_QUERY",
      error: "Valid courier_id, Malaysian 5-digit postcode, city, and state are required.",
      status: 422,
      retryable: false,
    };
  }

  const res = await callEasyParcelOpenApi({
    accessToken,
    method: "POST",
    path: "/courier/get_courier_dropoff_points",
    body: {
      courier_id: input.courierId.trim(),
      country_code: "MY",
      postcode: input.postcode.trim(),
      city: input.city.trim() || "Shah Alam",
      state_code: stateCode,
    },
    apiBaseUrl: options?.apiBaseUrl,
    options,
  });
  if (!res.ok) return res;

  const rawPoints = Array.isArray(res.data.data) ? res.data.data : [];
  const points: EasyParcelDropoffPoint[] = [];
  const seen = new Set<string>();

  for (const entry of rawPoints) {
    if (!isRecord(entry)) continue;
    const pointId = cleanText(entry.point_id, 40);
    const pointName = cleanText(entry.name, 120);
    if (!pointId || !pointName || seen.has(pointId)) continue;
    seen.add(pointId);
    points.push({
      pointId,
      pointName,
      pointContact: cleanText(entry.phone_number, 40),
      pointAddr1: cleanText(entry.address_1, 160),
      pointAddr2: cleanText(entry.address_2, 160),
      pointPostcode: cleanText(entry.postcode, 10),
      pointCity: cleanText(entry.city, 80),
      pointState: cleanText(entry.state, 40),
      priceSen: 0,
    });
  }

  return { ok: true, data: { points: points.slice(0, 30) } };
}

export async function openApiSubmitOrder(
  accessToken: string,
  input: EasyParcelOpenApiSubmitOrderInput,
  idempotencyKey: string,
  options?: EasyParcelFetchOptions & { apiBaseUrl?: string }
): Promise<EasyParcelApiResult<EasyParcelOpenApiSubmitOrderResult>> {
  const senderSubdivision = toMalaysiaIso3166Subdivision(input.senderState);
  const receiverSubdivision = toMalaysiaIso3166Subdivision(input.receiverState);
  if (!senderSubdivision || !receiverSubdivision) {
    return {
      ok: false,
      code: "UNSUPPORTED_DESTINATION",
      error: "Invalid sender or receiver Malaysian state code.",
      status: 422,
      retryable: false,
    };
  }

  const senderPhone = formatMalaysiaOpenApiPhone(input.senderPhone);
  const receiverPhone = formatMalaysiaOpenApiPhone(input.receiverPhone);
  if (!senderPhone || !receiverPhone) {
    return {
      ok: false,
      code: "INVALID_PHONE",
      error: "Valid Malaysian sender and receiver phone numbers are required.",
      status: 422,
      retryable: false,
    };
  }

  const weight = Math.max(0.1, Number(input.weightKg.toFixed(2)));
  const width = Math.max(1, Number(input.widthCm.toFixed(2)));
  const length = Math.max(1, Number(input.lengthCm.toFixed(2)));
  const height = Math.max(1, Number(input.heightCm.toFixed(2)));
  const qty = Math.max(1, Math.min(999, Math.round(input.quantity)));
  const totalValueMyr = Math.max(1, Number((input.valueSen / 100).toFixed(2)));

  const senderPayload: Record<string, unknown> = {
    name: input.senderName.trim().slice(0, 100),
    company: input.senderCompany.trim().slice(0, 100) || undefined,
    phone_number_country_code: "MY",
    phone_number: senderPhone,
    email: input.senderEmail?.trim() || undefined,
    address_1: input.senderAddr1.trim().slice(0, 160),
    address_2: input.senderAddr2.trim().slice(0, 160) || undefined,
    postcode: input.senderPostcode.trim(),
    city: input.senderCity.trim().slice(0, 80),
    subdivision_code: senderSubdivision,
    country_code: "MY",
  };
  if (input.senderPointCode && input.senderPointCode.trim()) {
    senderPayload.point_code = input.senderPointCode.trim();
  }

  const receiverPayload: Record<string, unknown> = {
    name: input.receiverName.trim().slice(0, 100),
    company: input.receiverCompany?.trim().slice(0, 100) || undefined,
    phone_number_country_code: "MY",
    phone_number: receiverPhone,
    email: input.receiverEmail?.trim() || undefined,
    address_1: input.receiverAddr1.trim().slice(0, 160),
    address_2: input.receiverAddr2.trim().slice(0, 160) || undefined,
    postcode: input.receiverPostcode.trim(),
    city: input.receiverCity.trim().slice(0, 80),
    subdivision_code: receiverSubdivision,
    country_code: "MY",
  };

  const res = await callEasyParcelOpenApi({
    accessToken,
    method: "POST",
    path: "/shipment/submit_orders",
    idempotencyKey,
    body: {
      shipment: [
        {
          reference: input.reference.trim().slice(0, 100),
          service_id: input.serviceId.trim(),
          collection_date: input.collectionDate,
          weight,
          height,
          length,
          width,
          item: [
            {
              content: input.content.trim().slice(0, 100) || "Bylianiesa Craft Supplies",
              weight,
              height,
              length,
              width,
              currency_code: "MYR",
              value: totalValueMyr,
              quantity: qty,
            },
          ],
          sender: senderPayload,
          receiver: receiverPayload,
        },
      ],
    },
    apiBaseUrl: options?.apiBaseUrl,
    options,
  });
  if (!res.ok) return res;

  const dataArr = Array.isArray(res.data.data) ? res.data.data : [];
  const orderEntry = isRecord(dataArr[0]) ? dataArr[0] : null;
  if (!orderEntry) {
    return {
      ok: false,
      code: "SUBMIT_ORDER_FAILED",
      error: cleanText(res.data.message, 240) || "EasyParcel returned an empty submit response.",
      status: 502,
      retryable: true,
    };
  }

  const shipmentsArr = Array.isArray(orderEntry.shipments)
    ? orderEntry.shipments
    : [];
  const firstShip = isRecord(shipmentsArr[0]) ? shipmentsArr[0] : null;
  if (!firstShip) {
    return {
      ok: false,
      code: "SUBMIT_ORDER_FAILED",
      error: cleanText(orderEntry.message, 240) || "No shipment record returned by EasyParcel.",
      status: 422,
      retryable: false,
    };
  }

  const shipStatus = cleanText(firstShip.status, 30).toLowerCase();
  if (shipStatus && shipStatus !== "success") {
    const errText =
      cleanText(firstShip.message, 240) ||
      cleanText(firstShip.error, 240) ||
      "EasyParcel rejected shipment submission.";
    const lowBalance = /insufficient|credit|balance|wallet/i.test(errText);
    const missingDropoff = /drop-?off point/i.test(errText);
    return {
      ok: false,
      code: lowBalance
        ? "INSUFFICIENT_CREDIT"
        : missingDropoff
          ? "DROPOFF_POINT_REQUIRED"
          : "SUBMIT_ORDER_REJECTED",
      error: errText,
      status: 422,
      retryable: lowBalance,
    };
  }

  const orderDetails = isRecord(orderEntry.order_details)
    ? orderEntry.order_details
    : null;
  const pricing = isRecord(firstShip.pricing_breakdown)
    ? firstShip.pricing_breakdown
    : isRecord(orderEntry.pricing_breakdown)
      ? orderEntry.pricing_breakdown
      : null;

  const orderNumber = cleanText(orderDetails?.order_number, 64);
  const shipmentNumber = cleanText(firstShip.shipment_number, 64);
  if (!orderNumber && !shipmentNumber) {
    return {
      ok: false,
      code: "SUBMIT_ORDER_MISSING_ID",
      error: "EasyParcel succeeded without returning an order or shipment number.",
      status: 502,
      retryable: false,
    };
  }

  const formats = isRecord(firstShip.awb_urls_by_format)
    ? firstShip.awb_urls_by_format
    : null;
  const awbLabelUrl =
    cleanSafeUrl(firstShip.awb_url) ||
    cleanSafeUrl(formats?.A6) ||
    cleanSafeUrl(formats?.A5) ||
    cleanSafeUrl(formats?.A4);

  return {
    ok: true,
    data: {
      orderNumber: orderNumber || shipmentNumber,
      shipmentNumber: shipmentNumber || orderNumber,
      awbNumber: cleanText(firstShip.awb_number, 80),
      awbLabelUrl,
      trackingUrl: cleanSafeUrl(firstShip.tracking_url),
      courierName: cleanText(firstShip.courier, 100),
      paidAmountSen: parseAmountToSen(pricing?.total_paid_amount),
    },
  };
}

export async function openApiGetShipmentDetails(
  accessToken: string,
  shipmentNumber: string,
  options?: EasyParcelFetchOptions & { apiBaseUrl?: string }
): Promise<EasyParcelApiResult<EasyParcelOpenApiShipmentDetails>> {
  const cleaned = shipmentNumber.trim();
  if (!cleaned) {
    return {
      ok: false,
      code: "MISSING_SHIPMENT_NUMBER",
      error: "shipment_number is required.",
      status: 400,
      retryable: false,
    };
  }

  const res = await callEasyParcelOpenApi({
    accessToken,
    method: "POST",
    path: "/shipment/details",
    body: { shipment_number: cleaned },
    apiBaseUrl: options?.apiBaseUrl,
    options,
  });
  if (!res.ok) return res;

  const dataArr = Array.isArray(res.data.data) ? res.data.data : [];
  const first = isRecord(dataArr[0]) ? dataArr[0] : null;
  if (!first) {
    return {
      ok: false,
      code: "SHIPMENT_NOT_FOUND",
      error: "EasyParcel returned no details for this shipment number.",
      status: 404,
      retryable: false,
    };
  }

  const details = isRecord(first.shipment_details) ? first.shipment_details : null;
  const courier = isRecord(first.courier) ? first.courier : null;
  const statusCode =
    typeof details?.shipment_status_code === "number"
      ? details.shipment_status_code
      : null;
  const shipmentStatus = cleanText(details?.shipment_status, 120);
  const awbNumber = cleanText(details?.awb_number, 80);

  return {
    ok: true,
    data: {
      shipmentNumber: cleanText(first.shipment_number, 64) || cleaned,
      orderNumber: cleanText(first.order_number, 64),
      statusCode,
      shipmentStatus,
      normalizedStatus: mapOpenApiShipmentStatusCode(
        statusCode,
        shipmentStatus,
        Boolean(awbNumber)
      ),
      awbNumber,
      awbLabelUrl: cleanSafeUrl(details?.awb_url),
      trackingUrl: cleanSafeUrl(details?.tracking_url),
      collectDate: cleanText(details?.coll_date, 30).slice(0, 10) || null,
      courierName: cleanText(courier?.courier_name, 100),
      serviceId: cleanText(courier?.service_id, 80),
    },
  };
}

export async function openApiGetTrackingStatus(
  accessToken: string,
  awbNumbers: string[],
  options?: EasyParcelFetchOptions & { apiBaseUrl?: string }
): Promise<EasyParcelApiResult<{ results: EasyParcelOpenApiTrackingResult[] }>> {
  const cleaned = awbNumbers
    .map((a) => a.trim())
    .filter(Boolean)
    .slice(0, 50);
  if (cleaned.length === 0) {
    return { ok: true, data: { results: [] } };
  }

  const res = await callEasyParcelOpenApi({
    accessToken,
    method: "POST",
    path: "/shipment/tracking_status",
    body: { awb_numbers: cleaned },
    apiBaseUrl: options?.apiBaseUrl,
    options,
  });
  if (!res.ok) return res;

  const dataObj = isRecord(res.data.data) ? res.data.data : null;
  const rawResults = Array.isArray(dataObj?.results) ? dataObj.results : [];
  const results: EasyParcelOpenApiTrackingResult[] = [];

  for (const entry of rawResults) {
    if (!isRecord(entry)) continue;
    if (cleanText(entry.status, 20).toLowerCase() === "error") continue;
    const awbNumber = cleanText(entry.awb_number, 80);
    if (!awbNumber) continue;

    const latestStatusCode =
      typeof entry.latest_shipment_status_code === "number"
        ? entry.latest_shipment_status_code
        : null;
    const latestStatus = cleanText(entry.latest_tracking_status, 240);
    const rawLog = Array.isArray(entry.status_log) ? entry.status_log : [];
    const events: EasyParcelTrackingEvent[] = [];

    for (const ev of rawLog) {
      if (!isRecord(ev)) continue;
      const status = cleanText(ev.tracking_status, 240);
      if (!status) continue;
      const rawDate = cleanText(ev.event_date, 40);
      let eventDate = rawDate;
      let eventTime = "";
      if (rawDate.includes("T")) {
        eventDate = rawDate.slice(0, 10);
        eventTime = rawDate.slice(11, 19);
      } else if (rawDate.includes(" ")) {
        const [d, t] = rawDate.split(" ");
        eventDate = d || rawDate;
        eventTime = t || "";
      }
      events.push({
        eventDate,
        eventTime,
        location: cleanText(ev.location, 160),
        status,
      });
    }

    results.push({
      awbNumber,
      shipmentNumber: cleanText(entry.shipment_number, 64),
      orderNumber: cleanText(entry.order_number, 64),
      latestStatusCode,
      latestStatus,
      latestEventDate: cleanText(entry.latest_event_date, 40),
      normalizedStatus: mapOpenApiShipmentStatusCode(
        latestStatusCode,
        latestStatus,
        true
      ),
      events,
    });
  }

  return { ok: true, data: { results } };
}

export async function openApiCancelShipment(
  accessToken: string,
  shipmentNumber: string,
  remark: string,
  options?: EasyParcelFetchOptions & { apiBaseUrl?: string }
): Promise<EasyParcelApiResult<EasyParcelOpenApiCancelResult>> {
  const cleaned = shipmentNumber.trim();
  if (!cleaned) {
    return {
      ok: false,
      code: "MISSING_SHIPMENT_NUMBER",
      error: "shipment_number is required for cancellation.",
      status: 400,
      retryable: false,
    };
  }

  const res = await callEasyParcelOpenApi({
    accessToken,
    method: "POST",
    path: "/shipment/cancel",
    body: {
      cancel_list: [
        {
          shipment_number: cleaned,
          remark: remark.trim().slice(0, 180) || "Cancelled by merchant admin",
        },
      ],
    },
    apiBaseUrl: options?.apiBaseUrl,
    options,
  });
  if (!res.ok) return res;

  const dataArr = Array.isArray(res.data.data) ? res.data.data : [];
  const first = isRecord(dataArr[0]) ? dataArr[0] : null;
  if (!first) {
    return {
      ok: false,
      code: "CANCEL_FAILED",
      error: cleanText(res.data.message, 240) || "EasyParcel returned no cancellation result.",
      status: 502,
      retryable: false,
    };
  }

  const okStatus = cleanText(first.status, 20).toLowerCase() === "success";
  const message =
    cleanText(first.message, 240) ||
    (okStatus ? "Shipment Cancelled" : "Shipment could not be cancelled.");

  if (!okStatus) {
    return {
      ok: false,
      code: "CANCEL_REJECTED",
      error: message,
      status: 422,
      retryable: false,
    };
  }

  return {
    ok: true,
    data: {
      shipmentNumber: cleanText(first.shipment_number, 64) || cleaned,
      cancelled: true,
      message,
    },
  };
}
