import { noStoreJson, verifySameOrigin } from "@/lib/adminAuth";
import { getAuthenticatedCustomer } from "@/lib/customerAuth";
import { updateCustomerWishlist } from "@/lib/customerStorage";

export async function PUT(req: Request) {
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

  const rawIds = (body as Record<string, unknown>).wishlistIds;
  if (!Array.isArray(rawIds)) {
    return noStoreJson({ ok: false, error: "wishlistIds array is required." }, 400);
  }

  const saved = await updateCustomerWishlist(
    customer.id,
    rawIds.filter((x): x is string => typeof x === "string")
  );
  return noStoreJson({ ok: true, wishlistIds: saved }, 200);
}
