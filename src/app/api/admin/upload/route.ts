import { noStoreJson, requireAdminApiAuth, verifySameOrigin } from "@/lib/adminAuth";
import { saveUploadedMedia } from "@/lib/cmsStorage";

const MAX_UPLOAD_BYTES = 2_500_000; // 2.5 MB

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ error: "Asal permintaan tidak dibenarkan." }, 403);
  }

  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return noStoreJson({ error: "Format muat naik multipart tidak sah." }, 400);
  }

  const file = formData.get("file");
  const prefixRaw = formData.get("prefix");
  const prefix = typeof prefixRaw === "string" ? prefixRaw : "asset";

  if (!(file instanceof File)) {
    return noStoreJson({ error: "Tiada fail imej dipilih." }, 400);
  }

  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return noStoreJson(
      { error: "Saiz imej mestilah antara 1 byte hingga 2.5 MB." },
      400
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const saved = await saveUploadedMedia(bytes, prefix);
  if (!saved.ok) {
    return noStoreJson({ error: saved.error }, saved.status);
  }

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
