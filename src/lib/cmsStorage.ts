import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { buildDefaultCmsContent } from "@/data/defaultCms";
import type { ProductItem } from "@/data/products";
import type {
  CmsContent,
  CmsStorageBackend,
  CmsStorageStatus,
  StorageProviderHealth,
} from "@/lib/cmsTypes";
import { normalizeCmsContent } from "@/lib/cmsValidation";
import {
  CMS_LIVE_DOC_KEY,
  ensureNeonSchema,
  formatSafeNeonError,
  getNeonConnectionInfo,
  getNeonConnectionString,
  getNeonHost,
  parseNeonBytea,
  parseNeonTimestamp,
} from "@/lib/neonDb";
import {
  readProductsFromNeon,
  resetProductsInNeon,
  saveProductsToNeon,
} from "@/lib/productStorage";
import { invalidateCatalogCache } from "@/lib/catalogCache";
import { getServiceBreaker } from "@/lib/resilientClient";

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
  host: string;
  token: string;
}

type KvConfigResult =
  | { ok: true; pairs: KvPair[] }
  | { ok: false; error: string; source?: KvSourceName }
  | null;

function formatSafeKvError(err: unknown): string {
  const message =
    err instanceof Error ? err.message : "Upstash Redis / KV connection failed.";
  const sourceMatch = message.match(
    /\[((?:UPSTASH_REDIS_REST_\*|BYLIANIESA_KV_REST_API_\*|KV_REST_API_\*)(?:,\s*(?:UPSTASH_REDIS_REST_\*|BYLIANIESA_KV_REST_API_\*|KV_REST_API_\*))*)\]/
  );
  const sourceSuffix = sourceMatch ? ` [${sourceMatch[1]}]` : "";

  if (/timeout|aborted/i.test(message)) {
    return `Upstash Redis / KV connection timed out${sourceSuffix}.`;
  }
  if (/noperm|read-only|readonly/i.test(message)) {
    return `Upstash Redis / KV token is read-only (NOPERM)${sourceSuffix}. Use a full read-write token.`;
  }
  if (/401|403|unauthorized|wrongpass|invalid token/i.test(message)) {
    return `Upstash Redis / KV access token is invalid or rejected (401/403)${sourceSuffix}.`;
  }
  if (/enotfound|econnrefused|fetch failed|network/i.test(message)) {
    return `Upstash Redis / KV host could not be reached over the network${sourceSuffix}.`;
  }
  return message.replace(/https?:\/\/\S+/gi, "[url]").slice(0, 180);
}

