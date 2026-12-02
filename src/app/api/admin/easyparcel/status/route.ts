import { getClientRateKey, noStoreJson, requireAdminApiAuth } from "@/lib/adminAuth";
import {
  checkEasyParcelCreditBalance,
  classifyEasyParcelConnectionState,
  isEasyParcelSenderConfiguredForBooking,
  isEasyParcelSenderConfiguredForQuoting,
  resolveEffectiveOriginForSettings,
  type EasyParcelConnectionState,
} from "@/lib/easyparcel";
import { withEasyParcelOAuthToken } from "@/lib/easyparcelOAuthStorage";
import {
  openApiGetWalletBalance,
  resolveEasyParcelAppOrigin,
} from "@/lib/easyparcelOpenApi";
import {
  getEasyParcelDiagnostics,
  getEasyParcelSettings,
  listProductsMissingParcelSpecs,
  resolveEasyParcelActiveAuthMode,
} from "@/lib/easyparcelStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_easyparcel_status",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many EasyParcel status checks. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const originUrl = resolveEasyParcelAppOrigin(new URL(req.url).origin);
  const [authMode, settings, missingParcelSpecs, diagnostics] = await Promise.all([
    resolveEasyParcelActiveAuthMode(originUrl),
    getEasyParcelSettings(),
    listProductsMissingParcelSpecs(),
    getEasyParcelDiagnostics(),
  ]);

  let apiHost = "api.easyparcel.com";
  let creditBalanceMyr: string | null = null;
  let creditBalanceSen: number | null = null;
  let freeCreditMyr: string | null = null;
  let freeCreditSen: number | null = null;
  let currency = "MYR";
  let connectionError: string | null = null;
  let connectionState: EasyParcelConnectionState = "not_configured";

  if (authMode.mode === "oauth") {
    apiHost = "api.easyparcel.com";
    const walletRes = await withEasyParcelOAuthToken(
      ({ accessToken, apiBaseUrl }) =>
        openApiGetWalletBalance(accessToken, { apiBaseUrl }),
      originUrl
    );
    if (walletRes.ok) {
      connectionState = "connected";
      creditBalanceMyr = walletRes.data.balanceMyr;
      creditBalanceSen = walletRes.data.balanceSen;
      freeCreditMyr = walletRes.data.freeCreditMyr;
      freeCreditSen = walletRes.data.freeCreditSen;
      currency = walletRes.data.currency || "MYR";
    } else if (
      walletRes.status === 401 ||
      walletRes.code.includes("UNAUTHORIZED") ||
      walletRes.code.includes("AUTH")
    ) {
      connectionState = "auth_failed";
      connectionError = walletRes.error;
    } else {
      connectionState = "api_unavailable";
      connectionError = walletRes.error;
    }
  } else if (authMode.mode === "oauth_disconnected") {
    apiHost = "api.easyparcel.com";
    connectionState = "not_configured";
    connectionError =
      authMode.oauth.lastError ||
      "EasyParcel OAuth 2.0 credentials are ready. Click Connect EasyParcel to authorize your Sandbox or Live account.";
  } else if (authMode.mode === "legacy_api_key") {
    const config = authMode.legacyConfig;
    try {
      apiHost = new URL(config.baseUrl).hostname;
    } catch {
      apiHost = "demo.connect.easyparcel.my";
    }
    const balRes = await checkEasyParcelCreditBalance(config);
    if (balRes.ok) {
      creditBalanceMyr = balRes.data.balanceMyr;
      creditBalanceSen = balRes.data.balanceSen;
      currency = balRes.data.currency || "MYR";
    } else {
      connectionError = balRes.error;
    }
    connectionState = classifyEasyParcelConnectionState(config, balRes);
  } else {
    connectionState = "not_configured";
    connectionError =
      "Set EASYPARCEL_CLIENT_ID and EASYPARCEL_CLIENT_SECRET in server environment variables to activate EasyParcel OAuth 2.0.";
  }

  const effectiveOrigin = resolveEffectiveOriginForSettings(settings);
  const oauthSummary =
    authMode.mode === "oauth" || authMode.mode === "oauth_disconnected"
      ? authMode.oauth
      : null;

  return noStoreJson(
    {
      ok: true,
      checkedAt: new Date().toISOString(),
      status: {
        authMode: authMode.mode,
        configured:
          authMode.mode === "oauth" ||
          authMode.mode === "oauth_disconnected" ||
          authMode.mode === "legacy_api_key",
        env: authMode.env,
        apiHost,
        connected: connectionState === "connected",
        connectionState,
        creditBalanceMyr,
        creditBalanceSen,
        freeCreditMyr,
        freeCreditSen,
        currency,
        connectionError,
        fulfilmentMode: effectiveOrigin.fulfilmentMode,
        effectiveOriginPostcode: effectiveOrigin.postcode,
        effectiveOriginCity: effectiveOrigin.city,
        effectiveOriginState: effectiveOrigin.state,
        senderReadyForQuoting: isEasyParcelSenderConfiguredForQuoting(settings),
        senderReadyForBooking: isEasyParcelSenderConfiguredForBooking(settings),
        remoteCancelSupported: authMode.mode === "oauth",
        oauth: oauthSummary
          ? {
              configured: oauthSummary.oauthConfigured,
              connected: oauthSummary.connected,
              environment: oauthSummary.environment,
              apiVersion: oauthSummary.apiVersion,
              redirectUri: oauthSummary.redirectUri,
              accountName: oauthSummary.accountName,
              accountType: oauthSummary.accountType,
              connectedBy: oauthSummary.connectedBy,
              connectedAt: oauthSummary.connectedAt,
              accessTokenExpiresAt: oauthSummary.accessTokenExpiresAt,
              refreshTokenExpiresAt: oauthSummary.refreshTokenExpiresAt,
              lastRefreshedAt: oauthSummary.lastRefreshedAt,
              lastError: oauthSummary.lastError,
            }
          : null,
        diagnostics: diagnostics ?? null,
      },
      settings,
      productsMissingParcelSpecs: missingParcelSpecs,
    },
    200
  );
}
