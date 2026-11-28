import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { buildDefaultCmsContent } from "@/data/defaultCms";
import type { CmsContent, CmsStorageBackend, CmsStorageStatus } from "@/lib/cmsTypes";
import { normalizeCmsContent } from "@/lib/cmsValidation";

const DATA_DIR = path.join(process.cwd(), "data");
const CMS_FILE_PATH = path.join(DATA_DIR, "cms-content.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

const KV_CONTENT_KEY = "bylianiesa:cms:content:v1";
const KV_MEDIA_PREFIX = "bylianiesa:cms:media:v1:";

const SAFE_MEDIA_NAME_RE = /^[a-zA-Z0-9_-]{4,80}\.(jpg|png|webp)$/;

function getKvConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  const trimmedUrl = url.trim().replace(/\/+$/, "");
  const trimmedToken = token.trim();
  if (!trimmedUrl || !trimmedToken) return null;
  return { url: trimmedUrl, token: trimmedToken };
}

async function kvCommand(
  kv: { url: string; token: string },
  command: string[]
): Promise<unknown> {
  const response = await fetch(kv.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${kv.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`KV REST error ${response.status}`);
  }
  const payload = (await response.json()) as { result?: unknown; error?: string };
  if (payload.error) {
    throw new Error(payload.error);
  }
  return payload.result ?? null;
}

async function isLocalDirWritable(): Promise<boolean> {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const probe = path.join(DATA_DIR, `.write-probe-${process.pid}.tmp`);
    await fs.writeFile(probe, "ok", "utf8");
    await fs.unlink(probe);
    return true;
  } catch {
    return false;
  }
}

export async function getStorageStatus(): Promise<CmsStorageStatus> {
  const kv = getKvConfig();
  if (kv) {
    let updatedAt: string | null = null;
    let hasCustom = false;
    try {
      const raw = await kvCommand(kv, ["GET", KV_CONTENT_KEY]);
      if (typeof raw === "string" && raw.trim()) {
        hasCustom = true;
        const parsed = JSON.parse(raw) as { updatedAt?: unknown };
        updatedAt = typeof parsed.updatedAt === "string" ? parsed.updatedAt : null;
      }
    } catch {
      // Leave defaults if KV read probe fails.
    }
    return {
      backend: "kv",
      writable: true,
      updatedAt,
      hasCustomSavedData: hasCustom,
    };
  }

  let updatedAt: string | null = null;
  let hasCustom = false;
  try {
    const raw = await fs.readFile(CMS_FILE_PATH, "utf8");
    hasCustom = true;
    const parsed = JSON.parse(raw) as { updatedAt?: unknown };
    updatedAt = typeof parsed.updatedAt === "string" ? parsed.updatedAt : null;
  } catch {
    // No custom file yet.
  }

  const writable = await isLocalDirWritable();
  const backend: CmsStorageBackend = writable ? "local-file" : "read-only";
  return {
    backend,
    writable,
    updatedAt,
    hasCustomSavedData: hasCustom,
  };
}

