import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  isAdminConfigured,
  verifySessionToken,
} from "./adminAuthCore";

export {
  ADMIN_SESSION_COOKIE,
  SESSION_COOKIE_MAX_AGE,
  checkLoginRateLimit,
  clearLoginFailures,
  createSessionToken,
  getClientRateKey,
  isAdminConfigured,
  isHttpsRequest,
  recordLoginFailure,
  verifyAdminCredentials,
  verifySameOrigin,
  verifySessionToken,
} from "./adminAuthCore";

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

export function noStoreJson(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit
): NextResponse {
  const headers = new Headers(extraHeaders);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  return NextResponse.json(data, { status, headers });
}
