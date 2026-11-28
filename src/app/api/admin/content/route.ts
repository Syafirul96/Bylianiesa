import { revalidatePath } from "next/cache";
import { buildDefaultCmsContent } from "@/data/defaultCms";
import { noStoreJson, requireAdminApiAuth, verifySameOrigin } from "@/lib/adminAuth";
import { getCmsContent, getStorageStatus, saveCmsContent } from "@/lib/cmsStorage";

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
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const [content, storage] = await Promise.all([
    getCmsContent(),
    getStorageStatus(),
  ]);

  return noStoreJson(
    {
      content,
      storage,
      defaultContent: buildDefaultCmsContent(),
    },
    200
  );
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Asal permintaan tidak dibenarkan." }, 403);
  }

  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > 1_000_000) {
    return noStoreJson({ error: "Saiz payload terlalu besar (had 1 MB)." }, 413);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ error: "Payload JSON tidak sah." }, 400);
  }

  const result = await saveCmsContent(body);
  if (!result.ok) {
    return noStoreJson({ error: result.error }, result.status);
  }

  revalidateStorefrontRoutes();

  return noStoreJson(
    {
      ok: true,
      content: result.content,
      storage: result.storage,
    },
    200
  );
}
