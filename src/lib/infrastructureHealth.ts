import {
  getBayarcashServerConfig,
  probeBayarcashHealth,
} from "@/lib/bayarcash";
import {
  checkEasyParcelCreditBalance,
  isEasyParcelSenderConfiguredForBooking,
} from "@/lib/easyparcel";
import { openApiGetWalletBalance } from "@/lib/easyparcelOpenApi";
import { withEasyParcelOAuthToken } from "@/lib/easyparcelOAuthStorage";
import {
  getEasyParcelSettings,
  resolveEasyParcelActiveAuthMode,
} from "@/lib/easyparcelStorage";
import { pingNeon } from "@/lib/neonDb";
import { getCircuitBreakerSnapshot } from "@/lib/resilientClient";
import { getSiteUrl } from "@/lib/siteUrl";
import { getEffectiveMaintenanceState } from "@/lib/storeSettingsStorage";
import { pingUpstash } from "@/lib/upstashClient";

export type InfrastructureStatus =
  | "operational"
  | "degraded"
  | "unavailable"
  | "not_configured";

export type InfrastructureId =
  | "vercel"
  | "neon"
  | "upstash"
  | "bayarcash"
  | "easyparcel";

export interface InfrastructureCheckResult {
  id: InfrastructureId;
  name: string;
  role: string;
  critical: boolean;
  status: InfrastructureStatus;
  checkedAt: string;
  latencyMs: number | null;
  diagnostics: Record<string, string | number | boolean | null>;
  error: string | null;
  recoveryGuidance: string | null;
}

export function computeOverallHealthStatus(
  items: InfrastructureCheckResult[]
): InfrastructureStatus {
  const criticalItems = items.filter((item) => item.critical);
  if (criticalItems.some((item) => item.status === "unavailable")) {
    return "unavailable";
  }
  if (
    criticalItems.some(
      (item) => item.status === "degraded" || item.status === "not_configured"
    )
  ) {
    return "degraded";
  }
  if (
    items.some(
      (item) => item.status === "unavailable" || item.status === "degraded"
    )
  ) {
    return "degraded";
  }
  return "operational";
}

export async function checkVercelInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const siteUrl = getSiteUrl();
  const maintenance = await getEffectiveMaintenanceState().catch(() => ({
    enabled: false,
    source: "off" as const,
  }));
  const vercelEnv = (process.env.VERCEL_ENV || process.env.NODE_ENV || "development").trim();
  const region = (process.env.VERCEL_REGION || "local").trim();
  const status: InfrastructureStatus =
    vercelEnv === "production" && !siteUrl ? "degraded" : "operational";

  return {
    id: "vercel",
    name: "Vercel Application Runtime",
    role: "Next.js storefront, APIs, routing, and server-side business logic",
    critical: true,
    status,
    checkedAt,
    latencyMs: 0,
    diagnostics: {
      environment: vercelEnv,
      region,
      nodeVersion: process.version,
      canonicalUrlConfigured: Boolean(siteUrl),
      canonicalUrl: siteUrl || null,
      maintenanceMode: maintenance.enabled,
      maintenanceSource: maintenance.source,
    },
    error:
      status === "degraded"
        ? "NEXT_PUBLIC_SITE_URL is not configured for production canonical & callback URLs."
        : null,
    recoveryGuidance:
      status === "degraded"
        ? "Set NEXT_PUBLIC_SITE_URL=https://bylianiesa.vercel.app in Vercel Project Settings."
        : null,
  };
}

export async function checkNeonInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const ping = await pingNeon(4_000);

  if (!ping.configured) {
    return {
      id: "neon",
      name: "Neon PostgreSQL",
      role: "Primary Source of Truth for catalog, orders, payments, inventory, customers, and logs",
      critical: true,
      status: "not_configured",
      checkedAt,
      latencyMs: null,
      diagnostics: {
        configured: false,
        host: null,
        envSource: null,
      },
      error: "DATABASE_URL is not set.",
      recoveryGuidance:
        "Configure DATABASE_URL in Vercel or .env.local with your Neon pooled PostgreSQL connection string.",
    };
  }

  if (!ping.connected) {
    return {
      id: "neon",
      name: "Neon PostgreSQL",
      role: "Primary Source of Truth for catalog, orders, payments, inventory, customers, and logs",
      critical: true,
      status: "unavailable",
      checkedAt,
      latencyMs: ping.latencyMs ?? null,
      diagnostics: {
        configured: true,
        host: ping.host ?? null,
        envSource: ping.source ?? null,
      },
      error: ping.error || "Unable to reach Neon PostgreSQL.",
      recoveryGuidance:
        "Check Neon console compute status, verify DATABASE_URL credentials and SSL mode, and confirm Neon free-tier compute quota.",
    };
  }

  const slow = typeof ping.latencyMs === "number" && ping.latencyMs > 2_000;
  return {
    id: "neon",
    name: "Neon PostgreSQL",
    role: "Primary Source of Truth for catalog, orders, payments, inventory, customers, and logs",
    critical: true,
    status: slow ? "degraded" : "operational",
    checkedAt,
    latencyMs: ping.latencyMs ?? null,
    diagnostics: {
      configured: true,
      host: ping.host ?? null,
      envSource: ping.source ?? null,
      probe: "SELECT 1",
    },
    error: slow ? `High database latency detected (${ping.latencyMs}ms).` : null,
    recoveryGuidance: slow
      ? "Neon compute may be waking from scale-to-zero suspend. Re-check in a few seconds."
      : null,
  };
}

