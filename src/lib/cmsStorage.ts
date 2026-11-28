import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { buildDefaultCmsContent } from "@/data/defaultCms";
import type { CmsContent, CmsStorageBackend, CmsStorageStatus } from "@/lib/cmsTypes";
import { normalizeCmsContent } from "@/lib/cmsValidation";
import {
  CMS_LIVE_DOC_KEY,
  ensureNeonSchema,
  formatSafeNeonError,
  getNeonConnectionString,
  parseNeonBytea,
  parseNeonTimestamp,
} from "@/lib/neonDb";

const DATA_DIR = path.join(process.cwd(), "data");
const CMS_FILE_PATH = path.join(DATA_DIR, "cms-content.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

const KV_CONTENT_KEY = "bylianiesa:cms:content:v1";
const KV_MEDIA_PREFIX = "bylianiesa:cms:media:v1:";

const SAFE_MEDIA_NAME_RE = /^[a-zA-Z0-9_-]{4,80}\.(jpg|png|webp)$/;
const MAX_MEDIA_BYTES = 2_500_000;
const KV_TIMEOUT_MS = 5000;

type KvSourceName =
  | "UPSTASH_REDIS_REST_*"
  | "BYLIANIESA_KV_REST_API_*"
  | "KV_REST_API_*";

interface KvPair {
  source: KvSourceName;
  url: string;
  token: string;
}

type KvConfigResult =
  | { ok: true; pairs: KvPair[] }
  | { ok: false; error: string }
  | null;

function formatSafeKvError(err: unknown): string {
  const message =
    err instanceof Error ? err.message : "Sambungan Upstash Redis / KV gagal.";
  const sourceMatch = message.match(
    /\[((?:UPSTASH_REDIS_REST_\*|BYLIANIESA_KV_REST_API_\*|KV_REST_API_\*)(?:,\s*(?:UPSTASH_REDIS_REST_\*|BYLIANIESA_KV_REST_API_\*|KV_REST_API_\*))*)\]/
  );
  const sourceSuffix = sourceMatch ? ` [${sourceMatch[1]}]` : "";

  if (/timeout|aborted/i.test(message)) {
    return `Sambungan ke Upstash Redis / KV tamat masa (timeout)${sourceSuffix}.`;
  }
  if (/noperm|read-only|readonly/i.test(message)) {
    return `Token Upstash Redis / KV ini adalah mod baca sahaja (read-only / NOPERM)${sourceSuffix}. Gunakan token baca-tulis penuh.`;
  }
  if (/401|403|unauthorized|wrongpass|invalid token/i.test(message)) {
    return `Token akses Upstash Redis / KV tidak sah atau ditolak (401/403)${sourceSuffix}.`;
  }
  if (/enotfound|econnrefused|fetch failed|network/i.test(message)) {
    return `Host Upstash Redis / KV tidak dapat dicapai melalui rangkaian${sourceSuffix}.`;
  }
  return message.replace(/https?:\/\/\S+/gi, "[url]").slice(0, 180);
}

function cleanEnvValue(raw: string | undefined, keyName: string): string {
  let value = (raw || "").trim();
  if (!value) return "";

  // Strip accidental "KEY=value" paste into Vercel Dashboard value fields.
  const keyPrefixRe = new RegExp(`^${keyName}\\s*=\\s*`, "i");
  if (keyPrefixRe.test(value)) {
    value = value.replace(keyPrefixRe, "").trim();
  }

  // Strip wrapping single/double quotes and stray line breaks from copy-paste.
  value = value
    .replace(/^["']+|["']+$/g, "")
    .replace(/[\r\n]+/g, "")
    .trim();
  return value;
}

function cleanKvUrl(raw: string | undefined, keyName: string): string {
  return cleanEnvValue(raw, keyName).replace(/\/+$/, "");
}

function cleanKvToken(raw: string | undefined, keyName: string): string {
  let token = cleanEnvValue(raw, keyName);
  // Strip accidental "Bearer " header prefix and stray quotes/line-wrap whitespace.
  token = token
    .replace(/^Bearer\s+/i, "")
    .replace(/^["']+|["']+$/g, "")
    .replace(/\s+/g, "");
  return token;
}

function validateKvPair(
  source: KvSourceName,
  rawUrl: string | undefined,
  urlKey: string,
  rawToken: string | undefined,
  tokenKey: string
): { pair: KvPair } | { error: string } | null {
  const url = cleanKvUrl(rawUrl, urlKey);
  const token = cleanKvToken(rawToken, tokenKey);

  if (!url && !token) return null;
  if (!url || !token) {
    return {
      error: `Kedua-dua URL dan TOKEN Upstash Redis / KV diperlukan [${source}].`,
    };
  }

  try {
    const parsed = new URL(url);
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
    if (parsed.protocol !== "https:" && !isLocalHttp) {
      return {
        error: `URL REST Upstash Redis / KV mesti menggunakan HTTPS [${source}].`,
      };
    }
  } catch {
    return {
      error: `Format URL REST Upstash Redis / KV tidak sah [${source}].`,
    };
  }

  return { pair: { source, url, token } };
}

function resolveKvConfig(): KvConfigResult {
  const candidates = [
    validateKvPair(
      "UPSTASH_REDIS_REST_*",
      process.env.UPSTASH_REDIS_REST_URL,
      "UPSTASH_REDIS_REST_URL",
      process.env.UPSTASH_REDIS_REST_TOKEN,
      "UPSTASH_REDIS_REST_TOKEN"
    ),
    validateKvPair(
      "BYLIANIESA_KV_REST_API_*",
      process.env.BYLIANIESA_KV_REST_API_URL,
      "BYLIANIESA_KV_REST_API_URL",
      process.env.BYLIANIESA_KV_REST_API_TOKEN,
      "BYLIANIESA_KV_REST_API_TOKEN"
    ),
    validateKvPair(
      "KV_REST_API_*",
      process.env.KV_REST_API_URL,
      "KV_REST_API_URL",
      process.env.KV_REST_API_TOKEN,
      "KV_REST_API_TOKEN"
    ),
  ];

  const pairs: KvPair[] = [];
  const errors: string[] = [];

  for (const candidate of candidates) {
    if (!candidate) continue;
    if ("error" in candidate) {
      errors.push(candidate.error);
      continue;
    }
    const alreadyExists = pairs.some(
      (existing) =>
        existing.url === candidate.pair.url &&
        existing.token === candidate.pair.token
    );
    if (!alreadyExists) {
      pairs.push(candidate.pair);
    }
  }

  if (pairs.length > 0) {
    return { ok: true, pairs };
  }
  if (errors.length > 0) {
    return { ok: false, error: errors[0] };
  }
  return null;
}

async function kvCommandSingle(pair: KvPair, command: string[]): Promise<unknown> {
  const response = await fetch(pair.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${pair.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
    signal: AbortSignal.timeout(KV_TIMEOUT_MS),
  });

  if (!response.ok) {
    let detail = "";
    try {
      const errBody = (await response.json()) as { error?: unknown };
      if (typeof errBody.error === "string") {
        detail = ` ${errBody.error}`;
      }
    } catch {
      // Ignore non-JSON error responses.
    }
    throw new Error(`KV REST error ${response.status}${detail} [${pair.source}]`);
  }

  const payload = (await response.json()) as { result?: unknown; error?: string };
  if (payload.error) {
    throw new Error(`${payload.error} [${pair.source}]`);
  }
  return payload.result ?? null;
}

async function kvCommand(
  kv: { pairs: KvPair[] },
  command: string[]
): Promise<unknown> {
  const failedSources: KvSourceName[] = [];
  let lastError: unknown = null;

  for (const pair of kv.pairs) {
    try {
      return await kvCommandSingle(pair, command);
    } catch (err) {
      failedSources.push(pair.source);
      lastError = err;
    }
  }

  if (lastError instanceof Error) {
    const tag = `[${failedSources.join(", ")}]`;
    const withoutSingleTag = lastError.message.replace(
      /\s*\[(?:UPSTASH_REDIS_REST_\*|BYLIANIESA_KV_REST_API_\*|KV_REST_API_\*)\]\s*$/,
      ""
    );
    throw new Error(`${withoutSingleTag} ${tag}`);
  }
  throw new Error(`KV REST request failed [${failedSources.join(", ")}]`);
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
  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const rows = await sql`
        SELECT updated_at
        FROM cms_documents
        WHERE doc_key = ${CMS_LIVE_DOC_KEY}
        LIMIT 1
      `;
      const row = rows[0] as { updated_at?: unknown } | undefined;
      return {
        backend: "neon",
        writable: true,
        updatedAt: row ? parseNeonTimestamp(row.updated_at) : null,
        hasCustomSavedData: Boolean(row),
      };
    } catch (err) {
      return {
        backend: "neon",
        writable: false,
        updatedAt: null,
        hasCustomSavedData: false,
        connectionError: formatSafeNeonError(err),
      };
    }
  }

  const kv = resolveKvConfig();
  if (kv) {
    if (!kv.ok) {
      return {
        backend: "kv",
        writable: false,
        updatedAt: null,
        hasCustomSavedData: false,
        connectionError: kv.error,
      };
    }
    try {
      const raw = await kvCommand(kv, ["GET", KV_CONTENT_KEY]);
      let updatedAt: string | null = null;
      let hasCustom = false;
      if (typeof raw === "string" && raw.trim()) {
        hasCustom = true;
        const parsed = JSON.parse(raw) as { updatedAt?: unknown };
        updatedAt = typeof parsed.updatedAt === "string" ? parsed.updatedAt : null;
      }
      return {
        backend: "kv",
        writable: true,
        updatedAt,
        hasCustomSavedData: hasCustom,
      };
    } catch (err) {
      return {
        backend: "kv",
        writable: false,
        updatedAt: null,
        hasCustomSavedData: false,
        connectionError: formatSafeKvError(err),
      };
    }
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
  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const rows = await sql`
        SELECT content, updated_at
        FROM cms_documents
        WHERE doc_key = ${CMS_LIVE_DOC_KEY}
        LIMIT 1
      `;
      const row = rows[0] as { content?: unknown; updated_at?: unknown } | undefined;
      if (!row) {
        return buildDefaultCmsContent();
      }
      const parsed =
        typeof row.content === "string"
          ? (JSON.parse(row.content) as unknown)
          : row.content;
      const normalized = normalizeCmsContent(parsed);
      if (normalized.ok) {
        return {
          ...normalized.data,
          updatedAt: normalized.data.updatedAt ?? parseNeonTimestamp(row.updated_at),
        };
      }
      return buildDefaultCmsContent();
    } catch (err) {
      console.error("Neon CMS read fallback:", formatSafeNeonError(err));
      // Fall back to local file or source defaults if Neon is temporarily unreachable.
    }
  }

  const kv = resolveKvConfig();
  if (kv && kv.ok) {
    try {
      const raw = await kvCommand(kv, ["GET", KV_CONTENT_KEY]);
      if (typeof raw === "string" && raw.trim()) {
        const parsed = JSON.parse(raw) as unknown;
        const normalized = normalizeCmsContent(parsed);
        if (normalized.ok) {
          return normalized.data;
        }
      }
    } catch (err) {
      console.error("KV/Upstash CMS read fallback:", formatSafeKvError(err));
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

  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const payloadJson = JSON.stringify(contentToSave);
      await sql`
        INSERT INTO cms_documents (doc_key, schema_version, content, updated_at)
        VALUES (${CMS_LIVE_DOC_KEY}, ${contentToSave.version}, ${payloadJson}::jsonb, ${contentToSave.updatedAt}::timestamptz)
        ON CONFLICT (doc_key) DO UPDATE SET
          schema_version = EXCLUDED.schema_version,
          content = EXCLUDED.content,
          updated_at = EXCLUDED.updated_at
      `;
      return {
        ok: true,
        content: contentToSave,
        storage: {
          backend: "neon",
          writable: true,
          updatedAt: contentToSave.updatedAt,
          hasCustomSavedData: true,
        },
      };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Gagal menyimpan ke Neon PostgreSQL: ${formatSafeNeonError(err)}`,
      };
    }
  }

  const kv = resolveKvConfig();
  if (kv) {
    if (!kv.ok) {
      return { ok: false, status: 500, error: kv.error };
    }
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
        error: `Gagal menyimpan ke storan Upstash Redis / KV: ${formatSafeKvError(err)}`,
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
          "Sistem fail pelayan ini adalah read-only (serverless). Konfigurasikan DATABASE_URL (Neon PostgreSQL) atau KV_REST_API_URL & KV_REST_API_TOKEN, atau muat turun JSON untuk commit ke repositori.",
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
  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      await sql`
        DELETE FROM cms_documents
        WHERE doc_key = ${CMS_LIVE_DOC_KEY}
      `;
      return {
        ok: true,
        content: defaults,
        storage: {
          backend: "neon",
          writable: true,
          updatedAt: null,
          hasCustomSavedData: false,
        },
      };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Gagal memadam data tersuai daripada Neon PostgreSQL: ${formatSafeNeonError(err)}`,
      };
    }
  }

  const kv = resolveKvConfig();
  if (kv) {
    if (!kv.ok) {
      return { ok: false, status: 500, error: kv.error };
    }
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
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Gagal memadam data tersuai daripada Upstash Redis / KV: ${formatSafeKvError(err)}`,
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
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) {
    return {
      ok: false,
      status: 400,
      error: "Saiz imej mestilah antara 1 byte hingga 2.5 MB.",
    };
  }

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

  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const buffer = Buffer.from(bytes);
      await sql`
        INSERT INTO cms_media (filename, mime, size_bytes, data)
        VALUES (${filename}, ${detected.mime}, ${buffer.byteLength}, ${buffer})
      `;
      return {
        ok: true,
        filename,
        url: `/api/media/${filename}`,
        mime: detected.mime,
        size: buffer.byteLength,
      };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Gagal menyimpan imej ke Neon PostgreSQL: ${formatSafeNeonError(err)}`,
      };
    }
  }

  const kv = resolveKvConfig();
  if (kv) {
    if (!kv.ok) {
      return { ok: false, status: 500, error: kv.error };
    }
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
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Gagal menyimpan imej ke storan Upstash Redis / KV: ${formatSafeKvError(err)}`,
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
          "Muat naik fail tidak tersedia pada pelayan read-only tanpa storan awan. Tetapkan DATABASE_URL (Neon PostgreSQL) atau aktifkan KV/Upstash.",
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

  const neonUrl = getNeonConnectionString();
  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const rows = await sql`
        SELECT data
        FROM cms_media
        WHERE filename = ${filename}
        LIMIT 1
      `;
      const row = rows[0] as { data?: unknown } | undefined;
      if (row) {
        const bytes = parseNeonBytea(row.data);
        if (bytes) {
          const detected = detectImageTypeFromBytes(bytes);
          if (detected) {
            return { bytes, mime: detected.mime };
          }
        }
      }
    } catch (err) {
      console.error("Neon media read fallback:", formatSafeNeonError(err));
      // Fall through to local file check.
    }
  }

  const kv = resolveKvConfig();
  if (kv && kv.ok) {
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
    } catch (err) {
      console.error("KV/Upstash media read fallback:", formatSafeKvError(err));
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
