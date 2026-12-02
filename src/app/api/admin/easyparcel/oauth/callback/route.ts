import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getClientRateKey, requireAdminApiAuth } from "@/lib/adminAuth";
import { saveEasyParcelOAuthTokens } from "@/lib/easyparcelOAuthStorage";
import {
  EASYPARCEL_OAUTH_STATE_COOKIE,
  exchangeEasyParcelAuthorizationCode,
  getEasyParcelOAuthConfig,
  resolveEasyParcelAppOrigin,
  timingSafeStringEqual,
  verifySignedOAuthState,
} from "@/lib/easyparcelOpenApi";
import { recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

function redirectToAdmin(
  origin: string,
  status: "connected" | "error",
  reason?: string
): NextResponse {
  const target = new URL("/admin", origin);
  target.searchParams.set("tab", "easyparcel");
  target.searchParams.set("oauth", status);
  if (reason) {
    target.searchParams.set("reason", reason.slice(0, 180));
  }
  const res = NextResponse.redirect(target.toString(), { status: 302 });
  res.headers.set("Cache-Control", "no-store, max-age=0");
  res.cookies.delete({
    name: EASYPARCEL_OAUTH_STATE_COOKIE,
    path: "/api/admin/easyparcel/oauth",
  });
  return res;
}

export async function GET(req: Request) {
  const reqUrl = new URL(req.url);
  const origin = resolveEasyParcelAppOrigin(reqUrl.origin);
  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) {
    return redirectToAdmin(
      origin,
      "error",
      "Admin session with shipping permission is required to complete EasyParcel OAuth."
    );
  }

  const rate = await consumeRateLimit({
    namespace: "admin_easyparcel_oauth_callback",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 20,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return redirectToAdmin(origin, "error", "Too many OAuth callback attempts.");
  }

  const oauthError = reqUrl.searchParams.get("error")?.trim();
  const oauthErrorDesc = reqUrl.searchParams.get("error_description")?.trim();
  if (oauthError) {
    return redirectToAdmin(
      origin,
      "error",
      oauthErrorDesc || `EasyParcel authorization declined (${oauthError}).`
    );
  }

  const code = reqUrl.searchParams.get("code")?.trim() || "";
  const stateParam = reqUrl.searchParams.get("state")?.trim() || "";
  if (!code) {
    return redirectToAdmin(
      origin,
      "error",
      "EasyParcel callback did not return an authorization code."
    );
  }

  const cookieStore = await cookies();
  const cookieState =
    cookieStore.get(EASYPARCEL_OAUTH_STATE_COOKIE)?.value?.trim() || "";

  if (!cookieState || !stateParam || !timingSafeStringEqual(cookieState, stateParam)) {
    return redirectToAdmin(
      origin,
      "error",
      "OAuth state mismatch (CSRF protection). Please click Connect EasyParcel again."
    );
  }

  const verifiedState = verifySignedOAuthState(stateParam);
  if (!verifiedState.ok) {
    return redirectToAdmin(origin, "error", verifiedState.error);
  }

  if (!timingSafeStringEqual(verifiedState.payload.actor, auth.username)) {
    return redirectToAdmin(
      origin,
      "error",
      "OAuth callback admin user does not match the session that initiated the connection."
    );
  }

  const config = getEasyParcelOAuthConfig(origin);
  if (!config.configured) {
    return redirectToAdmin(
      origin,
      "error",
      "EASYPARCEL_CLIENT_ID and EASYPARCEL_CLIENT_SECRET are not configured."
    );
  }

  const redirectUri = verifiedState.payload.redirectUri || config.redirectUri;
  const exchanged = await exchangeEasyParcelAuthorizationCode({
    config,
    code,
    redirectUri,
    state: stateParam,
  });

  if (!exchanged.ok) {
    await recordAdminActivity({
      actor: auth.username,
      action: "easyparcel.oauth.connect_failed",
      targetType: "easyparcel_oauth",
      targetId: "default",
      details: {
        environment: verifiedState.payload.env,
        code: exchanged.code,
        error: exchanged.error,
      },
    });
    return redirectToAdmin(origin, "error", exchanged.error);
  }

  const saved = await saveEasyParcelOAuthTokens({
    environment: verifiedState.payload.env,
    redirectUri,
    tokenResponse: exchanged.data,
    actor: auth.username,
    isRefresh: false,
  });

  if (!saved.ok) {
    return redirectToAdmin(origin, "error", saved.error);
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "easyparcel.oauth.connected",
    targetType: "easyparcel_oauth",
    targetId: "default",
    details: {
      environment: verifiedState.payload.env,
      expiresAt: exchanged.data.expiresAt,
      redirectUri,
    },
  });

  return redirectToAdmin(origin, "connected");
}
