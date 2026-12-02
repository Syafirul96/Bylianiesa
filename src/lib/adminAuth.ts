import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  isAdminConfigured,
  isAdminRole,
  roleHasPermission,
  verifySessionToken,
  type AdminPermission,
  type AdminRole,
} from "./adminAuthCore";
import { ensureNeonSchema, getNeonConnectionString } from "./neonDb";
import { isDistributedJtiRevoked, revokeDistributedJti } from "./rateLimit";

export {
  ADMIN_ROLE_PERMISSIONS,
  ADMIN_SESSION_COOKIE,
  SESSION_COOKIE_MAX_AGE,
  checkLoginRateLimit,
  clearLoginFailures,
  createSessionToken,
  getClientRateKey,
  hashPasswordScrypt,
  isAdminConfigured,
  isAdminRole,
  isHttpsRequest,
  isPlaintextAdminPasswordFallbackActive,
  isSessionSecretStrong,
  isUsingHashedAdminPassword,
  recordLoginFailure,
  roleHasPermission,
  verifyAdminCredentials,
  verifyPasswordScrypt,
  verifySameOrigin,
  verifySessionToken,
  type AdminPermission,
  type AdminRole,
  type AdminSessionSource,
} from "./adminAuthCore";

const localRevokedJtis = new Map<string, number>();

export async function revokeAdminSessionToken(
  rawToken: string | undefined | null
): Promise<void> {
  const verified = verifySessionToken(rawToken);
  if (!verified.valid) return;

  localRevokedJtis.set(verified.jti, verified.exp * 1000);
  const ttlSec = Math.max(60, verified.exp - Math.floor(Date.now() / 1000));
  await revokeDistributedJti(verified.jti, ttlSec).catch(() => {});

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return;
  try {
    const sql = await ensureNeonSchema(neonUrl);
    const expiresIso = new Date(verified.exp * 1000).toISOString();
    await sql`
      INSERT INTO revoked_admin_tokens (jti, expires_at)
      VALUES (${verified.jti}, ${expiresIso}::timestamptz)
      ON CONFLICT (jti) DO NOTHING
    `;
    // Opportunistic cleanup of expired revocation entries
    await sql`DELETE FROM revoked_admin_tokens WHERE expires_at < NOW()`;
  } catch {
    // Local + Upstash revocation remain active even if DB is momentarily unreachable
  }
}

async function isJtiRevoked(
  jti: string,
  allowDbDegradedSurvival: boolean
): Promise<boolean> {
  const localExp = localRevokedJtis.get(jti);
  if (localExp && localExp > Date.now()) {
    return true;
  }
  if (await isDistributedJtiRevoked(jti).catch(() => false)) {
    return true;
  }
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) return false;
  try {
    const sql = await ensureNeonSchema(neonUrl);
    const rows = (await sql`
      SELECT jti FROM revoked_admin_tokens
      WHERE jti = ${jti} AND expires_at > NOW()
      LIMIT 1
    `) as Array<{ jti?: string }>;
    return rows.length > 0;
  } catch {
    // Env super_admin retains diagnostic access during a Neon outage while DB-backed sessions fail closed
    return !allowDbDegradedSurvival;
  }
}

export async function getAdminSession(): Promise<{
  authenticated: boolean;
  username: string | null;
  role: AdminRole | null;
  configured: boolean;
}> {
  const configured = isAdminConfigured();
  if (!configured) {
    return { authenticated: false, username: null, role: null, configured: false };
  }
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const verified = verifySessionToken(rawToken);
  if (!verified.valid) {
    return { authenticated: false, username: null, role: null, configured: true };
  }
  const allowDbDegradedSurvival =
    verified.source === "env" && verified.role === "super_admin";
  if (await isJtiRevoked(verified.jti, allowDbDegradedSurvival)) {
    return { authenticated: false, username: null, role: null, configured: true };
  }

  let effectiveRole: AdminRole = verified.role;
  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const rows = (await sql`
        SELECT role, active, COALESCE(token_version, 1) AS token_version FROM admin_users
        WHERE LOWER(username) = LOWER(${verified.username})
        LIMIT 1
      `) as Array<{ role?: string; active?: boolean; token_version?: number }>;

      if (rows.length > 0) {
        const dbTokenVersion = Math.max(1, Number(rows[0].token_version ?? 1));
        if (
          !rows[0].active ||
          !isAdminRole(rows[0].role) ||
          (verified.source === "db" && verified.tokenVersion < dbTokenVersion)
        ) {
          return { authenticated: false, username: null, role: null, configured: true };
        }
        effectiveRole = rows[0].role;
      } else if (verified.source === "db") {
        // DB-backed user was deleted after token issuance
        return { authenticated: false, username: null, role: null, configured: true };
      }
    } catch {
      if (!allowDbDegradedSurvival) {
        return { authenticated: false, username: null, role: null, configured: true };
      }
    }
  }

  return {
    authenticated: true,
    username: verified.username,
    role: effectiveRole,
    configured: true,
  };
}

export async function requireAdminApiAuth(
  requiredPermission?: AdminPermission
): Promise<
  | { ok: true; username: string; role: AdminRole }
  | { ok: false; response: NextResponse }
> {
  const session = await getAdminSession();
  if (!session.configured) {
    return {
      ok: false,
      response: noStoreJson(
        {
          error:
            "Admin security environment variables are not configured (ADMIN_PASSWORD_HASH and ADMIN_SESSION_SECRET).",
        },
        503
      ),
    };
  }
  if (!session.authenticated || !session.username || !session.role) {
    return {
      ok: false,
      response: noStoreJson({ error: "Admin session is invalid or expired." }, 401),
    };
  }
  if (requiredPermission && !roleHasPermission(session.role, requiredPermission)) {
    return {
      ok: false,
      response: noStoreJson(
        {
          error: `Your admin role (${session.role}) does not have permission for this action (${requiredPermission}).`,
        },
        403
      ),
    };
  }
  return { ok: true, username: session.username, role: session.role };
}

export async function readJsonBodyWithLimit(
  req: Request,
  maxBytes = 100_000
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response: NextResponse }
> {
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return {
      ok: false,
      response: noStoreJson({ ok: false, error: "Request payload is too large." }, 413),
    };
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return {
      ok: false,
      response: noStoreJson({ ok: false, error: "Unable to read request body." }, 400),
    };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return {
      ok: false,
      response: noStoreJson({ ok: false, error: "Request payload is too large." }, 413),
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      response: noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400),
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      response: noStoreJson({ ok: false, error: "Invalid request payload." }, 400),
    };
  }

  return { ok: true, data: parsed as Record<string, unknown> };
}

export function noStoreJson(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit
): NextResponse {
  const headers = new Headers(extraHeaders);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  return NextResponse.json(data, { status, headers });
}
