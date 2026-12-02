import {
  isAdminConfigured,
  isPlaintextAdminPasswordFallbackActive,
  isSessionSecretStrong,
  isUsingHashedAdminPassword,
} from "@/lib/adminAuthCore";
import {
  getBayarcashServerConfig,
  probeBayarcashHealth,
} from "@/lib/bayarcash";
import { isCustomerAuthConfigured } from "@/lib/customerAuth";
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
import { probeResendHealth } from "@/lib/emailService";
import {
  getNeonEnvHygieneDiagnostics,
  pingNeon,
} from "@/lib/neonDb";
import { getCircuitBreakerSnapshot } from "@/lib/resilientClient";
import { getSiteUrl } from "@/lib/siteUrl";
import { getEffectiveMaintenanceState } from "@/lib/storeSettingsStorage";
import { pingUpstash } from "@/lib/upstashClient";

export type InfrastructureStatus =
  | "operational"
  | "degraded"
  | "unavailable"
  | "not_configured"
  | "configuration_required";

export type StandardHealthLabel =
  | "HEALTHY"
  | "DEGRADED"
  | "NOT CONFIGURED"
  | "UNAVAILABLE"
  | "CONFIGURATION REQUIRED";

export type InfrastructureId =
  | "vercel"
  | "neon"
  | "upstash"
  | "bayarcash"
  | "easyparcel"
  | "resend"
  | "customer_auth"
  | "admin_auth";

export interface InfrastructureCheckResult {
  id: InfrastructureId;
  name: string;
  role: string;
  critical: boolean;
  status: InfrastructureStatus;
  healthLabel: StandardHealthLabel;
  checkedAt: string;
  latencyMs: number | null;
  diagnostics: Record<string, string | number | boolean | null>;
  error: string | null;
  recoveryGuidance: string | null;
}

export function statusToHealthLabel(
  status: InfrastructureStatus
): StandardHealthLabel {
  switch (status) {
    case "operational":
      return "HEALTHY";
    case "degraded":
      return "DEGRADED";
    case "unavailable":
      return "UNAVAILABLE";
    case "configuration_required":
      return "CONFIGURATION REQUIRED";
    case "not_configured":
    default:
      return "NOT CONFIGURED";
  }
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
      (item) =>
        item.status === "degraded" ||
        item.status === "not_configured" ||
        item.status === "configuration_required"
    )
  ) {
    return "degraded";
  }
  if (
    items.some(
      (item) =>
        item.status === "unavailable" ||
        item.status === "degraded" ||
        item.status === "configuration_required"
    )
  ) {
    return "degraded";
  }
  return "operational";
}

function withHealthLabel(
  item: Omit<InfrastructureCheckResult, "healthLabel">
): InfrastructureCheckResult {
  return {
    ...item,
    healthLabel: statusToHealthLabel(item.status),
  };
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
    vercelEnv === "production" && !siteUrl ? "configuration_required" : "operational";

  return withHealthLabel({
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
      status === "configuration_required"
        ? "NEXT_PUBLIC_SITE_URL is not configured for production canonical and callback URLs."
        : null,
    recoveryGuidance:
      status === "configuration_required"
        ? "Set NEXT_PUBLIC_SITE_URL=https://bylianiesa.vercel.app in Vercel Project Settings."
        : null,
  });
}

