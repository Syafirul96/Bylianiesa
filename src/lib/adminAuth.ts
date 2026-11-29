import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  isAdminConfigured,
  roleHasPermission,
  verifySessionToken,
  type AdminPermission,
  type AdminRole,
} from "./adminAuthCore";
import { ensureNeonSchema, getNeonConnectionString } from "./neonDb";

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
  recordLoginFailure,
  roleHasPermission,
  verifyAdminCredentials,
  verifyPasswordScrypt,
  verifySameOrigin,
  verifySessionToken,
  type AdminPermission,
  type AdminRole,
} from "./adminAuthCore";

const localRevokedJtis = new Map<string, number>();

export async function revokeAdminSessionToken(
  rawToken: string | undefined | null
): Promise<void> {
  const verified = verifySessionToken(rawToken);
  if (!verified.valid) return;

  localRevokedJtis.set(verified.jti, verified.exp * 1000);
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
    // Keep local revocation active even if DB is momentarily unreachable
  }
}

async function isJtiRevoked(jti: string): Promise<boolean> {
  const localExp = localRevokedJtis.get(jti);
  if (localExp && localExp > Date.now()) {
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
    return false;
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
  if (await isJtiRevoked(verified.jti)) {
    return { authenticated: false, username: null, role: null, configured: true };
  }
  return {
    authenticated: true,
    username: verified.username,
    role: verified.role,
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
            "Admin security environment variables are not configured (ADMIN_PASSWORD / ADMIN_SESSION_SECRET).",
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

export function noStoreJson(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit
): NextResponse {
  const headers = new Headers(extraHeaders);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  return NextResponse.json(data, { status, headers });
}