function cleanEnvValue(raw: string | undefined, keyName: string): string {
  let value = (raw || "").trim();
  if (!value) return "";

  const keyPrefixRe = new RegExp(`^${keyName}\\s*=\\s*`, "i");
  if (keyPrefixRe.test(value)) {
    value = value.replace(keyPrefixRe, "").trim();
  }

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
): { pair: KvPair } | { error: string; source: KvSourceName } | null {
  const url = cleanKvUrl(rawUrl, urlKey);
  const token = cleanKvToken(rawToken, tokenKey);

  if (!url && !token) return null;
  if (!url || !token) {
    return {
      source,
      error: `Both Upstash Redis / KV URL and TOKEN are required [${source}].`,
    };
  }

  try {
    const parsed = new URL(url);
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
    if (parsed.protocol !== "https:" && !isLocalHttp) {
      return {
        source,
        error: `Upstash Redis / KV REST URL must use HTTPS [${source}].`,
      };
    }
    return { pair: { source, url, host: parsed.hostname, token } };
  } catch {
    return {
      source,
      error: `Invalid Upstash Redis / KV REST URL format [${source}].`,
    };
  }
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
  const errors: Array<{ error: string; source: KvSourceName }> = [];

  for (const candidate of candidates) {
    if (!candidate) continue;
    if ("error" in candidate) {
      errors.push({ error: candidate.error, source: candidate.source });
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
    return { ok: false, error: errors[0].error, source: errors[0].source };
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

async function kvCommandWithMeta(
  kv: { pairs: KvPair[] },
  command: string[]
): Promise<{ result: unknown; source: KvSourceName; host: string }> {
  const breaker = getServiceBreaker("upstash");
  if (!breaker.canRequest()) {
    throw new Error("Upstash circuit breaker is open; bypassing cache safely.");
  }

  const failedSources: KvSourceName[] = [];
  let lastError: unknown = null;

  for (const pair of kv.pairs) {
    try {
      const result = await kvCommandSingle(pair, command);
      breaker.recordSuccess();
      return { result, source: pair.source, host: pair.host };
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
    const fullMsg = `${withoutSingleTag} ${tag}`;
    breaker.recordFailure(fullMsg);
    throw new Error(fullMsg);
  }
  const fallbackMsg = `KV REST request failed [${failedSources.join(", ")}]`;
  breaker.recordFailure(fallbackMsg);
  throw new Error(fallbackMsg);
}

async function kvCommand(
  kv: { pairs: KvPair[] },
  command: string[]
): Promise<unknown> {
  const { result } = await kvCommandWithMeta(kv, command);
  return result;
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

function makeUnusedHealth(): StorageProviderHealth {
  return {
    configured: false,
    connected: false,
    writable: false,
    role: "unused",
    hasCustomData: false,
    updatedAt: null,
  };
}

async function probeNeonHealth(
  role: "primary" | "unused"
): Promise<StorageProviderHealth> {
  const neonInfo = getNeonConnectionInfo();
  if (!neonInfo) {
    return makeUnusedHealth();
  }

  const host = getNeonHost(neonInfo.url);
  const start = Date.now();
  try {
    const sql = await ensureNeonSchema(neonInfo.url);
    const rows = await sql`
      SELECT updated_at
      FROM cms_documents
      WHERE doc_key = ${CMS_LIVE_DOC_KEY}
      LIMIT 1
    `;
    const row = rows[0] as { updated_at?: unknown } | undefined;
    return {
      configured: true,
      connected: true,
      writable: true,
      role,
      source: neonInfo.source,
      host,
      latencyMs: Date.now() - start,
      hasCustomData: Boolean(row),
      updatedAt: row ? parseNeonTimestamp(row.updated_at) : null,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      writable: false,
      role,
      source: neonInfo.source,
      host,
      latencyMs: Date.now() - start,
      hasCustomData: false,
      updatedAt: null,
      error: formatSafeNeonError(err),
    };
  }
}

async function probeUpstashHealth(
  role: "primary" | "cache" | "unused"
): Promise<StorageProviderHealth> {
  const kv = resolveKvConfig();
  if (!kv) {
    return makeUnusedHealth();
  }

  if (!kv.ok) {
    return {
      configured: true,
      connected: false,
      writable: false,
      role,
      source: kv.source,
      hasCustomData: false,
      updatedAt: null,
      error: kv.error,
    };
  }

  const start = Date.now();
  try {
    const { result: raw, source, host } = await kvCommandWithMeta(kv, [
      "GET",
      KV_CONTENT_KEY,
    ]);
    let updatedAt: string | null = null;
    let hasCustomData = false;
    if (typeof raw === "string" && raw.trim()) {
      hasCustomData = true;
      try {
        const parsed = JSON.parse(raw) as { updatedAt?: unknown };
        updatedAt = typeof parsed.updatedAt === "string" ? parsed.updatedAt : null;
      } catch {
        // Malformed cached JSON still counts as present until synced.
      }
    }
    return {
      configured: true,
      connected: true,
      writable: true,
      role,
      source,
      host,
      latencyMs: Date.now() - start,
      hasCustomData,
      updatedAt,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      writable: false,
      role,
      source: kv.pairs[0]?.source,
      host: kv.pairs[0]?.host,
      latencyMs: Date.now() - start,
      hasCustomData: false,
      updatedAt: null,
      error: formatSafeKvError(err),
    };
  }
}

function buildCombinedStatus(
  neon: StorageProviderHealth,
  upstash: StorageProviderHealth
): CmsStorageStatus | null {
  if (neon.configured && upstash.configured) {
    const inSync =
      neon.connected &&
      upstash.connected &&
      neon.hasCustomData === upstash.hasCustomData &&
      neon.updatedAt === upstash.updatedAt;

    let connectionError: string | undefined;
    let syncWarning: string | undefined;

    if (!neon.connected && !upstash.connected) {
      connectionError = `Neon: ${neon.error ?? "Disconnected"} | Upstash: ${upstash.error ?? "Disconnected"}`;
    } else if (!neon.connected) {
      connectionError = neon.error;
    } else if (!upstash.connected) {
      syncWarning = upstash.error;
    }

    return {
      backend: "neon+kv",
      writable: neon.connected,
      updatedAt: neon.connected ? neon.updatedAt : upstash.updatedAt,
      hasCustomSavedData: neon.connected
        ? neon.hasCustomData
        : upstash.hasCustomData,
      ...(connectionError ? { connectionError } : {}),
      ...(syncWarning ? { syncWarning } : {}),
      inSync,
      neon,
      upstash,
    };
  }

  if (neon.configured) {
    return {
      backend: "neon",
      writable: neon.connected,
      updatedAt: neon.updatedAt,
      hasCustomSavedData: neon.hasCustomData,
      ...(neon.error ? { connectionError: neon.error } : {}),
      neon,
      upstash,
    };
  }

  if (upstash.configured) {
    return {
      backend: "kv",
      writable: upstash.connected,
      updatedAt: upstash.updatedAt,
      hasCustomSavedData: upstash.hasCustomData,
      ...(upstash.error ? { connectionError: upstash.error } : {}),
      neon,
      upstash,
    };
  }

  return null;
}

export async function getStorageStatus(): Promise<CmsStorageStatus> {
  const hasNeon = Boolean(getNeonConnectionInfo());
  const hasKv = Boolean(resolveKvConfig());

  if (hasNeon || hasKv) {
    const [neon, upstash] = await Promise.all([
      probeNeonHealth(hasNeon ? "primary" : "unused"),
      probeUpstashHealth(hasKv ? (hasNeon ? "cache" : "primary") : "unused"),
    ]);
    const combined = buildCombinedStatus(neon, upstash);
    if (combined) return combined;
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
    neon: makeUnusedHealth(),
    upstash: makeUnusedHealth(),
  };
}

async function readCmsFromNeon(
  neonUrl: string
): Promise<{ found: true; content: CmsContent } | { found: false }> {
  const sql = await ensureNeonSchema(neonUrl);
  const [rows, relationalProducts] = await Promise.all([
    sql`
      SELECT content, updated_at
      FROM cms_documents
      WHERE doc_key = ${CMS_LIVE_DOC_KEY}
      LIMIT 1
    `,
    readProductsFromNeon(neonUrl),
  ]);

  const row = rows[0] as { content?: unknown; updated_at?: unknown } | undefined;
  if (!row && !relationalProducts.found) {
    return { found: false };
  }

  let baseContent: CmsContent;
  if (row) {
    const parsed =
      typeof row.content === "string"
        ? (JSON.parse(row.content) as unknown)
        : row.content;
    const normalized = normalizeCmsContent(parsed);
    baseContent = normalized.ok
      ? {
          ...normalized.data,
          updatedAt: normalized.data.updatedAt ?? parseNeonTimestamp(row.updated_at),
        }
      : buildDefaultCmsContent();
  } else {
    baseContent = buildDefaultCmsContent();
  }

  // Relational PostgreSQL product tables are authoritative when populated.
  if (relationalProducts.found) {
    baseContent = {
      ...baseContent,
      products: relationalProducts.products,
    };
  }

  return { found: true, content: baseContent };
}

async function readCmsFromKv(
  kv: { pairs: KvPair[] }
): Promise<{ found: true; content: CmsContent } | { found: false }> {
  const raw = await kvCommand(kv, ["GET", KV_CONTENT_KEY]);
  if (typeof raw === "string" && raw.trim()) {
    const parsed = JSON.parse(raw) as unknown;
    const normalized = normalizeCmsContent(parsed);
    if (normalized.ok) {
      return { found: true, content: normalized.data };
    }
  }
  return { found: false };
}

export async function getCmsContent(options?: {
  preferPrimary?: boolean;
}): Promise<CmsContent> {
  const neonUrl = getNeonConnectionString();
  const kv = resolveKvConfig();
  const kvReady = kv && kv.ok ? kv : null;

  // Dual cloud mode (Neon primary + Upstash fast cache):
  // Storefront reads check Upstash first for speed, falling back to Neon + backfilling cache on miss.
  // Admin reads (preferPrimary) read directly from Neon first so edits always start from authoritative DB state.
  if (neonUrl && kvReady && !options?.preferPrimary) {
    try {
      const cached = await readCmsFromKv(kvReady);
      if (cached.found) {
        return cached.content;
      }
    } catch (err) {
      console.error("Upstash cache read fallback to Neon:", formatSafeKvError(err));
    }
  }

  if (neonUrl) {
    try {
      const neonRes = await readCmsFromNeon(neonUrl);
      if (neonRes.found) {
        if (kvReady && !options?.preferPrimary) {
          await kvCommand(kvReady, [
            "SET",
            KV_CONTENT_KEY,
            JSON.stringify(neonRes.content),
          ]).catch((err) => {
            console.error("Upstash cache backfill skipped:", formatSafeKvError(err));
          });
        }
        return neonRes.content;
      }
      return buildDefaultCmsContent();
    } catch (err) {
      console.error("Neon CMS read fallback:", formatSafeNeonError(err));
      // Fall back to Upstash cache or local file if Neon is temporarily unreachable.
    }
  }

  if (kvReady) {
    try {
      const kvRes = await readCmsFromKv(kvReady);
      if (kvRes.found) {
        return kvRes.content;
      }
    } catch (err) {
      console.error("KV/Upstash CMS read fallback:", formatSafeKvError(err));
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
): Promise<
  | {
      ok: true;
      content: CmsContent;
      storage: CmsStorageStatus;
    }
  | {
      ok: false;
      status: number;
      error: string;
    }
> {
  const normalized = normalizeCmsContent(input);
  if (!normalized.ok) {
    return { ok: false, status: 400, error: normalized.error };
  }

  const contentToSave: CmsContent = {
    ...normalized.data,
    updatedAt: new Date().toISOString(),
  };

  const neonInfo = getNeonConnectionInfo();
  const kv = resolveKvConfig();

  if (neonInfo) {
    const neonStart = Date.now();
    const payloadJson = JSON.stringify(contentToSave);

    try {
      const sql = await ensureNeonSchema(neonInfo.url);
      await saveProductsToNeon(sql, contentToSave.products, contentToSave.updatedAt ?? new Date().toISOString());
      await invalidateCatalogCache();
      await sql`
        INSERT INTO cms_documents (doc_key, schema_version, content, updated_at)
        VALUES (${CMS_LIVE_DOC_KEY}, ${contentToSave.version}, ${payloadJson}::jsonb, ${contentToSave.updatedAt}::timestamptz)
        ON CONFLICT (doc_key) DO UPDATE SET
          schema_version = EXCLUDED.schema_version,
          content = EXCLUDED.content,
          updated_at = EXCLUDED.updated_at
      `;
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Failed to save to Neon PostgreSQL: ${formatSafeNeonError(err)}`,
      };
    }

    const neonHealth: StorageProviderHealth = {
      configured: true,
      connected: true,
      writable: true,
      role: "primary",
      source: neonInfo.source,
      host: getNeonHost(neonInfo.url),
      latencyMs: Date.now() - neonStart,
      hasCustomData: true,
      updatedAt: contentToSave.updatedAt,
    };

    if (!kv) {
      return {
        ok: true,
        content: contentToSave,
        storage: buildCombinedStatus(neonHealth, makeUnusedHealth())!,
      };
    }

    if (!kv.ok) {
      const upstashHealth: StorageProviderHealth = {
        configured: true,
        connected: false,
        writable: false,
        role: "cache",
        source: kv.source,
        hasCustomData: false,
        updatedAt: null,
        error: kv.error,
      };
      return {
        ok: true,
        content: contentToSave,
        storage: buildCombinedStatus(neonHealth, upstashHealth)!,
      };
    }

    const kvStart = Date.now();
    try {
      const { source, host } = await kvCommandWithMeta(kv, [
        "SET",
        KV_CONTENT_KEY,
        payloadJson,
      ]);
      const upstashHealth: StorageProviderHealth = {
        configured: true,
        connected: true,
        writable: true,
        role: "cache",
        source,
        host,
        latencyMs: Date.now() - kvStart,
        hasCustomData: true,
        updatedAt: contentToSave.updatedAt,
      };
      return {
        ok: true,
        content: contentToSave,
        storage: buildCombinedStatus(neonHealth, upstashHealth)!,
      };
    } catch (err) {
      const upstashHealth: StorageProviderHealth = {
        configured: true,
        connected: false,
        writable: false,
        role: "cache",
        source: kv.pairs[0]?.source,
        host: kv.pairs[0]?.host,
        latencyMs: Date.now() - kvStart,
        hasCustomData: false,
        updatedAt: null,
        error: formatSafeKvError(err),
      };
      return {
        ok: true,
        content: contentToSave,
        storage: buildCombinedStatus(neonHealth, upstashHealth)!,
      };
    }
  }

  if (kv) {
    if (!kv.ok) {
      return { ok: false, status: 500, error: kv.error };
    }
    const kvStart = Date.now();
    try {
      const { source, host } = await kvCommandWithMeta(kv, [
        "SET",
        KV_CONTENT_KEY,
        JSON.stringify(contentToSave),
      ]);
      const upstashHealth: StorageProviderHealth = {
        configured: true,
        connected: true,
        writable: true,
        role: "primary",
        source,
        host,
        latencyMs: Date.now() - kvStart,
        hasCustomData: true,
        updatedAt: contentToSave.updatedAt,
      };
      return {
        ok: true,
        content: contentToSave,
        storage: buildCombinedStatus(makeUnusedHealth(), upstashHealth)!,
      };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Failed to save to Upstash Redis / KV: ${formatSafeKvError(err)}`,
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
        neon: makeUnusedHealth(),
        upstash: makeUnusedHealth(),
      },
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      return {
        ok: false,
        status: 503,
        error:
          "Server filesystem is read-only. Configure DATABASE_URL (Neon PostgreSQL) and/or UPSTASH_REDIS_REST_* credentials, or export JSON to commit to the repository.",
      };
    }
    return {
      ok: false,
      status: 500,
      error: "Failed to write CMS data to local file.",
    };
  }
}

export async function resetCmsContent(): Promise<
  | {
      ok: true;
      content: CmsContent;
      storage: CmsStorageStatus;
    }
  | {
      ok: false;
      status: number;
      error: string;
    }
> {
  const defaults = buildDefaultCmsContent();
  const neonInfo = getNeonConnectionInfo();
  const kv = resolveKvConfig();

  if (neonInfo) {
    const neonStart = Date.now();
    try {
      const sql = await ensureNeonSchema(neonInfo.url);
      await sql`
        DELETE FROM cms_documents
        WHERE doc_key = ${CMS_LIVE_DOC_KEY}
      `;
      await resetProductsInNeon(neonInfo.url);
      await invalidateCatalogCache();
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Failed to reset custom data in Neon PostgreSQL: ${formatSafeNeonError(err)}`,
      };
    }

    const neonHealth: StorageProviderHealth = {
      configured: true,
      connected: true,
      writable: true,
      role: "primary",
      source: neonInfo.source,
      host: getNeonHost(neonInfo.url),
      latencyMs: Date.now() - neonStart,
      hasCustomData: false,
      updatedAt: null,
    };

    if (!kv) {
      return {
        ok: true,
        content: defaults,
        storage: buildCombinedStatus(neonHealth, makeUnusedHealth())!,
      };
    }

    if (!kv.ok) {
      const upstashHealth: StorageProviderHealth = {
        configured: true,
        connected: false,
        writable: false,
        role: "cache",
        source: kv.source,
        hasCustomData: false,
        updatedAt: null,
        error: kv.error,
      };
      return {
        ok: true,
        content: defaults,
        storage: buildCombinedStatus(neonHealth, upstashHealth)!,
      };
    }

    const kvStart = Date.now();
    try {
      const { source, host } = await kvCommandWithMeta(kv, ["DEL", KV_CONTENT_KEY]);
      const upstashHealth: StorageProviderHealth = {
        configured: true,
        connected: true,
        writable: true,
        role: "cache",
        source,
        host,
        latencyMs: Date.now() - kvStart,
        hasCustomData: false,
        updatedAt: null,
      };
      return {
        ok: true,
        content: defaults,
        storage: buildCombinedStatus(neonHealth, upstashHealth)!,
      };
    } catch (err) {
      const upstashHealth: StorageProviderHealth = {
        configured: true,
        connected: false,
        writable: false,
        role: "cache",
        source: kv.pairs[0]?.source,
        host: kv.pairs[0]?.host,
        latencyMs: Date.now() - kvStart,
        hasCustomData: false,
        updatedAt: null,
        error: formatSafeKvError(err),
      };
      return {
        ok: true,
        content: defaults,
        storage: buildCombinedStatus(neonHealth, upstashHealth)!,
      };
    }
  }

  if (kv) {
    if (!kv.ok) {
      return { ok: false, status: 500, error: kv.error };
    }
    const kvStart = Date.now();
    try {
      const { source, host } = await kvCommandWithMeta(kv, ["DEL", KV_CONTENT_KEY]);
      const upstashHealth: StorageProviderHealth = {
        configured: true,
        connected: true,
        writable: true,
        role: "primary",
        source,
        host,
        latencyMs: Date.now() - kvStart,
        hasCustomData: false,
        updatedAt: null,
      };
      return {
        ok: true,
        content: defaults,
        storage: buildCombinedStatus(makeUnusedHealth(), upstashHealth)!,
      };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: `Failed to reset custom data in Upstash Redis / KV: ${formatSafeKvError(err)}`,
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
          error: "Server filesystem is read-only.",
        };
      }
      return {
        ok: false,
        status: 500,
        error: "Failed to remove local CMS configuration file.",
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
      neon: makeUnusedHealth(),
      upstash: makeUnusedHealth(),
    },
  };
}

export async function syncNeonToUpstash(): Promise<
  | { ok: true; message: string; storage: CmsStorageStatus }
  | { ok: false; status: number; error: string; storage: CmsStorageStatus }
> {
  const neonUrl = getNeonConnectionString();
  const kv = resolveKvConfig();

  if (!neonUrl) {
    return {
      ok: false,
      status: 400,
      error: "Neon PostgreSQL is not configured (DATABASE_URL missing).",
      storage: await getStorageStatus(),
    };
  }
  if (!kv || !kv.ok) {
    return {
      ok: false,
      status: 400,
      error: kv && !kv.ok ? kv.error : "Upstash Redis is not configured.",
      storage: await getStorageStatus(),
    };
  }

  try {
    const neonRes = await readCmsFromNeon(neonUrl);
    if (neonRes.found) {
      await kvCommand(kv, ["SET", KV_CONTENT_KEY, JSON.stringify(neonRes.content)]);
      const storage = await getStorageStatus();
      return {
        ok: true,
        message: "Synced live CMS document from Neon PostgreSQL to Upstash Redis.",
        storage,
      };
    }

    await kvCommand(kv, ["DEL", KV_CONTENT_KEY]);
    const storage = await getStorageStatus();
    return {
      ok: true,
      message:
        "Neon PostgreSQL is using default storefront content. Cleared stale Upstash Redis key to match.",
      storage,
    };
  } catch (err) {
    const storage = await getStorageStatus();
    return {
      ok: false,
      status: 500,
      error: `Neon-to-Upstash sync failed: ${
        err instanceof Error
          ? err.message.replace(/postgres(?:ql)?:\/\/[^\s)"']+/gi, "postgresql://[redacted]").replace(/https?:\/\/\S+/gi, "[url]")
          : "Unknown error"
      }`,
      storage,
    };
  }
}

export async function purgeUpstashCache(): Promise<
  | { ok: true; message: string; storage: CmsStorageStatus }
  | { ok: false; status: number; error: string; storage: CmsStorageStatus }
> {
  const kv = resolveKvConfig();
  if (!kv || !kv.ok) {
    return {
      ok: false,
      status: 400,
      error: kv && !kv.ok ? kv.error : "Upstash Redis is not configured.",
      storage: await getStorageStatus(),
    };
  }

  try {
    await kvCommand(kv, ["DEL", KV_CONTENT_KEY]);
    const storage = await getStorageStatus();
    return {
      ok: true,
      message:
        "Cleared Upstash Redis content cache. The next storefront visit will reload from Neon PostgreSQL.",
      storage,
    };
  } catch (err) {
    const storage = await getStorageStatus();
    return {
      ok: false,
      status: 500,
      error: `Failed to clear Upstash Redis cache: ${formatSafeKvError(err)}`,
      storage,
    };
  }
}

export async function initNeonTablesAction(): Promise<
  | { ok: true; message: string; storage: CmsStorageStatus }
  | { ok: false; status: number; error: string; storage: CmsStorageStatus }
> {
  const neonUrl = getNeonConnectionString();
  if (!neonUrl) {
    return {
      ok: false,
      status: 400,
      error: "Neon PostgreSQL is not configured (DATABASE_URL missing).",
      storage: await getStorageStatus(),
    };
  }

  try {
    await ensureNeonSchema(neonUrl);
    const storage = await getStorageStatus();
    return {
      ok: true,
      message:
        "Verified Neon PostgreSQL tables (cms_documents, cms_media, products, product_variants, product_custom_options, shipping_zones, shipping_rates).",
      storage,
    };
  } catch (err) {
    const storage = await getStorageStatus();
    return {
      ok: false,
      status: 500,
      error: `Neon schema verification failed: ${formatSafeNeonError(err)}`,
      storage,
    };
  }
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
      error: "Image size must be between 1 byte and 2.5 MB.",
    };
  }

  const detected = detectImageTypeFromBytes(bytes);
  if (!detected) {
    return {
      ok: false,
      status: 400,
      error: "Unsupported image format. Upload JPG, PNG, or WebP only.",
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
  const kv = resolveKvConfig();

  if (neonUrl) {
    try {
      const sql = await ensureNeonSchema(neonUrl);
      const buffer = Buffer.from(bytes);
      await sql`
        INSERT INTO cms_media (filename, mime, size_bytes, data)
        VALUES (${filename}, ${detected.mime}, ${buffer.byteLength}, ${buffer})
      `;

      // Mirror uploaded media into Upstash Redis cache when both backends are configured.
      if (kv && kv.ok) {
        const cachePayload = JSON.stringify({
          mime: detected.mime,
          b64: buffer.toString("base64"),
        });
        await kvCommand(kv, [
          "SET",
          `${KV_MEDIA_PREFIX}${filename}`,
          cachePayload,
        ]).catch((err) => {
          console.error("Upstash media mirror skipped:", formatSafeKvError(err));
        });
      }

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
        error: `Failed to store image in Neon PostgreSQL: ${formatSafeNeonError(err)}`,
      };
    }
  }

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
        error: `Failed to store image in Upstash Redis / KV: ${formatSafeKvError(err)}`,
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
          "File uploads are unavailable on a read-only server without cloud storage. Configure DATABASE_URL (Neon PostgreSQL) or Upstash Redis.",
      };
    }
    return {
      ok: false,
      status: 500,
      error: "Failed to store uploaded image.",
    };
  }
}

export async function readUploadedMedia(
  filename: string
): Promise<{ bytes: Buffer; mime: string } | null> {
  if (!SAFE_MEDIA_NAME_RE.test(filename)) return null;

  const neonUrl = getNeonConnectionString();
  const kv = resolveKvConfig();
  const kvReady = kv && kv.ok ? kv : null;

  // Fast path: check Upstash Redis cache first when configured.
  if (kvReady) {
    try {
      const raw = await kvCommand(kvReady, [
        "GET",
        `${KV_MEDIA_PREFIX}${filename}`,
      ]);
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
      console.error("KV/Upstash media cache fallback:", formatSafeKvError(err));
    }
  }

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
            if (kvReady) {
              const cachePayload = JSON.stringify({
                mime: detected.mime,
                b64: bytes.toString("base64"),
              });
              await kvCommand(kvReady, [
                "SET",
                `${KV_MEDIA_PREFIX}${filename}`,
                cachePayload,
              ]).catch(() => {
                // Non-fatal cache backfill error.
              });
            }
            return { bytes, mime: detected.mime };
          }
        }
      }
    } catch (err) {
      console.error("Neon media read fallback:", formatSafeNeonError(err));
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

export async function getCatalogProducts(options?: {
  includeInactive?: boolean;
  preferPrimary?: boolean;
}): Promise<ProductItem[]> {
  const cms = await getCmsContent({ preferPrimary: options?.preferPrimary });
  if (options?.includeInactive) {
    return cms.products;
  }
  return cms.products.filter((item) => item.status === "active" && !item.archivedAt);
}

export async function getActiveProductBySlug(
  slug: string,
  options?: { preferPrimary?: boolean }
): Promise<ProductItem | null> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;
  const products = await getCatalogProducts({
    includeInactive: false,
    preferPrimary: options?.preferPrimary,
  });
  return (
    products.find(
      (item) =>
        item.slug.toLowerCase() === normalized ||
        item.id.toLowerCase() === normalized
    ) ?? null
  );
}