export async function checkNeonInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const [ping, hygiene] = await Promise.all([
    pingNeon(4_000),
    Promise.resolve(getNeonEnvHygieneDiagnostics()),
  ]);

  if (!ping.configured) {
    return withHealthLabel({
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
        "Configure DATABASE_URL as a Sensitive environment variable in Vercel with your Neon pooled PostgreSQL connection string.",
    });
  }

  if (!ping.connected) {
    return withHealthLabel({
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
        sslRequired: hygiene.sslRequired,
      },
      error: ping.error || "Unable to reach Neon PostgreSQL.",
      recoveryGuidance:
        "Check Neon console compute status, verify DATABASE_URL credentials and sslmode=require, and confirm Neon compute quota.",
    });
  }

  const slow = typeof ping.latencyMs === "number" && ping.latencyMs > 2_000;
  const hasDuplicates = hygiene.duplicateEnvNames.length > 0;
  return withHealthLabel({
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
      sslRequired: hygiene.sslRequired,
      pooledHost: hygiene.pooledHost,
      duplicateDbVars: hasDuplicates ? hygiene.duplicateEnvNames.join(", ") : "none",
      probe: "SELECT 1",
    },
    error: slow ? `High database latency detected (${ping.latencyMs}ms).` : null,
    recoveryGuidance: slow
      ? "Neon compute may be waking from scale-to-zero suspend. Re-check in a few seconds."
      : hasDuplicates
        ? `Redundant database variables detected (${hygiene.duplicateEnvNames.join(", ")}). Keep only DATABASE_URL marked Sensitive in Vercel.`
        : null,
  });
}

export async function checkUpstashInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const ping = await pingUpstash(2_500);

  if (!ping.configured) {
    return withHealthLabel({
      id: "upstash",
      name: "Upstash Redis",
      role: "Catalog caching, distributed rate limiting, and short-lived checkout locks",
      critical: false,
      status: ping.error ? "configuration_required" : "not_configured",
      checkedAt,
      latencyMs: null,
      diagnostics: {
        configured: false,
        host: ping.host ?? null,
        legacyKvVars:
          ping.legacyEnvNames.length > 0 ? ping.legacyEnvNames.join(", ") : "none",
        circuitState: ping.circuit.state,
        fallbackActive: "PostgreSQL primary + bounded in-memory rate limits",
      },
      error: ping.error ?? null,
      recoveryGuidance:
        "Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to enable distributed caching and rate limiting.",
    });
  }

  if (!ping.connected) {
    const status: InfrastructureStatus = ping.authError
      ? "configuration_required"
      : "unavailable";
    return withHealthLabel({
      id: "upstash",
      name: "Upstash Redis",
      role: "Catalog caching, distributed rate limiting, and short-lived checkout locks",
      critical: false,
      status,
      checkedAt,
      latencyMs: ping.latencyMs ?? null,
      diagnostics: {
        configured: true,
        host: ping.host ?? null,
        envSource: ping.urlSource ?? null,
        httpStatus: ping.httpStatus ?? null,
        legacyKvVars:
          ping.legacyEnvNames.length > 0 ? ping.legacyEnvNames.join(", ") : "none",
        circuitState: ping.circuit.state,
        fallbackActive: "Catalog bypasses cache safely; rate limits use bounded local memory",
      },
      error: ping.error || "Upstash PING failed.",
      recoveryGuidance: ping.authError
        ? "Upstash returned HTTP 401/403. Rotate or verify UPSTASH_REDIS_REST_TOKEN and remove stale legacy KV_REST_API_* variables in Vercel."
        : "Verify Upstash REST URL/token and monthly command quota. Storefront and checkout continue safely via Neon primary.",
    });
  }

  const slow = typeof ping.latencyMs === "number" && ping.latencyMs > 1_200;
  const hasLegacy = ping.legacyEnvNames.length > 0;
  return withHealthLabel({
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
      envSource: ping.urlSource ?? null,
      legacyKvVars: hasLegacy ? ping.legacyEnvNames.join(", ") : "none",
      probe: "PING",
      circuitState: ping.circuit.state,
    },
    error: slow ? `Elevated Redis latency (${ping.latencyMs}ms).` : null,
    recoveryGuidance: slow
      ? "Check Upstash region proximity relative to Vercel deployment region."
      : hasLegacy
        ? `Legacy KV variables present (${ping.legacyEnvNames.join(", ")}). Remove unused legacy KV variables after confirming UPSTASH_REDIS_REST_* is active.`
        : null,
  });
}