export async function getCmsContent(): Promise<CmsContent> {
  const kv = getKvConfig();
  if (kv) {
    try {
      const raw = await kvCommand(kv, ["GET", KV_CONTENT_KEY]);
      if (typeof raw === "string" && raw.trim()) {
        const parsed = JSON.parse(raw) as unknown;
        const normalized = normalizeCmsContent(parsed);
        if (normalized.ok) {
          return normalized.data;
        }
      }
    } catch {
      // Fall back to local file or source defaults if KV is temporarily unreachable.
    }
  }

  try {
    const raw = await fs.readFile(CMS_FILE_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    const normalized = normalizeCmsContent(parsed);
    if (normalized.ok) {
      return normalized.data;
    }
  } catch {
    // Fall back to canonical source defaults.
  }

  return buildDefaultCmsContent();
}

export async function saveCmsContent(
  input: unknown
): Promise<{
  ok: true;
  content: CmsContent;
  storage: CmsStorageStatus;
} | {
  ok: false;
  status: number;
  error: string;
}> {
  const normalized = normalizeCmsContent(input);
  if (!normalized.ok) {
    return { ok: false, status: 400, error: normalized.error };
  }

  const contentToSave: CmsContent = {
    ...normalized.data,
    updatedAt: new Date().toISOString(),
  };

  const kv = getKvConfig();
  if (kv) {
    try {
      await kvCommand(kv, ["SET", KV_CONTENT_KEY, JSON.stringify(contentToSave)]);
      return {
        ok: true,
        content: contentToSave,
        storage: {
          backend: "kv",
          writable: true,
          updatedAt: contentToSave.updatedAt,
          hasCustomSavedData: true,
        },
      };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error:
          err instanceof Error
            ? `Gagal menyimpan ke storan KV: ${err.message}`
            : "Gagal menyimpan ke storan KV.",
      };
    }
  }

  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tempPath = `${CMS_FILE_PATH}.${crypto.randomBytes(6).toString("hex")}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(contentToSave, null, 2), "utf8");
    await fs.rename(tempPath, CMS_FILE_PATH);
    return {
      ok: true,
      content: contentToSave,
      storage: {
        backend: "local-file",
        writable: true,
        updatedAt: contentToSave.updatedAt,
        hasCustomSavedData: true,
      },
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      return {
        ok: false,
        status: 503,
        error:
          "Sistem fail pelayan ini adalah read-only (serverless). Konfigurasikan KV_REST_API_URL & KV_REST_API_TOKEN atau UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN, atau muat turun JSON untuk commit ke repositori.",
      };
    }
    return {
      ok: false,
      status: 500,
      error: "Gagal menulis data CMS ke fail tempatan.",
    };
  }
}

export async function resetCmsContent(): Promise<{
  ok: true;
  content: CmsContent;
  storage: CmsStorageStatus;
} | {
  ok: false;
  status: number;
  error: string;
}> {
  const defaults = buildDefaultCmsContent();
  const kv = getKvConfig();
  if (kv) {
    try {
      await kvCommand(kv, ["DEL", KV_CONTENT_KEY]);
      return {
        ok: true,
        content: defaults,
        storage: {
          backend: "kv",
          writable: true,
          updatedAt: null,
          hasCustomSavedData: false,
        },
      };
    } catch {
      return {
        ok: false,
        status: 500,
        error: "Gagal memadam data tersuai daripada storan KV.",
      };
    }
  }

  try {
    await fs.unlink(CMS_FILE_PATH);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT") {
      if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
        return {
          ok: false,
          status: 503,
          error: "Sistem fail pelayan ini adalah read-only.",
        };
      }
      return {
        ok: false,
        status: 500,
        error: "Gagal memadam fail konfigurasi CMS tempatan.",
      };
    }
  }

  const writable = await isLocalDirWritable();
  return {
    ok: true,
    content: defaults,
    storage: {
      backend: writable ? "local-file" : "read-only",
      writable,
      updatedAt: null,
      hasCustomSavedData: false,
    },
  };
}

export function detectImageTypeFromBytes(
  bytes: Uint8Array
): { ext: "jpg" | "png" | "webp"; mime: string } | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: "webp", mime: "image/webp" };
  }

  return null;
}

export async function saveUploadedMedia(
  bytes: Uint8Array,
  prefix = "asset"
): Promise<
  | { ok: true; filename: string; url: string; mime: string; size: number }
  | { ok: false; status: number; error: string }
> {
  const detected = detectImageTypeFromBytes(bytes);
  if (!detected) {
    return {
      ok: false,
      status: 400,
      error: "Format imej tidak disokong. Sila muat naik fail JPG, PNG, atau WebP sahaja.",
    };
  }

  const safePrefix =
    prefix
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "asset";

  const filename = `${safePrefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${detected.ext}`;

  const kv = getKvConfig();
  if (kv) {
    try {
      const payload = JSON.stringify({
        mime: detected.mime,
        b64: Buffer.from(bytes).toString("base64"),
      });
      await kvCommand(kv, ["SET", `${KV_MEDIA_PREFIX}${filename}`, payload]);
      return {
        ok: true,
        filename,
        url: `/api/media/${filename}`,
        mime: detected.mime,
        size: bytes.length,
      };
    } catch {
      return {
        ok: false,
        status: 500,
        error: "Gagal menyimpan imej ke storan KV.",
      };
    }
  }

  try {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    const targetPath = path.join(UPLOADS_DIR, filename);
    const tempPath = `${targetPath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    await fs.writeFile(tempPath, bytes);
    await fs.rename(tempPath, targetPath);
    return {
      ok: true,
      filename,
      url: `/api/media/${filename}`,
      mime: detected.mime,
      size: bytes.length,
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      return {
        ok: false,
        status: 503,
        error:
          "Muat naik fail tidak tersedia pada pelayan read-only tanpa KV. Gunakan URL imej yang dihoskan atau aktifkan KV/Upstash.",
      };
    }
    return {
      ok: false,
      status: 500,
      error: "Gagal menyimpan imej yang dimuat naik.",
    };
  }
}

export async function readUploadedMedia(
  filename: string
): Promise<{ bytes: Buffer; mime: string } | null> {
  if (!SAFE_MEDIA_NAME_RE.test(filename)) return null;

  const kv = getKvConfig();
  if (kv) {
    try {
      const raw = await kvCommand(kv, ["GET", `${KV_MEDIA_PREFIX}${filename}`]);
      if (typeof raw === "string" && raw) {
        const parsed = JSON.parse(raw) as { mime?: string; b64?: string };
        if (typeof parsed.b64 === "string") {
          const bytes = Buffer.from(parsed.b64, "base64");
          const detected = detectImageTypeFromBytes(bytes);
          if (detected) {
            return { bytes, mime: detected.mime };
          }
        }
      }
    } catch {
      // Fall through to local file check.
    }
  }

  try {
    const filePath = path.join(UPLOADS_DIR, filename);
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) {
      return null;
    }
    const bytes = await fs.readFile(resolved);
    const detected = detectImageTypeFromBytes(bytes);
    if (!detected) return null;
    return { bytes, mime: detected.mime };
  } catch {
    return null;
  }
}
