import {
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  getCatalogCategories,
  saveCatalogCategories,
} from "@/lib/categoryStorage";
import { recordAdminActivity } from "@/lib/orderStorage";

export async function GET() {
  const auth = await requireAdminApiAuth("categories:write");
  if (!auth.ok) return auth.response;

  const categories = await getCatalogCategories({
    includeInactive: true,
    preferPrimary: true,
  });

  return noStoreJson({ ok: true, categories }, 200);
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("categories:write");
  if (!auth.ok) return auth.response;

  const bodyRes = await readJsonBodyWithLimit(req, 100_000);
  if (!bodyRes.ok) return bodyRes.response;

  const categoriesInput = bodyRes.data.categories;
  const saved = await saveCatalogCategories(categoriesInput);
  if (!saved.ok) {
    return noStoreJson({ ok: false, error: saved.error }, saved.status);
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "categories.updated",
    targetType: "catalog_categories",
    details: { count: saved.categories.length },
  });

  return noStoreJson({ ok: true, categories: saved.categories }, 200);
}