export async function checkUpstashInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const ping = await pingUpstash(2_500);

  if (!ping.configured) {
    return {
      id: "upstash",
      name: "Upstash Redis",
      role: "Catalog caching, distributed rate limiting, and short-lived checkout locks",
      critical: false,
      status: "not_configured",
      checkedAt,
      latencyMs: null,
      diagnostics: {
        configured: false,
        host: ping.host ?? null,
        circuitState: ping.circuit.state,
        fallbackActive: "PostgreSQL primary + bounded in-memory rate limits",
      },
      error: ping.error ?? null,
      recoveryGuidance:
        "Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to enable distributed caching and rate limiting.",
    };
  }

  if (!ping.connected) {
    return {
      id: "upstash",
      name: "Upstash Redis",
      role: "Catalog caching, distributed rate limiting, and short-lived checkout locks",
      critical: false,
      status: "unavailable",
      checkedAt,
      latencyMs: ping.latencyMs ?? null,
      diagnostics: {
        configured: true,
        host: ping.host ?? null,
        circuitState: ping.circuit.state,
        fallbackActive: "Catalog bypasses cache safely; rate limits use bounded local memory",
      },
      error: ping.error || "Upstash PING failed.",
      recoveryGuidance:
        "Verify Upstash REST URL/token and monthly command quota. Storefront and checkout continue safely via Neon primary.",
    };
  }

  const slow = typeof ping.latencyMs === "number" && ping.latencyMs > 1_200;
  return {
    id: "upstash",
    name: "Upstash Redis",
    role: "Catalog caching, distributed rate limiting, and short-lived checkout locks",
    critical: false,
    status: slow ? "degraded" : "operational",
    checkedAt,
    latencyMs: ping.latencyMs ?? null,
    diagnostics: {
      configured: true,
      host: ping.host ?? null,
      probe: "PING",
      circuitState: ping.circuit.state,
    },
    error: slow ? `Elevated Redis latency (${ping.latencyMs}ms).` : null,
    recoveryGuidance: slow
      ? "Check Upstash region proximity relative to Vercel deployment region."
      : null,
  };
}

export async function checkBayarcashInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const config = getBayarcashServerConfig();

  if (!config.configured) {
    return {
      id: "bayarcash",
      name: "Bayarcash Payment Gateway",
      role: "Payment initiation, verified callbacks, and server-side settlement reconciliation",
      critical: false,
      status: "not_configured",
      checkedAt,
      latencyMs: null,
      diagnostics: {
        configured: false,
        environment: config.sandbox ? "sandbox" : "production",
        circuitState: getCircuitBreakerSnapshot("bayarcash").state,
      },
      error: "Bayarcash API credentials are not configured.",
      recoveryGuidance:
        "Set BAYARCASH_API_TOKEN, BAYARCASH_API_SECRET_KEY, and BAYARCASH_PORTAL_KEY in Vercel environment variables.",
    };
  }

  const probe = await probeBayarcashHealth(config, 4_500);
  if (!probe.connected) {
    return {
      id: "bayarcash",
      name: "Bayarcash Payment Gateway",
      role: "Payment initiation, verified callbacks, and server-side settlement reconciliation",
      critical: false,
      status: "unavailable",
      checkedAt,
      latencyMs: probe.latencyMs ?? null,
      diagnostics: {
        configured: true,
        environment: config.sandbox ? "sandbox" : "production",
        httpStatus: probe.httpStatus ?? null,
        circuitState: probe.circuit.state,
      },
      error: probe.error || "Unable to reach Bayarcash /v3/portals.",
      recoveryGuidance:
        "Verify BAYARCASH_API_TOKEN and BAYARCASH_SANDBOX mode. Browsing continues; payments remain safely paused until verified.",
    };
  }

  const degraded = !probe.portalMatched || probe.enabledChannels.length === 0;
  return {
    id: "bayarcash",
    name: "Bayarcash Payment Gateway",
    role: "Payment initiation, verified callbacks, and server-side settlement reconciliation",
    critical: false,
    status: degraded ? "degraded" : "operational",
    checkedAt,
    latencyMs: probe.latencyMs ?? null,
    diagnostics: {
      configured: true,
      environment: config.sandbox ? "sandbox" : "production",
      portalMatched: probe.portalMatched,
      approvedChannelsActive: probe.enabledChannels.length,
      probe: "GET /v3/portals (read-only)",
      circuitState: probe.circuit.state,
    },
    error: degraded
      ? probe.error || "No approved merchant channels (FPX, DuitNow DOBW, DuitNow QR) are enabled on this portal."
      : null,
    recoveryGuidance: degraded
      ? "Verify BAYARCASH_PORTAL_KEY and enable FPX / DuitNow channels in the Bayarcash merchant dashboard."
      : null,
  };
}

