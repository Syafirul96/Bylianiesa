import { revalidatePath } from "next/cache";
import { noStoreJson, requireAdminApiAuth, verifySameOrigin } from "@/lib/adminAuth";
import { isShippingConfigured } from "@/lib/shippingEngine";
import { getShippingConfig, saveShippingConfig } from "@/lib/shippingStorage";

const MAX_SHIPPING_BODY_BYTES = 200_000;

export async function GET() {
  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const config = await getShippingConfig({ preferPrimary: true });
  return noStoreJson(
    {
      ok: true,
      config,
      configured: isShippingConfigured(config),
    },
    200
  );
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("shipping:write");
  if (!auth.ok) return auth.response;

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_SHIPPING_BODY_BYTES) {
    return noStoreJson(
      { error: "Shipping configuration exceeds the 200 KB limit." },
      413
    );
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return noStoreJson({ error: "Unable to read request body." }, 400);
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_SHIPPING_BODY_BYTES) {
    return noStoreJson(
      { error: "Shipping configuration exceeds the 200 KB limit." },
      413
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return noStoreJson({ error: "Invalid JSON payload." }, 400);
  }

  const saved = await saveShippingConfig(body);
  if (!saved.ok) {
    return noStoreJson({ error: saved.error }, saved.status);
  }

  try {
    revalidatePath("/", "layout");
    revalidatePath("/products");
  } catch {
    // Ignore revalidation errors outside Next server contexts.
  }

  return noStoreJson(
    {
      ok: true,
      config: saved.config,
      configured: isShippingConfigured(saved.config),
      ...(saved.syncWarning ? { syncWarning: saved.syncWarning } : {}),
    },
    200
  );
}
