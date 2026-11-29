import crypto from "node:crypto";

export const ADMIN_SESSION_COOKIE = "bylianiesa_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export type AdminRole =
  | "super_admin"
  | "operations"
  | "finance"
  | "content_editor";

export type AdminPermission =
  | "dashboard:read"
  | "analytics:read"
  | "products:write"
  | "categories:write"
  | "inventory:write"
  | "orders:read"
  | "orders:write"
  | "customers:read"
  | "customers:write"
  | "transactions:read"
  | "transactions:reconcile"
  | "shipping:write"
  | "promotions:write"
  | "content:write"
  | "payment_settings:read"
  | "system:read"
  | "users:manage"
  | "storage:manage";

export const ADMIN_ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  super_admin: [
    "dashboard:read",
    "analytics:read",
    "products:write",
    "categories:write",
    "inventory:write",
    "orders:read",
    "orders:write",
    "customers:read",
    "customers:write",
    "transactions:read",
    "transactions:reconcile",
    "shipping:write",
    "promotions:write",
    "content:write",
    "payment_settings:read",
    "system:read",
    "users:manage",
    "storage:manage",
  ],
  operations: [
    "dashboard:read",
    "analytics:read",
    "products:write",
    "categories:write",
    "inventory:write",
    "orders:read",
    "orders:write",
    "customers:read",
    "customers:write",
    "shipping:write",
    "promotions:write",
  ],
  finance: [
    "dashboard:read",
    "analytics:read",
    "orders:read",
    "customers:read",
    "transactions:read",
    "transactions:reconcile",
    "payment_settings:read",
    "system:read",
  ],
  content_editor: [
    "dashboard:read",
    "products:write",
    "categories:write",
    "promotions:write",
    "content:write",
  ],
};

export function isAdminRole(raw: unknown): raw is AdminRole {
  return (
    raw === "super_admin" ||
    raw === "operations" ||
    raw === "finance" ||
    raw === "content_editor"
  );
}

export function roleHasPermission(
  role: AdminRole,
  permission: AdminPermission
): boolean {
  return ADMIN_ROLE_PERMISSIONS[role].includes(permission);
}

interface SessionPayload {
  sub: string;
  role: AdminRole;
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

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, Buffer.from(salt, "hex"), 64);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export function verifyPasswordScrypt(
  password: string,
  encodedHash: string
): boolean {
  if (!password || !encodedHash.startsWith("scrypt$")) return false;
  const parts = encodedHash.split("$");
  if (parts.length !== 3 || !parts[1] || !parts[2]) return false;
  try {
    const salt = Buffer.from(parts[1], "hex");
    const expectedDerived = Buffer.from(parts[2], "hex");
    const actualDerived = crypto.scryptSync(password, salt, expectedDerived.length);
    if (actualDerived.length !== expectedDerived.length) return false;
    return crypto.timingSafeEqual(actualDerived, expectedDerived);
  } catch {
    return false;
  }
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
    passwordMatches = verifyPasswordScrypt(password, hashEnv);
  } else if (plainEnv) {
    passwordMatches = timingSafeEqualString(password, plainEnv);
  }

  return userMatches && passwordMatches;
}

export function createSessionToken(
  username: string,
  role: AdminRole = "super_admin"
): string {
  const secret = getSessionSecret();
  if (secret.length < 16) {
    throw new Error("ADMIN_SESSION_SECRET is not configured");
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: username,
    role,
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
):
  | { valid: true; username: string; role: AdminRole; exp: number; jti: string }
  | { valid: false } {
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
      typeof decoded.jti !== "string" ||
      !decoded.jti ||
      decoded.exp <= nowSec ||
      decoded.iat > nowSec + 60
    ) {
      return { valid: false };
    }
    const role: AdminRole = isAdminRole(decoded.role)
      ? decoded.role
      : "super_admin";
    return {
      valid: true,
      username: decoded.sub,
      role,
      exp: decoded.exp,
      jti: decoded.jti,
    };
  } catch {
    return { valid: false };
  }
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
  if (secFetchSite) {
    const lower = secFetchSite.toLowerCase();
    if (lower === "cross-site") {
      return false;
    }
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

  // When both Origin and Referer are omitted, only allow same-origin or direct non-browser calls
  // without hostile Sec-Fetch-Site headers.
  if (secFetchSite && secFetchSite.toLowerCase() !== "same-origin" && secFetchSite.toLowerCase() !== "none") {
    return false;
  }

  return true;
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
