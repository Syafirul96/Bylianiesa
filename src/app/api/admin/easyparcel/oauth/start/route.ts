import { NextResponse } from "next/server";
import { getClientRateKey, noStoreJson, requireAdminApiAuth } from "@/lib/adminAuth";
import {
  buildEasyParcelAuthorizeUrl,
  createSignedOAuthState,
  EASYPARCEL_OAUTH_STATE_COOKIE,
  getEasyParcelOAuthConfig,
  resolveEasyParcelAppOrigin,
  type EasyParcelOAuthEnvironment,
} from "@/lib/easyparcelOpenApi";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_easyparcel_oauth_start",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 20,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many OAuth connection attempts. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const reqUrl = new URL(req.url);
  const envParam = reqUrl.searchParams.get("env")?.trim().toLowerCase();
  const requestedEnv: EasyParcelOAuthEnvironment =
    envParam === "live" ? "live" : "sandbox";

  const origin = resolveEasyParcelAppOrigin(reqUrl.origin);
  const config = getEasyParcelOAuthConfig(origin);
  if (!config.configured) {
    return noStoreJson(
      {
        ok: false,
        code: "OAUTH_NOT_CONFIGURED",
        error:
          "EASYPARCEL_CLIENT_ID and EASYPARCEL_CLIENT_SECRET are not configured on the server.",
      },
      503
    );
  }

  const { state } = createSignedOAuthState({
    env: requestedEnv,
    actor: auth.username,
    redirectUri: config.redirectUri,
  });

  const authorizeUrl = buildEasyParcelAuthorizeUrl({
    clientId: config.clientId,
    redirectUri: config.redirectUri,
    state,
  });

  const isHttps = origin.startsWith("https://") || process.env.NODE_ENV === "production";
  const response = NextResponse.redirect(authorizeUrl, { status: 302 });
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.cookies.set(EASYPARCEL_OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/api/admin/easyparcel/oauth",
    maxAge: 600,
  });

  return response;
}
