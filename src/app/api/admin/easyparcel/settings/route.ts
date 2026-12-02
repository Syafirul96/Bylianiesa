import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  isEasyParcelSenderConfiguredForBooking,
  isEasyParcelSenderConfiguredForQuoting,
} from "@/lib/easyparcel";
import {
  getEasyParcelSettings,
  saveEasyParcelSettings,
} from "@/lib/easyparcelStorage";
import { recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const settings = await getEasyParcelSettings();
  return noStoreJson(
    {
      ok: true,
      settings,
      senderReadyForQuoting: isEasyParcelSenderConfiguredForQuoting(settings),
      senderReadyForBooking: isEasyParcelSenderConfiguredForBooking(settings),
    },
    200
  );
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_easyparcel_settings",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 20,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many settings updates. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 32_768);
  if (!bodyRes.ok) return bodyRes.response;

  const saved = await saveEasyParcelSettings(bodyRes.data);
  if (!saved.ok) {
    return noStoreJson({ ok: false, error: saved.error }, saved.status);
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "easyparcel.settings.update",
    targetType: "easyparcel_settings",
    targetId: "default",
    details: {
      enabled: saved.settings.enabled,
      autoBookOnPaid: saved.settings.autoBookOnPaid,
      fulfilmentMode: saved.settings.fulfilmentMode,
      originPostcode: saved.settings.originPostcode,
      senderState: saved.settings.senderState,
      senderPostcode: saved.settings.senderPostcode,
    },
  });

  return noStoreJson(
    {
      ok: true,
      settings: saved.settings,
      senderReadyForQuoting: isEasyParcelSenderConfiguredForQuoting(saved.settings),
      senderReadyForBooking: isEasyParcelSenderConfiguredForBooking(saved.settings),
    },
    200
  );
}
