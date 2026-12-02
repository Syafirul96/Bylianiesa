import {
  getClientRateKey,
  noStoreJson,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import { saveUploadedMedia } from "@/lib/cmsStorage";
import { recordAdminActivity } from "@/lib/orderStorage";
import { consumeRateLimit } from "@/lib/rateLimit";

const MAX_UPLOAD_BYTES = 2_500_000; // 2.5 MB

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Request origin is not allowed." }, 403);
  }

  const auth = await requireAdminApiAuth("products:write");
  if (!auth.ok) return auth.response;

  const rate = await consumeRateLimit({
    namespace: "admin_upload",
    key: `${auth.username}:${getClientRateKey(req)}`,
    limit: 30,
    windowSec: 60,
  });
  if (!rate.allowed) {
    return noStoreJson(
      { error: "Too many uploads in a short period. Please wait a moment." },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return noStoreJson({ error: "Invalid multipart upload format." }, 400);
  }

  const file = formData.get("file");
  const prefixRaw = formData.get("prefix");
  const prefix = typeof prefixRaw === "string" ? prefixRaw : "asset";

  if (!(file instanceof File)) {
    return noStoreJson({ error: "No image file selected." }, 400);
  }

  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return noStoreJson(
      { error: "Image size must be between 1 byte and 2.5 MB." },
      400
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const saved = await saveUploadedMedia(bytes, prefix);
  if (!saved.ok) {
    return noStoreJson({ error: saved.error }, saved.status);
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "media.uploaded",
    targetType: "media",
    targetId: saved.filename,
    details: { mime: saved.mime, size: saved.size },
  }).catch(() => {});

  return noStoreJson(
    {
      ok: true,
      url: saved.url,
      filename: saved.filename,
      mime: saved.mime,
      size: saved.size,
    },
    200
  );
}
