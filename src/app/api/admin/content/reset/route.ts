import { revalidatePath } from "next/cache";
import { noStoreJson, requireAdminApiAuth, verifySameOrigin } from "@/lib/adminAuth";
import { resetCmsContent } from "@/lib/cmsStorage";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("storage:manage");
  if (!auth.ok) return auth.response;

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

  return noStoreJson(
    {
      ok: true,
      content: result.content,
      storage: result.storage,
    },
    200
  );
}
