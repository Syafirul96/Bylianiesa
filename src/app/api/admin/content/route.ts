import { revalidatePath } from "next/cache";
import { buildDefaultCmsContent } from "@/data/defaultCms";
import {
  noStoreJson,
  requireAdminApiAuth,
  roleHasPermission,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { syncAndTranslateCmsBilingual } from "@/lib/autoTranslate";
import { getCmsContent, getStorageStatus, saveCmsContent } from "@/lib/cmsStorage";
import { normalizeCmsContent } from "@/lib/cmsValidation";
import { recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

const MAX_CONTENT_BODY_BYTES = 1_000_000;

function revalidateStorefrontRoutes(slugs: string[] = []): void {
  try {
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath("/payment");
    revalidatePath("/contact");
    revalidatePath("/sitemap.xml");
    for (const slug of slugs) {
      revalidatePath(`/products/${slug}`);
    }
  } catch {
    // Ignore revalidation errors outside active Next server contexts.
  }
}

export async function GET() {
  const auth = await requireAdminApiAuth("dashboard:read");
  if (!auth.ok) return auth.response;

  const [content, storage] = await Promise.all([
    getCmsContent({ preferPrimary: true }),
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
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("products:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_content_write",
    key: auth.username,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { error: "Too many save requests. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_CONTENT_BODY_BYTES) {
    return noStoreJson({ error: "Payload size exceeds the 1 MB limit." }, 413);
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return noStoreJson({ error: "Unable to read request payload." }, 400);
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_CONTENT_BODY_BYTES) {
    return noStoreJson({ error: "Payload size exceeds the 1 MB limit." }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return noStoreJson({ error: "Invalid JSON payload." }, 400);
  }

  const normalized = normalizeCmsContent(body);
  if (!normalized.ok) {
    return noStoreJson({ error: normalized.error }, 400);
  }

  const previousContent = await getCmsContent({ preferPrimary: true });
  const canEditSiteContent = roleHasPermission(auth.role, "content:write");
  const scopedPayload = canEditSiteContent
    ? normalized.data
    : {
        ...previousContent,
        products: normalized.data.products,
      };
  const synced = await syncAndTranslateCmsBilingual(scopedPayload, previousContent);

  const result = await saveCmsContent(synced.content);
  if (!result.ok) {
    return noStoreJson({ error: result.error }, result.status);
  }

  const affectedSlugs = Array.from(
    new Set([
      ...previousContent.products.map((p) => p.slug),
      ...result.content.products.map((p) => p.slug),
    ])
  );
  revalidateStorefrontRoutes(affectedSlugs);

  await recordAdminActivity({
    actor: auth.username,
    action: canEditSiteContent ? "cms.content_saved" : "products.catalog_saved",
    targetType: canEditSiteContent ? "cms" : "products",
    targetId: "live",
    details: {
      productCount: result.content.products.length,
      translatedCount: synced.translatedCount,
    },
  }).catch(() => {});

  return noStoreJson(
    {
      ok: true,
      content: result.content,
      storage: result.storage,
      translation: {
        translatedCount: synced.translatedCount,
        toEnglishCount: synced.toEnglishCount,
        toMalayCount: synced.toMalayCount,
        fallbackCount: synced.fallbackCount,
      },
    },
    200
  );
}