export async function checkEasyParcelInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const [settings, authMode] = await Promise.all([
    getEasyParcelSettings().catch(() => null),
    resolveEasyParcelActiveAuthMode().catch(() => ({
      mode: "unconfigured" as const,
      env: "demo" as const,
    })),
  ]);

  const senderReady = settings ? isEasyParcelSenderConfiguredForBooking(settings) : false;

  if (authMode.mode === "unconfigured") {
    return {
      id: "easyparcel",
      name: "EasyParcel Shipping",
      role: "Live shipping quotations, courier selection, shipment booking, AWB, and tracking sync",
      critical: false,
      status: "not_configured",
      checkedAt,
      latencyMs: null,
      diagnostics: {
        authMode: "unconfigured",
        environment: authMode.env,
        senderReadyForBooking: senderReady,
      },
      error: "EasyParcel OAuth 2.0 or legacy API key is not configured.",
      recoveryGuidance:
        "Configure EASYPARCEL_CLIENT_ID / EASYPARCEL_CLIENT_SECRET and connect EasyParcel in Admin -> Shipping -> EasyParcel. Manual shipping fallback remains available.",
    };
  }

  if (authMode.mode === "oauth_disconnected") {
    return {
      id: "easyparcel",
      name: "EasyParcel Shipping",
      role: "Live shipping quotations, courier selection, shipment booking, AWB, and tracking sync",
      critical: false,
      status: "degraded",
      checkedAt,
      latencyMs: null,
      diagnostics: {
        authMode: "oauth_disconnected",
        environment: authMode.env,
        senderReadyForBooking: senderReady,
      },
      error: "OAuth 2.0 app credentials are set, but no EasyParcel account is connected yet.",
      recoveryGuidance:
        "Open Admin -> Shipping -> EasyParcel and click Connect EasyParcel to authorize your account. Zone shipping fallback remains active.",
    };
  }

  const startedAt = Date.now();
  if (authMode.mode === "oauth") {
    const walletRes = await withEasyParcelOAuthToken(({ accessToken, apiBaseUrl }) =>
      openApiGetWalletBalance(accessToken, { apiBaseUrl, timeoutMs: 4_500 })
    ).catch((err: unknown) => ({
      ok: false as const,
      code: "NETWORK_ERROR",
      error: err instanceof Error ? err.message : "EasyParcel wallet probe failed.",
      retryable: true,
    }));
    const latencyMs = Date.now() - startedAt;

    if (!walletRes.ok) {
      return {
        id: "easyparcel",
        name: "EasyParcel Shipping",
        role: "Live shipping quotations, courier selection, shipment booking, AWB, and tracking sync",
        critical: false,
        status: "unavailable",
        checkedAt,
        latencyMs,
        diagnostics: {
          authMode: "oauth",
          environment: authMode.env,
          senderReadyForBooking: senderReady,
          probe: "GET /wallet (read-only)",
        },
        error: walletRes.error,
        recoveryGuidance:
          "Reconnect EasyParcel OAuth or check EasyParcel API status. Manual shipping management in Admin Orders remains available.",
      };
    }

    const creditAmount = walletRes.data.balanceSen / 100;
    const lowCredit = creditAmount < 10;
    const degraded = !senderReady || lowCredit;
    return {
      id: "easyparcel",
      name: "EasyParcel Shipping",
      role: "Live shipping quotations, courier selection, shipment booking, AWB, and tracking sync",
      critical: false,
      status: degraded ? "degraded" : "operational",
      checkedAt,
      latencyMs,
      diagnostics: {
        authMode: "oauth",
        environment: authMode.env,
        creditCurrency: walletRes.data.currency,
        creditBalance: walletRes.data.balanceMyr,
        senderReadyForBooking: senderReady,
        probe: "GET /wallet (read-only)",
      },
      error: !senderReady
        ? "Connected to EasyParcel, but sender pickup/return details are incomplete for booking."
        : lowCredit
          ? `EasyParcel credit balance is low (${walletRes.data.currency} ${walletRes.data.balanceMyr}).`
          : null,
      recoveryGuidance: !senderReady
        ? "Complete sender address and phone in Admin -> Shipping -> EasyParcel."
        : lowCredit
          ? "Top up your EasyParcel credit wallet before booking new shipments."
          : null,
    };
  }

  // Legacy API key probe
  const creditRes = await checkEasyParcelCreditBalance(authMode.legacyConfig, {
    timeoutMs: 4_500,
  }).catch((err: unknown) => ({
    ok: false as const,
    code: "NETWORK_ERROR",
    error: err instanceof Error ? err.message : "EasyParcel credit check failed.",
    retryable: true,
  }));
  const latencyMs = Date.now() - startedAt;

  if (!creditRes.ok) {
    return {
      id: "easyparcel",
      name: "EasyParcel Shipping",
      role: "Live shipping quotations, courier selection, shipment booking, AWB, and tracking sync",
      critical: false,
      status: "unavailable",
      checkedAt,
      latencyMs,
      diagnostics: {
        authMode: "legacy_api_key",
        environment: authMode.env,
        senderReadyForBooking: senderReady,
        probe: "EPCheckCreditBalance (read-only)",
      },
      error: creditRes.error,
      recoveryGuidance:
        "Verify EASYPARCEL_API_KEY and EASYPARCEL_ENV, or migrate to EasyParcel Open API OAuth 2.0.",
    };
  }

  return {
    id: "easyparcel",
    name: "EasyParcel Shipping",
    role: "Live shipping quotations, courier selection, shipment booking, AWB, and tracking sync",
    critical: false,
    status: senderReady ? "operational" : "degraded",
    checkedAt,
    latencyMs,
    diagnostics: {
      authMode: "legacy_api_key",
      environment: authMode.env,
      creditBalance: creditRes.data.balanceMyr,
      senderReadyForBooking: senderReady,
      probe: "EPCheckCreditBalance (read-only)",
    },
    error: senderReady
      ? null
      : "EasyParcel API connected, but sender address details are incomplete.",
    recoveryGuidance: senderReady
      ? null
      : "Complete sender details in Admin -> Shipping -> EasyParcel.",
  };
}

