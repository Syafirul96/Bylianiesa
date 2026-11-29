import { noStoreJson, verifySameOrigin } from "@/lib/adminAuth";
import { getAuthenticatedCustomer } from "@/lib/customerAuth";
import {
  listCustomerAddresses,
  updateCustomerProfile,
} from "@/lib/customerStorage";
import { listOrdersForCustomer } from "@/lib/orderStorage";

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
  const res = await updateCustomerProfile(customer.id, {
    fullName: typeof rec.fullName === "string" ? rec.fullName : undefined,
    phone: typeof rec.phone === "string" ? rec.phone : undefined,
    currentPassword:
      typeof rec.currentPassword === "string" ? rec.currentPassword : undefined,
    newPassword:
      typeof rec.newPassword === "string" ? rec.newPassword : undefined,
  });

  if (!res.ok) {
    return noStoreJson({ ok: false, error: res.error }, res.status);
  }

  return noStoreJson({ ok: true, customer: res.customer }, 200);
}
