import {
  getClientRateKey,
  noStoreJson,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { disconnectEasyParcelOAuth } from "@/lib/easyparcelOAuthStorage";
import { recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_easyparcel_oauth_disconnect",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 15,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many disconnect requests. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const result = await disconnectEasyParcelOAuth();
  if (!result.ok) {
    return noStoreJson({ ok: false, error: result.error }, 500);
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "easyparcel.oauth.disconnected",
    targetType: "easyparcel_oauth",
    targetId: "default",
    details: { disconnectedAt: new Date().toISOString() },
  });

  return noStoreJson(
    {
      ok: true,
      message: "EasyParcel OAuth 2.0 account disconnected and stored tokens removed.",
    },
    200
  );
}
