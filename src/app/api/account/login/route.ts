import {
  getClientRateKey,
  isHttpsRequest,
  noStoreJson,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  CUSTOMER_SESSION_COOKIE,
  CUSTOMER_SESSION_MAX_AGE,
  createCustomerSession,
  isCustomerAuthConfigured,
} from "@/lib/customerAuth";
import { authenticateCustomerAccount } from "@/lib/customerStorage";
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
    namespace: "customer_login",
    key: getClientRateKey(req),
    limit: 12,
    windowSec: 600,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many sign-in attempts. Please wait a few minutes." },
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
  const email = typeof rec.email === "string" ? rec.email : "";
  const password = typeof rec.password === "string" ? rec.password : "";

  const customer = await authenticateCustomerAccount(email, password);
  if (!customer) {
    return noStoreJson(
      { ok: false, error: "Incorrect email address or password." },
      401
    );
  }

  const signedSession = await createCustomerSession(customer.id);
  const response = noStoreJson({ ok: true, customer }, 200);
  response.cookies.set(CUSTOMER_SESSION_COOKIE, signedSession, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: CUSTOMER_SESSION_MAX_AGE,
  });
  return response;
}
