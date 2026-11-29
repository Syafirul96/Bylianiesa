import { getClientRateKey, noStoreJson } from "@/lib/adminAuth";
import { validateCartAgainstCatalog } from "@/lib/cartEngine";
import { getCatalogProducts } from "@/lib/cmsStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

const MAX_CART_BODY_BYTES = 100_000;

export async function POST(req: Request) {
  const rateKey = getClientRateKey(req);
  const rate = await consumeRateLimit({
    namespace: "cart_validate",
    key: rateKey,
    limit: 60,
    windowSec: 60,
  });

  if (!rate.allowed) {
    return noStoreJson(
      {
        ok: false,
        code: "RATE_LIMITED",
        error: "Too many cart validation requests. Please wait a moment and try again.",
      },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_CART_BODY_BYTES) {
    return noStoreJson({ ok: false, error: "Cart payload is too large." }, 413);
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return noStoreJson({ ok: false, error: "Unable to read request body." }, 400);
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_CART_BODY_BYTES) {
    return noStoreJson({ ok: false, error: "Cart payload is too large." }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }

  const rawItems =
    typeof body === "object" && body !== null && "items" in body
      ? (body as { items: unknown }).items
      : null;

  let catalog;
  try {
    catalog = await getCatalogProducts({
      includeInactive: true,
      preferPrimary: true,
    });
  } catch {
    return noStoreJson(
      {
        ok: false,
        error: "Unable to load authoritative catalog right now. Please try again shortly.",
      },
      503
    );
  }

  const validated = validateCartAgainstCatalog(rawItems, catalog);
  if (!validated.ok) {
    return noStoreJson({ ok: false, error: validated.error }, 400);
  }

  return noStoreJson(
    {
      ok: true,
      cart: validated.cart,
    },
    200
  );
}
