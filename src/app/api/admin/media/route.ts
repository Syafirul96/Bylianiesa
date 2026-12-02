import fs from "node:fs/promises";
import path from "node:path";
import {
  noStoreJson,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  ensureNeonSchema,
  getNeonConnectionString,
  parseNeonTimestamp,
} from "@/lib/neonDb";
import { recordAdminActivity } from "@/lib/orderStorage";
import { deleteUpstashKey } from "@/lib/upstashClient";

export const dynamic = "force-dynamic";

const SAFE_MEDIA_NAME_RE = /^[a-zA-Z0-9_-]{4,80}\.(jpg|png|webp)$/;

export interface MediaLibraryItem {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  byteSize: number;
  source: "upload" | "studio";
  createdAt: string | null;
}

export async function GET() {
  const auth = await requireAdminApiAuth("products:write");
  if (!auth.ok) return auth.response;

  const items: MediaLibraryItem[] = [];

  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const rows = (await sql`
        SELECT filename, mime, size_bytes, created_at
        FROM cms_media
        ORDER BY created_at DESC
        LIMIT 200
      `) as Array<{
        filename?: string;
        mime?: string;
        size_bytes?: number;
        created_at?: unknown;
      }>;

      for (const row of rows) {
        const filename = String(row.filename || "");
        if (!SAFE_MEDIA_NAME_RE.test(filename)) continue;
        items.push({
          id: `upload:${filename}`,
          filename,
          url: `/api/media/${filename}`,
          mimeType: String(row.mime || "image/jpeg"),
          byteSize: Number(row.size_bytes) || 0,
          source: "upload",
          createdAt: parseNeonTimestamp(row.created_at),
        });
      }
    } catch {
      // Continue returning studio assets if Neon is unavailable locally
    }
  }

  // Include core studio product photography assets (read-only)
  try {
    const productsDir = path.join(process.cwd(), "public", "images", "products");
    const entries = await fs.readdir(productsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !/\.(jpg|jpeg|png|webp)$/i.test(entry.name)) continue;
      const stat = await fs.stat(path.join(productsDir, entry.name));
      const ext = path.extname(entry.name).toLowerCase();
      items.push({
        id: `studio:${entry.name}`,
        filename: entry.name,
        url: `/images/products/${entry.name}`,
        mimeType:
          ext === ".png"
            ? "image/png"
            : ext === ".webp"
              ? "image/webp"
              : "image/jpeg",
        byteSize: stat.size,
        source: "studio",
        createdAt: stat.mtime.toISOString(),
      });
    }
  } catch {
    // Ignore if directory does not exist
  }

  return noStoreJson({ ok: true, count: items.length, items }, 200);
}

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("content:write");
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const filename = (url.searchParams.get("filename") || "").trim();
  if (!SAFE_MEDIA_NAME_RE.test(filename)) {
    return noStoreJson({ ok: false, error: "Invalid media filename." }, 400);
  }

  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return noStoreJson(
      { ok: false, error: "Database unavailable for media deletion." },
      503
    );
  }

  const sql = await ensureNeonSchema(neonUrl);
  const deleted = (await sql`
    DELETE FROM cms_media
    WHERE filename = ${filename}
    RETURNING filename
  `) as Array<{ filename?: string }>;

  if (deleted.length === 0) {
    return noStoreJson({ ok: false, error: "Uploaded media item not found." }, 404);
  }

  // Purge mirrored Upstash Redis cache entry so deleted media stops serving immediately
  await deleteUpstashKey(`bylianiesa:cms:media:v1:${filename}`).catch(() => {});

  await recordAdminActivity({
    actor: auth.username,
    action: "media.deleted",
    targetType: "media",
    targetId: filename,
  });

  return noStoreJson({ ok: true, deleted: filename }, 200);
}