export async function checkBayarcashInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const config = getBayarcashServerConfig();

  if (!config.configured) {
    return withHealthLabel({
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
        "Set BAYARCASH_API_TOKEN, BAYARCASH_API_SECRET_KEY, BAYARCASH_PORTAL_KEY, and BAYARCASH_ENABLED_CHANNELS in Vercel environment variables.",
    });
  }

  const probe = await probeBayarcashHealth(config, 4_500);
  if (!probe.connected) {
    const authRejected = probe.httpStatus === 401 || probe.httpStatus === 403;
    return withHealthLabel({
      id: "bayarcash",
      name: "Bayarcash Payment Gateway",
      role: "Payment initiation, verified callbacks, and server-side settlement reconciliation",
      critical: false,
      status: authRejected ? "configuration_required" : "unavailable",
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
    });
  }

  const degraded = !probe.portalMatched || probe.enabledChannels.length === 0;
  return withHealthLabel({
    id: "bayarcash",
    name: "Bayarcash Payment Gateway",
    role: "Payment initiation, verified callbacks, and server-side settlement reconciliation",
    critical: false,
    status: degraded ? "configuration_required" : "operational",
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
      ? probe.error ||
        "No approved merchant channels (FPX, DuitNow DOBW, DuitNow QR) are enabled on this portal."
      : null,
    recoveryGuidance: degraded
      ? "Verify BAYARCASH_PORTAL_KEY and enable FPX / DuitNow channels in the Bayarcash merchant dashboard."
      : null,
  });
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
    return withHealthLabel({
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
        "Configure EASYPARCEL_CLIENT_ID, EASYPARCEL_CLIENT_SECRET, EASYPARCEL_REDIRECT_URI, and EASYPARCEL_TOKEN_ENCRYPTION_KEY in Vercel, then connect in Admin -> Shipping -> EasyParcel.",
    });
  }

  if (authMode.mode === "oauth_disconnected") {
    return withHealthLabel({
      id: "easyparcel",
      name: "EasyParcel Shipping",
      role: "Live shipping quotations, courier selection, shipment booking, AWB, and tracking sync",
      critical: false,
      status: "configuration_required",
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
    });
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
      const isConfigIssue =
        /EASYPARCEL_TOKEN_ENCRYPTION_KEY|misconfigured|oauth|unauthorized|expired/i.test(
          walletRes.error
        );
      return withHealthLabel({
        id: "easyparcel",
        name: "EasyParcel Shipping",
        role: "Live shipping quotations, courier selection, shipment booking, AWB, and tracking sync",
        critical: false,
        status: isConfigIssue ? "configuration_required" : "unavailable",
        checkedAt,
        latencyMs,
        diagnostics: {
          authMode: "oauth",
          environment: authMode.env,
          senderReadyForBooking: senderReady,
          probe: "GET /wallet (read-only)",
        },
        error: walletRes.error,
        recoveryGuidance: isConfigIssue
          ? "Verify EASYPARCEL_TOKEN_ENCRYPTION_KEY (>= 32 chars) and EASYPARCEL_REDIRECT_URI in Vercel, or reconnect EasyParcel OAuth in Admin -> Shipping -> EasyParcel."
          : "Check EasyParcel API status. Manual shipping management in Admin Orders remains available.",
      });
    }

    const creditAmount = walletRes.data.balanceSen / 100;
    const lowCredit = creditAmount < 10;
    const degraded = !senderReady || lowCredit;
    return withHealthLabel({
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
    });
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
    return withHealthLabel({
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
    });
  }

  return withHealthLabel({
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
  });
}

