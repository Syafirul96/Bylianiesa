import {
  getClientRateKey,
  noStoreJson,
  readJsonBodyWithLimit,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { getAuthenticatedCustomer } from "@/lib/customerAuth";
import { updateCustomerWishlist } from "@/lib/customerStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    return noStoreJson({ ok: false, error: "Please sign in first." }, 401);
  }

  const rate = await consumeRateLimit({
    namespace: "customer_wishlist",
    key: `${customer.id}:${getClientRateKey(req)}`,
    limit: 60,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { ok: false, error: "Too many wishlist updates. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;

  const rawIds = bodyRes.data.wishlistIds;
  if (!Array.isArray(rawIds)) {
    return noStoreJson({ ok: false, error: "wishlistIds array is required." }, 400);
  }

  const saved = await updateCustomerWishlist(
    customer.id,
    rawIds.filter((x): x is string => typeof x === "string")
  );
  return noStoreJson({ ok: true, wishlistIds: saved }, 200);
}