export async function runAllInfrastructureChecks(): Promise<{
  overallStatus: InfrastructureStatus;
  checkedAt: string;
  infrastructures: InfrastructureCheckResult[];
}> {
  const checkedAt = new Date().toISOString();
  const checks: Array<{
    id: InfrastructureId;
    name: string;
    role: string;
    critical: boolean;
    fn: () => Promise<InfrastructureCheckResult>;
  }> = [
    {
      id: "vercel",
      name: "Vercel Application Runtime",
      role: "Next.js storefront, APIs, routing, and server-side business logic",
      critical: true,
      fn: checkVercelInfrastructure,
    },
    {
      id: "neon",
      name: "Neon PostgreSQL",
      role: "Primary Source of Truth",
      critical: true,
      fn: checkNeonInfrastructure,
    },
    {
      id: "upstash",
      name: "Upstash Redis",
      role: "Cache, rate limiting, and short-lived locks",
      critical: false,
      fn: checkUpstashInfrastructure,
    },
    {
      id: "bayarcash",
      name: "Bayarcash Payment Gateway",
      role: "Online payments and verification",
      critical: false,
      fn: checkBayarcashInfrastructure,
    },
    {
      id: "easyparcel",
      name: "EasyParcel Shipping",
      role: "Live courier quotations, booking, AWB, and tracking",
      critical: false,
      fn: checkEasyParcelInfrastructure,
    },
  ];

  const settled = await Promise.allSettled(checks.map((c) => c.fn()));
  const infrastructures: InfrastructureCheckResult[] = settled.map((res, idx) => {
    if (res.status === "fulfilled") return res.value;
    const meta = checks[idx];
    return {
      id: meta.id,
      name: meta.name,
      role: meta.role,
      critical: meta.critical,
      status: "unavailable",
      checkedAt,
      latencyMs: null,
      diagnostics: {},
      error:
        res.reason instanceof Error
          ? res.reason.message.slice(0, 200)
          : "Health probe threw an unexpected error.",
      recoveryGuidance: "Inspect server logs and verify service configuration.",
    };
  });

  return {
    overallStatus: computeOverallHealthStatus(infrastructures),
    checkedAt,
    infrastructures,
  };
}