export async function checkResendInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const probe = await probeResendHealth(3_500);

  if (!probe.configured) {
    return withHealthLabel({
      id: "resend",
      name: "Resend Transactional Email",
      role: "Order, payment, shipping, password reset, and admin operational notifications",
      critical: false,
      status: "not_configured",
      checkedAt,
      latencyMs: null,
      diagnostics: {
        configured: false,
        customDomainConfigured: false,
        adminRecipientCount: probe.adminRecipientCount,
      },
      error: "RESEND_API_KEY is not configured.",
      recoveryGuidance:
        "Set RESEND_API_KEY, RESEND_FROM_EMAIL (verified custom domain), and ADMIN_NOTIFICATION_EMAIL in Vercel. Orders continue safely without email.",
    });
  }

  if (!probe.connected) {
    return withHealthLabel({
      id: "resend",
      name: "Resend Transactional Email",
      role: "Order, payment, shipping, password reset, and admin operational notifications",
      critical: false,
      status: probe.authError ? "configuration_required" : "unavailable",
      checkedAt,
      latencyMs: probe.latencyMs ?? null,
      diagnostics: {
        configured: true,
        httpStatus: probe.httpStatus ?? null,
        sandboxMode: probe.sandboxMode,
        customDomainConfigured: probe.customDomainConfigured,
        probe: "GET /domains (read-only)",
      },
      error: probe.error || "Unable to verify Resend API connectivity.",
      recoveryGuidance: probe.authError
        ? "RESEND_API_KEY was rejected by Resend (HTTP 401/403). Generate a valid key in Resend and update Vercel."
        : "Check Resend API status. Orders and checkout remain unaffected and failed deliveries are logged in email_deliveries.",
    });
  }

  if (probe.sandboxMode) {
    return withHealthLabel({
      id: "resend",
      name: "Resend Transactional Email",
      role: "Order, payment, shipping, password reset, and admin operational notifications",
      critical: false,
      status: "degraded",
      checkedAt,
      latencyMs: probe.latencyMs ?? null,
      diagnostics: {
        configured: true,
        mode: "sandbox (owner-only)",
        verifiedDomains: probe.verifiedDomainCount,
        customDomainConfigured: false,
        adminRecipientCount: probe.adminRecipientCount,
        probe: "GET /domains (read-only)",
      },
      error:
        "Resend API key is valid, but RESEND_FROM_EMAIL custom domain is not configured. Customer emails are safely skipped in sandbox mode.",
      recoveryGuidance:
        "Verify a custom sending domain in Resend and set RESEND_FROM_EMAIL (e.g. Bylianiesa <no-reply@yourdomain.com>) in Vercel.",
    });
  }

  return withHealthLabel({
    id: "resend",
    name: "Resend Transactional Email",
    role: "Order, payment, shipping, password reset, and admin operational notifications",
    critical: false,
    status: "operational",
    checkedAt,
    latencyMs: probe.latencyMs ?? null,
    diagnostics: {
      configured: true,
      mode: "production custom domain",
      verifiedDomains: probe.verifiedDomainCount,
      customDomainConfigured: true,
      adminRecipientCount: probe.adminRecipientCount,
      probe: "GET /domains (read-only)",
    },
    error: null,
    recoveryGuidance: null,
  });
}

export async function checkCustomerAuthInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const configured = isCustomerAuthConfigured();
  const dedicatedSecret = Boolean((process.env.CUSTOMER_SESSION_SECRET || "").trim());

  if (!configured) {
    return withHealthLabel({
      id: "customer_auth",
      name: "Customer Authentication",
      role: "Customer registration, scrypt password hashing, HttpOnly sessions, and password resets",
      critical: false,
      status: "configuration_required",
      checkedAt,
      latencyMs: 0,
      diagnostics: {
        configured: false,
        dedicatedSecret,
      },
      error: "Customer authentication requires DATABASE_URL and a strong session secret.",
      recoveryGuidance:
        "Ensure DATABASE_URL and CUSTOMER_SESSION_SECRET (>= 32 random chars) are configured in Vercel.",
    });
  }

  return withHealthLabel({
    id: "customer_auth",
    name: "Customer Authentication",
    role: "Customer registration, scrypt password hashing, HttpOnly sessions, and password resets",
    critical: false,
    status: "operational",
    checkedAt,
    latencyMs: 0,
    diagnostics: {
      configured: true,
      dedicatedSecret,
      sessionStorage: "Neon + HttpOnly cookie",
    },
    error: null,
    recoveryGuidance: dedicatedSecret
      ? null
      : "Optional hardening: set a dedicated CUSTOMER_SESSION_SECRET (>= 32 chars) separate from ADMIN_SESSION_SECRET.",
  });
}

