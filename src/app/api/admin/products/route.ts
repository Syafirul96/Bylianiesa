import { revalidatePath } from "next/cache";
import { noStoreJson, requireAdminApiAuth, verifySameOrigin } from "@/lib/adminAuth";
import { syncAndTranslateCmsBilingual } from "@/lib/autoTranslate";
import {
  getCatalogProducts,
  getCmsContent,
  getStorageStatus,
  saveCmsContent,
} from "@/lib/cmsStorage";
import { recordAdminActivity } from "@/lib/orderStorage";
import { validateStructuredProductCatalog } from "@/lib/productEngine";

const MAX_PRODUCTS_BODY_BYTES = 500_000;

function revalidateProductRoutes(slugs: string[]): void {
  try {
    revalidatePath("/", "layout");
    revalidatePath("/products");
    revalidatePath("/sitemap.xml");
    for (const slug of slugs) {
      revalidatePath(`/products/${slug}`);
    }
  } catch {
    // Ignore revalidation errors outside active Next server contexts.
  }
}

export async function GET() {
  const auth = await requireAdminApiAuth("products:write");
  if (!auth.ok) return auth.response;

  const [products, storage] = await Promise.all([
    getCatalogProducts({ includeInactive: true, preferPrimary: true }),
    getStorageStatus(),
  ]);

  return noStoreJson({ ok: true, count: products.length, products, storage }, 200);
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("products:write");
  if (!auth.ok) return auth.response;

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_PRODUCTS_BODY_BYTES) {
    return noStoreJson({ error: "Products payload exceeds the 500 KB limit." }, 413);
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return noStoreJson({ error: "Unable to read request payload." }, 400);
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_PRODUCTS_BODY_BYTES) {
    return noStoreJson({ error: "Products payload exceeds the 500 KB limit." }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return noStoreJson({ error: "Invalid JSON payload." }, 400);
  }

  const candidateProducts = Array.isArray(body)
    ? body
    : typeof body === "object" && body !== null && "products" in body
      ? (body as { products: unknown }).products
      : null;

  const previousContent = await getCmsContent({ preferPrimary: true });
  const validated = validateStructuredProductCatalog(
    candidateProducts,
    previousContent.products
  );
  if (!validated.ok) {
    return noStoreJson({ error: validated.error }, 400);
  }

  const synced = await syncAndTranslateCmsBilingual(
    { ...previousContent, products: validated.products },
    previousContent
  );

  const saved = await saveCmsContent(synced.content);
  if (!saved.ok) {
    return noStoreJson({ error: saved.error }, saved.status);
  }

  const affectedSlugs = Array.from(
    new Set([
      ...previousContent.products.map((p) => p.slug),
      ...saved.content.products.map((p) => p.slug),
    ])
  );
  revalidateProductRoutes(affectedSlugs);

  await recordAdminActivity({
    actor: auth.username,
    action: "products.catalog_updated",
    targetType: "product",
    targetId: "catalog",
    details: {
      count: saved.content.products.length,
      affectedSlugs: affectedSlugs.slice(0, 20),
    },
  });

  return noStoreJson(
    {
      ok: true,
      count: saved.content.products.length,
      products: saved.content.products,
      storage: saved.storage,
    },
    200
  );
}
