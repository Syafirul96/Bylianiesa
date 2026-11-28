import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const ADMIN_SESSION_COOKIE = "bylianiesa_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

interface SessionPayload {
  sub: string;
  iat: number;
  exp: number;
  jti: string;
}

interface RateRecord {
  failures: number[];
  lockedUntil: number;
}

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 8;
const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_TRACKED_KEYS = 500;

const loginRateMap = new Map<string, RateRecord>();

function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function timingSafeEqualString(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

function getSessionSecret(): string {
  return (process.env.ADMIN_SESSION_SECRET || "").trim();
}

function getConfiguredUsername(): string {
  return (process.env.ADMIN_USERNAME || "admin").trim() || "admin";
}

export function isAdminConfigured(): boolean {
  const secret = getSessionSecret();
  const hasPassword = Boolean(
    (process.env.ADMIN_PASSWORD_HASH || "").trim() ||
      (process.env.ADMIN_PASSWORD || "").trim()
  );
  return secret.length >= 16 && hasPassword;
}

export function verifyAdminCredentials(
  username: string,
  password: string
): boolean {
  if (!isAdminConfigured()) return false;
  if (!username || !password || username.length > 120 || password.length > 256) {
    return false;
  }

  const expectedUser = getConfiguredUsername();
  const userMatches = timingSafeEqualString(username.trim(), expectedUser);

  const hashEnv = (process.env.ADMIN_PASSWORD_HASH || "").trim();
  const plainEnv = (process.env.ADMIN_PASSWORD || "").trim();

  let passwordMatches = false;
  if (hashEnv.startsWith("scrypt$")) {
    const parts = hashEnv.split("$");
    if (parts.length === 3 && parts[1] && parts[2]) {
      try {
        const salt = Buffer.from(parts[1], "hex");
        const expectedDerived = Buffer.from(parts[2], "hex");
        const actualDerived = crypto.scryptSync(password, salt, expectedDerived.length);
        if (actualDerived.length === expectedDerived.length) {
          passwordMatches = crypto.timingSafeEqual(actualDerived, expectedDerived);
        }
      } catch {
        passwordMatches = false;
      }
    }
  } else if (plainEnv) {
    passwordMatches = timingSafeEqualString(password, plainEnv);
  }

  return userMatches && passwordMatches;
}

export function createSessionToken(username: string): string {
  const secret = getSessionSecret();
  if (secret.length < 16) {
    throw new Error("ADMIN_SESSION_SECRET is not configured");
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: username,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
    jti: crypto.randomBytes(12).toString("hex"),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload, "utf8")
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(
  token: string | undefined | null
): { valid: true; username: string; exp: number } | { valid: false } {
  if (!token || !isAdminConfigured()) return { valid: false };
  const parts = token.split(".");
  if (parts.length !== 2) return { valid: false };
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return { valid: false };

  const secret = getSessionSecret();
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload, "utf8")
    .digest("base64url");

  const sigA = Buffer.from(providedSig, "utf8");
  const sigB = Buffer.from(expectedSig, "utf8");
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return { valid: false };
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<SessionPayload>;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      typeof decoded.sub !== "string" ||
      !decoded.sub ||
      typeof decoded.iat !== "number" ||
      typeof decoded.exp !== "number" ||
      decoded.exp <= nowSec ||
      decoded.iat > nowSec + 60
    ) {
      return { valid: false };
    }
    return { valid: true, username: decoded.sub, exp: decoded.exp };
  } catch {
    return { valid: false };
  }
}

export async function getAdminSession(): Promise<{
  authenticated: boolean;
  username: string | null;
  configured: boolean;
}> {
  const configured = isAdminConfigured();
  if (!configured) {
    return { authenticated: false, username: null, configured: false };
  }
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const verified = verifySessionToken(rawToken);
  if (!verified.valid) {
    return { authenticated: false, username: null, configured: true };
  }
  return {
    authenticated: true,
    username: verified.username,
    configured: true,
  };
}

export async function requireAdminApiAuth(): Promise<
  | { ok: true; username: string }
  | { ok: false; response: NextResponse }
> {
  const session = await getAdminSession();
  if (!session.configured) {
    return {
      ok: false,
      response: noStoreJson(
        {
          error:
            "Admin security environment variables are not configured (ADMIN_PASSWORD / ADMIN_SESSION_SECRET).",
        },
        503
      ),
    };
  }
  if (!session.authenticated || !session.username) {
    return {
      ok: false,
      response: noStoreJson({ error: "Admin session is invalid or expired." }, 401),
    };
  }
  return { ok: true, username: session.username };
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) {
    return proto.split(",")[0].trim().toLowerCase() === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

export function verifySameOrigin(req: Request): boolean {
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite.toLowerCase() === "cross-site") {
    return false;
  }

  const host = (
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  if (!host) return false;

  const origin = req.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }

  return true;
}

export function noStoreJson(data: unknown, status = 200, extraHeaders?: HeadersInit): NextResponse {
  const headers = new Headers(extraHeaders);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  return NextResponse.json(data, { status, headers });
}

export function getClientRateKey(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0].trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "local";
}

export function checkLoginRateLimit(key: string): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const record = loginRateMap.get(key);
  if (!record) return { allowed: true, retryAfterSec: 0 };

  if (record.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((record.lockedUntil - now) / 1000)),
    };
  }

  const recent = record.failures.filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (recent.length === 0) {
    loginRateMap.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  record.failures = recent;
  record.lockedUntil = 0;
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  if (loginRateMap.size >= MAX_TRACKED_KEYS && !loginRateMap.has(key)) {
    const oldestKey = loginRateMap.keys().next().value;
    if (oldestKey) loginRateMap.delete(oldestKey);
  }

  const existing = loginRateMap.get(key) ?? { failures: [], lockedUntil: 0 };
  const recent = existing.failures.filter((ts) => now - ts < LOGIN_WINDOW_MS);
  recent.push(now);
  const lockedUntil = recent.length >= MAX_LOGIN_FAILURES ? now + LOCKOUT_MS : 0;
  loginRateMap.set(key, { failures: recent, lockedUntil });
}

export function clearLoginFailures(key: string): void {
  loginRateMap.delete(key);
}

export const SESSION_COOKIE_MAX_AGE = SESSION_TTL_SECONDS;
