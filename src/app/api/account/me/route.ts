import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  getAuthenticatedCustomer,
  getCurrentCustomerSessionId,
} from "@/lib/customerAuth";
import {
  listCustomerAddresses,
  updateCustomerProfile,
} from "@/lib/customerStorage";
import { listOrdersForCustomer } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    return noStoreJson({ ok: true, authenticated: false, customer: null }, 200);
  }

  const [addresses, orders] = await Promise.all([
    listCustomerAddresses(customer.id),
    listOrdersForCustomer(customer.id, customer.email),
  ]);

  return noStoreJson(
    {
      ok: true,
      authenticated: true,
      customer,
      addresses,
      orders,
    },
    200
  );
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    return noStoreJson({ ok: false, error: "Please sign in first." }, 401);
  }

  const rate = await consumeRateLimit({
    namespace: "customer_profile",
    key: `${customer.id}:${getClientRateKey(req)}`,
    limit: 20,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many profile updates. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 12_288);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;

  const currentSessionId = await getCurrentCustomerSessionId();
  const res = await updateCustomerProfile(customer.id, {
    fullName: typeof rec.fullName === "string" ? rec.fullName : undefined,
    phone: typeof rec.phone === "string" ? rec.phone : undefined,
    currentPassword:
      typeof rec.currentPassword === "string" ? rec.currentPassword : undefined,
    newPassword:
      typeof rec.newPassword === "string" ? rec.newPassword : undefined,
    keepSessionId: currentSessionId,
  });

  if (!res.ok) {
    return noStoreJson({ ok: false, error: res.error }, res.status);
  }

  return noStoreJson({ ok: true, customer: res.customer }, 200);
}
