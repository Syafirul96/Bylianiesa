import { getClientRateKey, noStoreJson, verifySameOrigin } from "@/lib/adminAuth";
import {
  completePasswordReset,
  createPasswordResetRequest,
} from "@/lib/customerStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const rate = await consumeRateLimit({
    namespace: "customer_pw_reset",
    key: getClientRateKey(req),
    limit: 6,
    windowSec: 600,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many password reset requests. Please try later." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ ok: false, error: "Invalid payload." }, 400);
  }

  const rec = body as Record<string, unknown>;

  // Complete reset when token + newPassword are provided
  if (typeof rec.token === "string" && typeof rec.newPassword === "string") {
    const done = await completePasswordReset(rec.token, rec.newPassword);
    if (!done.ok) {
      return noStoreJson({ ok: false, error: done.error }, done.status);
    }
    return noStoreJson({ ok: true }, 200);
  }

  const email = typeof rec.email === "string" ? rec.email : "";
  const result = await createPasswordResetRequest(email);

  if (!result.emailProviderConfigured) {
    return noStoreJson(
      {
        ok: true,
        emailProviderConfigured: false,
        messageMs:
          "Penghantaran emel automatik belum diaktifkan pada pelayan. Sila hubungi sokongan WhatsApp Bylianiesa untuk bantuan tetapan semula kata laluan.",
        messageEn:
          "Automated password-reset email delivery is not configured on this server yet. Please contact Bylianiesa support via WhatsApp for assistance.",
      },
      200
    );
  }

  return noStoreJson(
    {
      ok: true,
      emailProviderConfigured: true,
      messageMs:
        "Jika emel tersebut berdaftar, arahan tetapan semula kata laluan telah direkodkan.",
      messageEn:
        "If an account exists for that email, a password reset request has been recorded.",
    },
    200
  );
}
