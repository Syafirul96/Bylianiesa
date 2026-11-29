import { revalidatePath } from "next/cache";
import { noStoreJson, requireAdminApiAuth, verifySameOrigin } from "@/lib/adminAuth";
import {
  getStorageStatus,
  initNeonTablesAction,
  purgeUpstashCache,
  syncNeonToUpstash,
} from "@/lib/cmsStorage";

function revalidateStorefrontRoutes(): void {
  try {
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath("/payment");
    revalidatePath("/contact");
  } catch {
    // Ignore revalidation errors outside active Next server contexts.
  }
}

export async function GET() {
  const auth = await requireAdminApiAuth("system:read");
  if (!auth.ok) return auth.response;

  const storage = await getStorageStatus();
  return noStoreJson({ ok: true, storage }, 200);
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("storage:manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ error: "Invalid JSON request body." }, 400);
  }

  const action =
    typeof body === "object" && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>).action
      : null;

  if (action === "sync-neon-to-upstash") {
    const result = await syncNeonToUpstash();
    if (!result.ok) {
      return noStoreJson(
        { ok: false, error: result.error, storage: result.storage },
        result.status
      );
    }
    revalidateStorefrontRoutes();
    return noStoreJson(
      { ok: true, message: result.message, storage: result.storage },
      200
    );
  }

  if (action === "purge-upstash-cache") {
    const result = await purgeUpstashCache();
    if (!result.ok) {
      return noStoreJson(
        { ok: false, error: result.error, storage: result.storage },
        result.status
      );
    }
    revalidateStorefrontRoutes();
    return noStoreJson(
      { ok: true, message: result.message, storage: result.storage },
      200
    );
  }

  if (action === "init-neon-schema") {
    const result = await initNeonTablesAction();
    if (!result.ok) {
      return noStoreJson(
        { ok: false, error: result.error, storage: result.storage },
        result.status
      );
    }
    return noStoreJson(
      { ok: true, message: result.message, storage: result.storage },
      200
    );
  }

  return noStoreJson(
    { error: "Unsupported storage action." },
    400
  );
}
