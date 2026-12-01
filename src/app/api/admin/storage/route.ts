import { revalidatePath } from "next/cache";
import {
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { recordAdminActivity } from "@/lib/orderStorage";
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

  const bodyRes = await readJsonBodyWithLimit(req, 8_192);
  if (!bodyRes.ok) return bodyRes.response;

  const action =
    typeof bodyRes.data.action === "string" ? bodyRes.data.action : null;

  if (action === "sync-neon-to-upstash") {
    const result = await syncNeonToUpstash();
    if (!result.ok) {
      return noStoreJson(
        { ok: false, error: result.error, storage: result.storage },
        result.status
      );
    }
    await recordAdminActivity({
      actor: auth.username,
      action: "storage.sync_neon_to_upstash",
      targetType: "storage",
      targetId: "upstash",
    });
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
    await recordAdminActivity({
      actor: auth.username,
      action: "storage.purge_upstash_cache",
      targetType: "storage",
      targetId: "upstash",
    });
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
    await recordAdminActivity({
      actor: auth.username,
      action: "storage.verify_neon_schema",
      targetType: "storage",
      targetId: "neon",
    });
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
