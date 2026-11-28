import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

export const CMS_LIVE_DOC_KEY = "live";

type NeonSqlClient = NeonQueryFunction<false, false>;

const clientCache = new Map<string, NeonSqlClient>();
const schemaInitPromises = new Map<string, Promise<void>>();

export type NeonEnvSource =
  | "DATABASE_URL"
  | "NEON_DATABASE_URL"
  | "POSTGRES_URL";

export function getNeonConnectionInfo(): {
  url: string;
  source: NeonEnvSource;
} | null {
  const candidates: Array<{ source: NeonEnvSource; raw: string | undefined }> = [
    { source: "DATABASE_URL", raw: process.env.DATABASE_URL },
    { source: "NEON_DATABASE_URL", raw: process.env.NEON_DATABASE_URL },
    { source: "POSTGRES_URL", raw: process.env.POSTGRES_URL },
  ];
  for (const item of candidates) {
    const trimmed = (item.raw || "").trim();
    if (trimmed) {
      return { url: trimmed, source: item.source };
    }
  }
  return null;
}

export function getNeonConnectionString(): string | null {
  return getNeonConnectionInfo()?.url ?? null;
}

export function getNeonHost(raw: string): string | undefined {
  try {
    const protocolMatch = raw.match(/^(postgres|postgresql):\/\//i);
    if (!protocolMatch) return undefined;
    const normalized = new URL(`http://${raw.slice(protocolMatch[0].length)}`);
    return normalized.hostname || undefined;
  } catch {
    return undefined;
  }
}

export function validatePostgresConnectionString(raw: string): boolean {
  try {
    const protocolMatch = raw.match(/^(postgres|postgresql):\/\//i);
    if (!protocolMatch) return false;
    const normalized = new URL(`http://${raw.slice(protocolMatch[0].length)}`);
    return Boolean(
      normalized.username &&
        normalized.hostname &&
        normalized.hostname !== "-" &&
        normalized.pathname &&
        normalized.pathname !== "/"
    );
  } catch {
    return false;
  }
}

export function formatSafeNeonError(err: unknown): string {
  const fallback = "Unable to connect to Neon PostgreSQL database.";
  if (!(err instanceof Error)) return fallback;
  const sanitized = err.message
    .replace(/postgres(?:ql)?:\/\/[^\s)"']+/gi, "postgresql://[redacted]")
    .trim();
  return sanitized ? sanitized.slice(0, 220) : fallback;
}

export function getNeonClient(connectionString: string): NeonSqlClient {
  if (!validatePostgresConnectionString(connectionString)) {
    throw new Error(
      "Invalid Neon DATABASE_URL format. Use postgresql://user:pass@host/db."
    );
  }

  const cached = clientCache.get(connectionString);
  if (cached) return cached;

  if (clientCache.size >= 8) {
    clientCache.clear();
  }

  const sql = neon(connectionString, {
    fetchOptions: { cache: "no-store" },
  });
  clientCache.set(connectionString, sql);
  return sql;
}

async function bothCmsTablesExist(sql: NeonSqlClient): Promise<boolean> {
  const rows = await sql`
    SELECT
      to_regclass('public.cms_documents') AS doc_table,
      to_regclass('public.cms_media') AS media_table
  `;
  const row = rows[0] as { doc_table?: unknown; media_table?: unknown } | undefined;
  return Boolean(row?.doc_table && row?.media_table);
}

export async function ensureNeonSchema(connectionString: string): Promise<NeonSqlClient> {
  const sql = getNeonClient(connectionString);
  const existing = schemaInitPromises.get(connectionString);
  if (existing) {
    await existing;
    return sql;
  }

  const initPromise = (async () => {
    if (await bothCmsTablesExist(sql)) {
      return;
    }

    await sql.transaction((txn) => [
      txn`SELECT pg_advisory_xact_lock(72819403)`,
      txn`
        CREATE TABLE IF NOT EXISTS cms_documents (
          doc_key TEXT PRIMARY KEY,
          schema_version INTEGER NOT NULL DEFAULT 1,
          content JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT cms_documents_key_check CHECK (doc_key ~ '^[a-z0-9_-]{1,64}$' AND doc_key !~ E'[\\r\\n]'),
          CONSTRAINT cms_documents_content_is_object CHECK (jsonb_typeof(content) = 'object')
        )
      `,
      txn`
        CREATE TABLE IF NOT EXISTS cms_media (
          filename TEXT PRIMARY KEY,
          mime TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          data BYTEA NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT cms_media_filename_check CHECK (filename ~ '^[a-zA-Z0-9_-]{4,80}\\.(jpg|png|webp)$' AND filename !~ E'[\\r\\n]'),
          CONSTRAINT cms_media_mime_check CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
          CONSTRAINT cms_media_size_check CHECK (size_bytes > 0 AND size_bytes <= 2500000)
        )
      `,
    ]);
  })().catch((err) => {
    schemaInitPromises.delete(connectionString);
    throw err;
  });

  if (schemaInitPromises.size >= 8) {
    schemaInitPromises.clear();
  }
  schemaInitPromises.set(connectionString, initPromise);
  await initPromise;
  return sql;
}

export function parseNeonBytea(raw: unknown): Buffer | null {
  if (Buffer.isBuffer(raw)) return raw;
  if (raw instanceof Uint8Array) return Buffer.from(raw);
  if (typeof raw === "string") {
    if (raw.startsWith("\\x") || raw.startsWith("\\X")) {
      return Buffer.from(raw.slice(2), "hex");
    }
    return Buffer.from(raw, "binary");
  }
  return null;
}

export function parseNeonTimestamp(raw: unknown): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString();
  }
  if (typeof raw === "string" && raw.trim()) {
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? raw : parsed.toISOString();
  }
  return null;
}
