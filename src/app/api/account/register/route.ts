import {
  getClientRateKey,
  isHttpsRequest,
  noStoreJson,
  readJsonBodyWithLimit,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  CUSTOMER_SESSION_COOKIE,
  CUSTOMER_SESSION_MAX_AGE,
  createCustomerSession,
  isCustomerAuthConfigured,
} from "@/lib/customerAuth";
import { registerCustomerAccount } from "@/lib/customerStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }
  if (!isCustomerAuthConfigured()) {
    return noStoreJson(
      { ok: false, error: "Customer accounts are not configured on this server." },
      503
    );
  }

  const rate = await consumeRateLimit({
    namespace: "customer_register",
    key: getClientRateKey(req),
    limit: 10,
    windowSec: 600,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many registration attempts. Please try again later." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 12_288);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;
  const res = await registerCustomerAccount({
    email: typeof rec.email === "string" ? rec.email : "",
    password: typeof rec.password === "string" ? rec.password : "",
    fullName: typeof rec.fullName === "string" ? rec.fullName : "",
    phone: typeof rec.phone === "string" ? rec.phone : "",
  });

  if (!res.ok) {
    return noStoreJson({ ok: false, error: res.error }, res.status);
  }

  const signedSession = await createCustomerSession(res.customer.id);
  const response = noStoreJson({ ok: true, customer: res.customer }, 201);
  response.cookies.set(CUSTOMER_SESSION_COOKIE, signedSession, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: CUSTOMER_SESSION_MAX_AGE,
  });
  return response;
}
