import { revalidatePath } from "next/cache";
import { noStoreJson, requireAdminApiAuth, verifySameOrigin } from "@/lib/adminAuth";
import { resetCmsContent } from "@/lib/cmsStorage";
import { recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("storage:manage");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_content_reset",
    key: auth.username,
    limit: 5,
    windowSec: 300,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { error: "Reset rate limit reached. Please wait a few minutes." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const result = await resetCmsContent();
  if (!result.ok) {
    return noStoreJson({ error: result.error }, result.status);
  }

  try {
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath("/payment");
    revalidatePath("/contact");
  } catch {
    // Ignore revalidation errors outside active Next server contexts.
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "cms.content_reset",
    targetType: "cms",
    targetId: "live",
  }).catch(() => {});

  return noStoreJson(
    {
      ok: true,
      content: result.content,
      storage: result.storage,
    },
    200
  );
}
