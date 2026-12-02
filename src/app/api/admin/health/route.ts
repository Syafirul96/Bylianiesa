import {
  isAdminConfigured,
  isPlaintextAdminPasswordFallbackActive,
  isSessionSecretStrong,
  isUsingHashedAdminPassword,
  noStoreJson,
  requireAdminApiAuth,
} from "@/lib/adminAuth";
import { getBayarcashServerConfig } from "@/lib/bayarcash";
import { isCustomerAuthConfigured } from "@/lib/customerAuth";
import { getEmailHealthDiagnostics } from "@/lib/emailService";
import { runAllInfrastructureChecks } from "@/lib/infrastructureHealth";
import { ensureNeonSchema, getNeonConnectionString } from "@/lib/neonDb";
import { consumeRateLimit } from "@/lib/rateLimit";
import { getSiteUrl } from "@/lib/siteUrl";
import { getEffectiveMaintenanceState } from "@/lib/storeSettingsStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth("system:read");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_health",
    key: auth.username,
    limit: 20,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many health checks. Wait a moment before retrying." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const [infraSettled, emailSettled, maintenanceSettled, tableCountsSettled] =
    await Promise.allSettled([
      runAllInfrastructureChecks(),
      getEmailHealthDiagnostics(15),
      getEffectiveMaintenanceState(),
      (async () => {
        const neonUrl = getNeonConnectionString();
        if (!neonUrl) return {} as Record<string, number>;
        const sql = await ensureNeonSchema(neonUrl);
        const rows = (await sql`
          SELECT
            (SELECT COUNT(*)::int FROM products) AS products,
            (SELECT COUNT(*)::int FROM catalog_categories) AS categories,
            (SELECT COUNT(*)::int FROM orders) AS orders,
            (SELECT COUNT(*)::int FROM payment_transactions) AS transactions,
            (SELECT COUNT(*)::int FROM customers) AS customers,
            (SELECT COUNT(*)::int FROM discount_codes) AS coupons,
            (SELECT COUNT(*)::int FROM inventory_movements) AS inventory_movements,
            (SELECT COUNT(*)::int FROM email_deliveries) AS email_deliveries,
            (SELECT COUNT(*)::int FROM admin_users) AS admin_users,
            (SELECT COUNT(*)::int FROM admin_activity_logs) AS activity_logs,
            (SELECT COUNT(*)::int FROM cms_media) AS media_files,
            (SELECT COUNT(*)::int FROM easyparcel_shipments) AS easyparcel_shipments
        `) as Array<Record<string, unknown>>;
        if (!rows[0]) return {} as Record<string, number>;
        return Object.fromEntries(
          Object.entries(rows[0]).map(([k, v]) => [k, Number(v) || 0])
        );
      })(),
    ]);

  const infra =
    infraSettled.status === "fulfilled"
      ? infraSettled.value
      : {
          overallStatus: "unavailable" as const,
          overallHealthLabel: "UNAVAILABLE" as const,
          checkedAt: new Date().toISOString(),
          infrastructures: [],
        };

  const byId = Object.fromEntries(infra.infrastructures.map((i) => [i.id, i]));
  const bayarcashCfg = getBayarcashServerConfig();
  const neonItem = byId.neon;
  const upstashItem = byId.upstash;
  const easyparcelItem = byId.easyparcel;
  const maintenance =
    maintenanceSettled.status === "fulfilled"
      ? maintenanceSettled.value
      : { enabled: false, source: "off" as const, messageMs: "", messageEn: "" };

  return noStoreJson(
    {
      ok: true,
      overallStatus: infra.overallStatus,
      overallHealthLabel: infra.overallHealthLabel,
      checkedAt: infra.checkedAt,
      infrastructures: infra.infrastructures,
      services: {
        neon: {
          configured: neonItem ? neonItem.status !== "not_configured" : false,
          connected: neonItem ? neonItem.status === "operational" || neonItem.status === "degraded" : false,
          host: (neonItem?.diagnostics.host as string | undefined) || undefined,
          latencyMs: neonItem?.latencyMs ?? undefined,
          error: neonItem?.error ?? undefined,
        },
        upstash: {
          configured: upstashItem ? upstashItem.status !== "not_configured" : false,
          connected: upstashItem ? upstashItem.status === "operational" || upstashItem.status === "degraded" : false,
          host: (upstashItem?.diagnostics.host as string | undefined) || undefined,
          latencyMs: upstashItem?.latencyMs ?? undefined,
          error: upstashItem?.error ?? undefined,
        },
        bayarcash: {
          configured: bayarcashCfg.configured,
          sandbox: bayarcashCfg.sandbox,
          enabledChannelsEnvSet: bayarcashCfg.envEnabledChannels !== null,
        },
        easyparcel: {
          authMode: String(easyparcelItem?.diagnostics.authMode ?? "unconfigured"),
          configured: easyparcelItem ? easyparcelItem.status !== "not_configured" : false,
          connected:
            easyparcelItem
              ? easyparcelItem.status === "operational" ||
                (easyparcelItem.status === "degraded" &&
                  easyparcelItem.diagnostics.authMode !== "oauth_disconnected")
              : false,
          env: String(easyparcelItem?.diagnostics.environment ?? "demo"),
          senderReadyForBooking: Boolean(
            easyparcelItem?.diagnostics.senderReadyForBooking
          ),
        },
        customerAuth: {
          configured: isCustomerAuthConfigured(),
        },
        adminAuth: {
          configured: isAdminConfigured(),
          passwordHashConfigured: isUsingHashedAdminPassword(),
          plaintextFallbackActive: isPlaintextAdminPasswordFallbackActive(),
          sessionSecretStrong: isSessionSecretStrong(),
        },
        transactionalEmail:
          emailSettled.status === "fulfilled" ? emailSettled.value : undefined,
        siteUrl: {
          configured: Boolean(getSiteUrl()),
          value: getSiteUrl() || null,
        },
        maintenanceMode: maintenance.enabled,
        maintenanceSource: maintenance.source,
      },
      tableCounts:
        tableCountsSettled.status === "fulfilled" ? tableCountsSettled.value : {},
    },
    200
  );
}
