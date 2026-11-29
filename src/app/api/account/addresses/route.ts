import { noStoreJson, verifySameOrigin } from "@/lib/adminAuth";
import { getAuthenticatedCustomer } from "@/lib/customerAuth";
import {
  deleteCustomerAddress,
  listCustomerAddresses,
  saveCustomerAddress,
} from "@/lib/customerStorage";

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

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    return noStoreJson({ ok: false, error: "Please sign in first." }, 401);
  }
  const url = new URL(req.url);
  const id = (url.searchParams.get("id") || "").trim();
  if (!id) return noStoreJson({ ok: false, error: "id is required." }, 400);

  const addresses = await deleteCustomerAddress(customer.id, id);
  return noStoreJson({ ok: true, addresses }, 200);
}
