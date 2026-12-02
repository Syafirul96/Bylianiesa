import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { getAuthenticatedCustomer } from "@/lib/customerAuth";
import {
  deleteCustomerAddress,
  listCustomerAddresses,
  saveCustomerAddress,
  setDefaultCustomerAddress,
} from "@/lib/customerStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    return noStoreJson({ ok: false, error: "Please sign in first." }, 401);
  }
  const addresses = await listCustomerAddresses(customer.id);
  return noStoreJson({ ok: true, addresses }, 200);
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    return noStoreJson({ ok: false, error: "Please sign in first." }, 401);
  }

  const rate = await consumeRateLimit({
    namespace: "customer_addresses",
    key: `${customer.id}:${getClientRateKey(req)}`,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many address updates. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;

  const saved = await saveCustomerAddress(customer.id, {
    id: typeof rec.id === "string" ? rec.id : undefined,
    label: typeof rec.label === "string" ? rec.label : "Home",
    recipientName: typeof rec.recipientName === "string" ? rec.recipientName : "",
    phone: typeof rec.phone === "string" ? rec.phone : "",
    addressLine1: typeof rec.addressLine1 === "string" ? rec.addressLine1 : "",
    addressLine2: typeof rec.addressLine2 === "string" ? rec.addressLine2 : "",
    city: typeof rec.city === "string" ? rec.city : "",
    state: typeof rec.state === "string" ? rec.state : "",
    postcode: typeof rec.postcode === "string" ? rec.postcode : "",
    isDefault: Boolean(rec.isDefault),
  });

  if (!saved.ok) {
    return noStoreJson({ ok: false, error: saved.error }, saved.status);
  }
  return noStoreJson({ ok: true, addresses: saved.addresses }, 200);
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
    namespace: "customer_addresses",
    key: `${customer.id}:${getClientRateKey(req)}`,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many address updates. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;
  const id = typeof rec.id === "string" ? rec.id.trim() : "";
  if (!id) {
    return noStoreJson({ ok: false, error: "Address id is required." }, 400);
  }

  if (rec.setDefaultOnly === true) {
    const res = await setDefaultCustomerAddress(customer.id, id);
    if (!res.ok) return noStoreJson({ ok: false, error: res.error }, res.status);
    return noStoreJson({ ok: true, addresses: res.addresses }, 200);
  }

  const saved = await saveCustomerAddress(customer.id, {
    id,
    label: typeof rec.label === "string" ? rec.label : "Home",
    recipientName: typeof rec.recipientName === "string" ? rec.recipientName : "",
    phone: typeof rec.phone === "string" ? rec.phone : "",
    addressLine1: typeof rec.addressLine1 === "string" ? rec.addressLine1 : "",
    addressLine2: typeof rec.addressLine2 === "string" ? rec.addressLine2 : "",
    city: typeof rec.city === "string" ? rec.city : "",
    state: typeof rec.state === "string" ? rec.state : "",
    postcode: typeof rec.postcode === "string" ? rec.postcode : "",
    isDefault: Boolean(rec.isDefault),
  });
  if (!saved.ok) {
    return noStoreJson({ ok: false, error: saved.error }, saved.status);
  }
  return noStoreJson({ ok: true, addresses: saved.addresses }, 200);
}

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    return noStoreJson({ ok: false, error: "Please sign in first." }, 401);
  }

  const rate = await consumeRateLimit({
    namespace: "customer_addresses",
    key: `${customer.id}:${getClientRateKey(req)}`,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many address requests. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const url = new URL(req.url);
  const id = (url.searchParams.get("id") || "").trim();
  if (!id) return noStoreJson({ ok: false, error: "id is required." }, 400);

  const addresses = await deleteCustomerAddress(customer.id, id);
  return noStoreJson({ ok: true, addresses }, 200);
}