export async function checkAdminAuthInfrastructure(): Promise<InfrastructureCheckResult> {
  const checkedAt = new Date().toISOString();
  const configured = isAdminConfigured();
  const strongSecret = isSessionSecretStrong();
  const hashed = isUsingHashedAdminPassword();
  const plaintextFallback = isPlaintextAdminPasswordFallbackActive();

  if (!configured || !strongSecret) {
    return withHealthLabel({
      id: "admin_auth",
      name: "Admin Authentication & RBAC",
      role: "Role-based admin access control, token version revocation, and signed HttpOnly sessions",
      critical: true,
      status: "configuration_required",
      checkedAt,
      latencyMs: 0,
      diagnostics: {
        configured,
        passwordHashConfigured: hashed,
        plaintextFallbackActive: plaintextFallback,
        sessionSecretStrong: strongSecret,
      },
      error: !configured
        ? "Admin bootstrap credentials are not configured."
        : "ADMIN_SESSION_SECRET must be at least 32 characters.",
      recoveryGuidance:
        "Set ADMIN_USERNAME, ADMIN_PASSWORD_HASH (scrypt), and a 32+ character ADMIN_SESSION_SECRET as Sensitive variables in Vercel.",
    });
  }

  return withHealthLabel({
    id: "admin_auth",
    name: "Admin Authentication & RBAC",
    role: "Role-based admin access control, token version revocation, and signed HttpOnly sessions",
    critical: true,
    status: plaintextFallback ? "degraded" : "operational",
    checkedAt,
    latencyMs: 0,
    diagnostics: {
      configured: true,
      passwordHashConfigured: hashed,
      plaintextFallbackActive: plaintextFallback,
      sessionSecretStrong: strongSecret,
      tokenRevocation: "token_version + revoked_admin_tokens",
    },
    error: plaintextFallback
      ? "Plaintext ADMIN_PASSWORD fallback is active instead of scrypt ADMIN_PASSWORD_HASH."
      : null,
    recoveryGuidance: plaintextFallback
      ? "Generate an scrypt hash for ADMIN_PASSWORD_HASH and remove plaintext ADMIN_PASSWORD in Vercel."
      : null,
  });
}

export async function runAllInfrastructureChecks(): Promise<{
  overallStatus: InfrastructureStatus;
  overallHealthLabel: StandardHealthLabel;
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
    {
      id: "resend",
      name: "Resend Transactional Email",
      role: "Order, payment, shipping, and security email notifications",
      critical: false,
      fn: checkResendInfrastructure,
    },
    {
      id: "customer_auth",
      name: "Customer Authentication",
      role: "Customer accounts, sessions, and password resets",
      critical: false,
      fn: checkCustomerAuthInfrastructure,
    },
    {
      id: "admin_auth",
      name: "Admin Authentication & RBAC",
      role: "Admin RBAC, session signing, and token revocation",
      critical: true,
      fn: checkAdminAuthInfrastructure,
    },
  ];

  const settled = await Promise.allSettled(checks.map((c) => c.fn()));
  const infrastructures: InfrastructureCheckResult[] = settled.map((res, idx) => {
    if (res.status === "fulfilled") return res.value;
    const meta = checks[idx];
    return withHealthLabel({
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
    });
  });

  const overallStatus = computeOverallHealthStatus(infrastructures);
  return {
    overallStatus,
    overallHealthLabel: statusToHealthLabel(overallStatus),
    checkedAt,
    infrastructures,
  };
}
