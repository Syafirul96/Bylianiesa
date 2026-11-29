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

async function allRequiredTablesExist(sql: NeonSqlClient): Promise<boolean> {
  const rows = await sql`
    SELECT
      to_regclass('public.cms_documents') AS doc_table,
      to_regclass('public.cms_media') AS media_table,
      to_regclass('public.products') AS products_table,
      to_regclass('public.product_variants') AS variants_table,
      to_regclass('public.product_custom_options') AS options_table,
      to_regclass('public.shipping_zones') AS shipping_zones_table,
      to_regclass('public.shipping_rates') AS shipping_rates_table
  `;
  const row = rows[0] as
    | {
        doc_table?: unknown;
        media_table?: unknown;
        products_table?: unknown;
        variants_table?: unknown;
        options_table?: unknown;
        shipping_zones_table?: unknown;
        shipping_rates_table?: unknown;
      }
    | undefined;
  return Boolean(
    row?.doc_table &&
      row?.media_table &&
      row?.products_table &&
      row?.variants_table &&
      row?.options_table &&
      row?.shipping_zones_table &&
      row?.shipping_rates_table
  );
}

export async function ensureNeonSchema(connectionString: string): Promise<NeonSqlClient> {
  const sql = getNeonClient(connectionString);
  const existing = schemaInitPromises.get(connectionString);
  if (existing) {
    await existing;
    return sql;
  }

  const initPromise = (async () => {
    if (await allRequiredTablesExist(sql)) {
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
      txn`
        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL,
          sku TEXT NOT NULL,
          name_ms TEXT NOT NULL,
          name_en TEXT NOT NULL,
          description_ms TEXT NOT NULL,
          description_en TEXT NOT NULL,
          price_sen INTEGER NULL,
          compare_at_price_sen INTEGER NULL,
          stock_quantity INTEGER NOT NULL DEFAULT 0,
          low_stock_threshold INTEGER NOT NULL DEFAULT 5,
          purchase_mode TEXT NOT NULL DEFAULT 'live_only',
          status TEXT NOT NULL DEFAULT 'active',
          category_id TEXT NOT NULL,
          featured BOOLEAN NOT NULL DEFAULT FALSE,
          sort_order INTEGER NOT NULL DEFAULT 0,
          images JSONB NOT NULL DEFAULT '[]'::jsonb,
          editorial_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT products_id_check CHECK (id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
          CONSTRAINT products_slug_check CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(slug) <= 80),
          CONSTRAINT products_sku_check CHECK (sku ~ '^[A-Z0-9][A-Z0-9_-]{1,63}$'),
          CONSTRAINT products_price_sen_check CHECK (price_sen IS NULL OR (price_sen > 0 AND price_sen <= 100000000)),
          CONSTRAINT products_compare_price_check CHECK (
            compare_at_price_sen IS NULL
            OR (price_sen IS NOT NULL AND compare_at_price_sen > price_sen AND compare_at_price_sen <= 100000000)
          ),
          CONSTRAINT products_stock_check CHECK (stock_quantity >= 0 AND stock_quantity <= 1000000),
          CONSTRAINT products_low_stock_check CHECK (low_stock_threshold >= 0 AND low_stock_threshold <= 1000000),
          CONSTRAINT products_purchase_mode_check CHECK (purchase_mode IN ('direct_buy', 'live_only', 'both')),
          CONSTRAINT products_status_check CHECK (status IN ('active', 'draft', 'inactive')),
          CONSTRAINT products_category_check CHECK (category_id IN ('charms', 'keychain', 'diy-hardware', 'custom')),
          CONSTRAINT products_images_is_array CHECK (jsonb_typeof(images) = 'array'),
          CONSTRAINT products_editorial_meta_is_object CHECK (jsonb_typeof(editorial_meta) = 'object')
        )
      `,
      txn`CREATE UNIQUE INDEX IF NOT EXISTS products_slug_lower_uidx ON products (LOWER(slug))`,
      txn`CREATE UNIQUE INDEX IF NOT EXISTS products_sku_lower_uidx ON products (LOWER(sku))`,
      txn`CREATE INDEX IF NOT EXISTS products_status_sort_idx ON products (status, sort_order, created_at)`,
      txn`CREATE INDEX IF NOT EXISTS products_category_status_idx ON products (category_id, status)`,
      txn`CREATE INDEX IF NOT EXISTS products_purchase_mode_idx ON products (purchase_mode)`,
      txn`
        CREATE TABLE IF NOT EXISTS product_variants (
          variant_id TEXT PRIMARY KEY,
          product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
          variant_name_ms TEXT NOT NULL,
          variant_name_en TEXT NOT NULL,
          sku TEXT NOT NULL,
          price_adjustment_sen INTEGER NOT NULL DEFAULT 0,
          stock_quantity INTEGER NOT NULL DEFAULT 0,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT product_variants_id_check CHECK (variant_id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
          CONSTRAINT product_variants_sku_check CHECK (sku ~ '^[A-Z0-9][A-Z0-9_-]{1,63}$'),
          CONSTRAINT product_variants_adj_check CHECK (price_adjustment_sen >= -100000000 AND price_adjustment_sen <= 100000000),
          CONSTRAINT product_variants_stock_check CHECK (stock_quantity >= 0 AND stock_quantity <= 1000000)
        )
      `,
      txn`CREATE UNIQUE INDEX IF NOT EXISTS product_variants_sku_lower_uidx ON product_variants (LOWER(sku))`,
      txn`CREATE INDEX IF NOT EXISTS product_variants_product_sort_idx ON product_variants (product_id, sort_order)`,
      txn`
        CREATE TABLE IF NOT EXISTS product_custom_options (
          option_id TEXT PRIMARY KEY,
          product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
          option_type TEXT NOT NULL DEFAULT 'text',
          label_ms TEXT NOT NULL,
          label_en TEXT NOT NULL,
          placeholder_ms TEXT NOT NULL DEFAULT '',
          placeholder_en TEXT NOT NULL DEFAULT '',
          max_length INTEGER NOT NULL DEFAULT 60,
          required BOOLEAN NOT NULL DEFAULT FALSE,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT product_custom_options_id_check CHECK (option_id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
          CONSTRAINT product_custom_options_type_check CHECK (option_type IN ('custom_name', 'instructions', 'text')),
          CONSTRAINT product_custom_options_max_len_check CHECK (max_length >= 1 AND max_length <= 500)
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS product_custom_options_product_sort_idx ON product_custom_options (product_id, sort_order)`,
      txn`
        CREATE TABLE IF NOT EXISTS shipping_zones (
          zone_id TEXT PRIMARY KEY,
          zone_key TEXT NOT NULL DEFAULT 'custom',
          name_ms TEXT NOT NULL,
          name_en TEXT NOT NULL,
          states JSONB NOT NULL DEFAULT '[]'::jsonb,
          active BOOLEAN NOT NULL DEFAULT FALSE,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT shipping_zones_id_check CHECK (zone_id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
          CONSTRAINT shipping_zones_key_check CHECK (zone_key IN ('semenanjung', 'sabah_sarawak', 'custom')),
          CONSTRAINT shipping_zones_states_is_array CHECK (jsonb_typeof(states) = 'array')
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS shipping_zones_active_sort_idx ON shipping_zones (active, sort_order, created_at)`,
      txn`
        CREATE TABLE IF NOT EXISTS shipping_rates (
          rate_id TEXT PRIMARY KEY,
          zone_id TEXT NOT NULL REFERENCES shipping_zones(zone_id) ON DELETE CASCADE,
          name_ms TEXT NOT NULL,
          name_en TEXT NOT NULL,
          rate_sen INTEGER NOT NULL,
          free_shipping_threshold_sen INTEGER NULL,
          min_order_sen INTEGER NOT NULL DEFAULT 0,
          max_order_sen INTEGER NULL,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT shipping_rates_id_check CHECK (rate_id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
          CONSTRAINT shipping_rates_rate_sen_check CHECK (rate_sen >= 0 AND rate_sen <= 10000000),
          CONSTRAINT shipping_rates_free_thresh_check CHECK (
            free_shipping_threshold_sen IS NULL
            OR (free_shipping_threshold_sen > 0 AND free_shipping_threshold_sen <= 100000000)
          ),
          CONSTRAINT shipping_rates_min_order_check CHECK (min_order_sen >= 0 AND min_order_sen <= 100000000),
          CONSTRAINT shipping_rates_max_order_check CHECK (
            max_order_sen IS NULL
            OR (max_order_sen >= min_order_sen AND max_order_sen <= 100000000)
          )
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS shipping_rates_zone_sort_idx ON shipping_rates (zone_id, sort_order, min_order_sen)`,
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
