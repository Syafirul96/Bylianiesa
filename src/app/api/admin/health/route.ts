import {
  isAdminConfigured,
  isPlaintextAdminPasswordFallbackActive,
  isSessionSecretStrong,
  isUsingHashedAdminPassword,
  noStoreJson,
  requireAdminApiAuth,
} from "@/lib/adminAuth";
import { getBayarcashServerConfig } from "@/lib/bayarcash";
import { getStorageStatus } from "@/lib/cmsStorage";
import { isCustomerAuthConfigured } from "@/lib/customerAuth";
import { isEasyParcelSenderConfiguredForBooking } from "@/lib/easyparcel";
import {
  getEasyParcelSettings,
  resolveEasyParcelActiveAuthMode,
} from "@/lib/easyparcelStorage";
import { getEmailHealthDiagnostics } from "@/lib/emailService";
import { ensureNeonSchema, getNeonConnectionString } from "@/lib/neonDb";
import { getSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth("system:read");
  if (!auth.ok) return auth.response;

  const [storage, bayarcash, emailDiagnostics, easyparcelSettings, easyparcelAuth] =
    await Promise.all([
      getStorageStatus(),
      Promise.resolve(getBayarcashServerConfig()),
      getEmailHealthDiagnostics(15),
      getEasyParcelSettings(),
      resolveEasyParcelActiveAuthMode(),
    ]);

  let tableCounts: Record<string, number> = {};
  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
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
      if (rows[0]) {
        tableCounts = Object.fromEntries(
          Object.entries(rows[0]).map(([k, v]) => [k, Number(v) || 0])
        );
      }
    } catch {
      tableCounts = {};
    }
  }

  return noStoreJson(
    {
      ok: true,
      checkedAt: new Date().toISOString(),
      services: {
        neon: storage.neon,
        upstash: storage.upstash,
        bayarcash: {
          configured: bayarcash.configured,
          sandbox: bayarcash.sandbox,
          enabledChannelsEnvSet: bayarcash.envEnabledChannels !== null,
        },
        easyparcel: {
          authMode: easyparcelAuth.mode,
          configured: easyparcelAuth.mode !== "unconfigured",
          connected:
            easyparcelAuth.mode === "oauth" || easyparcelAuth.mode === "legacy_api_key",
          env: easyparcelAuth.env,
          senderReadyForBooking:
            isEasyParcelSenderConfiguredForBooking(easyparcelSettings),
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
        transactionalEmail: emailDiagnostics,
        siteUrl: {
          configured: Boolean(getSiteUrl()),
          value: getSiteUrl() || null,
        },
        maintenanceMode: (process.env.MAINTENANCE_MODE || "").toLowerCase() === "true",
      },
      tableCounts,
    },
    200
  );
}
