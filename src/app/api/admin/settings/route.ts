import {
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { isMaintenanceModeEnabled } from "@/lib/maintenanceMode";
import { recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";
import {
  getStoreSettings,
  saveStoreSettings,
} from "@/lib/storeSettingsStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth("system:read");
  if (!auth.ok) return auth.response;

  try {
    const settings = await getStoreSettings({ bypassCache: true });
    return noStoreJson(
      {
        ok: true,
        settings,
        envMaintenanceOverride: isMaintenanceModeEnabled(),
      },
      200
    );
  } catch {
    return noStoreJson(
      { ok: false, error: "Unable to load store settings right now." },
      503
    );
  }
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("storage:manage");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_settings",
    key: auth.username,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many settings updates. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;
  const body = bodyRes.data;

  try {
    const saved = await saveStoreSettings(
      {
        storeName:
          typeof body.storeName === "string" ? body.storeName : undefined,
        supportEmail:
          typeof body.supportEmail === "string" ? body.supportEmail : undefined,
        whatsappSupportUrl:
          typeof body.whatsappSupportUrl === "string"
            ? body.whatsappSupportUrl
            : undefined,
        businessHoursMs:
          typeof body.businessHoursMs === "string"
            ? body.businessHoursMs
            : undefined,
        businessHoursEn:
          typeof body.businessHoursEn === "string"
            ? body.businessHoursEn
            : undefined,
        maintenanceMode:
          typeof body.maintenanceMode === "boolean"
            ? body.maintenanceMode
            : undefined,
        maintenanceMessageMs:
          typeof body.maintenanceMessageMs === "string"
            ? body.maintenanceMessageMs
            : undefined,
        maintenanceMessageEn:
          typeof body.maintenanceMessageEn === "string"
            ? body.maintenanceMessageEn
            : undefined,
      },
      auth.username
    );

    await recordAdminActivity({
      actor: auth.username,
      action: "system.settings_updated",
      targetType: "store_settings",
      targetId: "default",
      details: {
        maintenanceMode: saved.maintenanceMode,
        storeName: saved.storeName,
      },
    }).catch(() => {});

    return noStoreJson(
      {
        ok: true,
        settings: saved,
        envMaintenanceOverride: isMaintenanceModeEnabled(),
      },
      200
    );
  } catch (err) {
    return noStoreJson(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to save store settings.",
      },
      503
    );
  }
}
