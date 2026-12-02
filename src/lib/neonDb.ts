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

export function getNeonEnvHygieneDiagnostics(): {
  activeSource: NeonEnvSource | null;
  sslRequired: boolean;
  pooledHost: boolean;
  duplicateEnvNames: string[];
} {
  const info = getNeonConnectionInfo();
  const redundantKeys = [
    "NEON_DATABASE_URL",
    "POSTGRES_URL",
    "POSTGRES_PRISMA_URL",
    "POSTGRES_URL_NON_POOLING",
    "DATABASE_URL_UNPOOLED",
    "PGPASSWORD",
  ];
  const duplicateEnvNames = redundantKeys.filter(
    (key) => key !== info?.source && Boolean((process.env[key] || "").trim())
  );
  const url = info?.url ?? "";
  const host = url ? getNeonHost(url) ?? "" : "";
  return {
    activeSource: info?.source ?? null,
    sslRequired: /sslmode=require/i.test(url) || host.endsWith(".neon.tech"),
    pooledHost: host.includes("-pooler."),
    duplicateEnvNames,
  };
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
    fetchOptions: {
      cache: "no-store",
    },
  });
  clientCache.set(connectionString, sql);
  return sql;
}

export async function pingNeon(timeoutMs = 4_000): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs?: number;
  host?: string;
  source?: NeonEnvSource;
  error?: string;
}> {
  const info = getNeonConnectionInfo();
  if (!info) {
    return { configured: false, connected: false };
  }
  const host = getNeonHost(info.url);
  if (!validatePostgresConnectionString(info.url)) {
    return {
      configured: true,
      connected: false,
      host,
      source: info.source,
      error: "Invalid DATABASE_URL format.",
    };
  }

  const startedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const sql = getNeonClient(info.url);
    await Promise.race([
      sql`SELECT 1 AS ok`,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Neon PostgreSQL query timed out after ${timeoutMs}ms`)),
          Math.max(500, timeoutMs)
        );
      }),
    ]);
    return {
      configured: true,
      connected: true,
      latencyMs: Date.now() - startedAt,
      host,
      source: info.source,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      latencyMs: Date.now() - startedAt,
      host,
      source: info.source,
      error: formatSafeNeonError(err),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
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
      to_regclass('public.shipping_rates') AS shipping_rates_table,
      to_regclass('public.catalog_categories') AS catalog_categories_table,
      to_regclass('public.orders') AS orders_table,
      to_regclass('public.order_items') AS order_items_table,
      to_regclass('public.payment_transactions') AS payment_transactions_table,
      to_regclass('public.admin_activity_logs') AS admin_activity_logs_table,
      to_regclass('public.discount_codes') AS discount_codes_table,
      to_regclass('public.inventory_movements') AS inventory_movements_table,
      to_regclass('public.customers') AS customers_table,
      to_regclass('public.customer_addresses') AS customer_addresses_table,
      to_regclass('public.customer_sessions') AS customer_sessions_table,
      to_regclass('public.customer_password_resets') AS customer_password_resets_table,
      to_regclass('public.customer_notes') AS customer_notes_table,
      to_regclass('public.admin_users') AS admin_users_table,
      to_regclass('public.revoked_admin_tokens') AS revoked_admin_tokens_table,
      to_regclass('public.email_deliveries') AS email_deliveries_table,
      to_regclass('public.easyparcel_settings') AS easyparcel_settings_table,
      to_regclass('public.easyparcel_shipments') AS easyparcel_shipments_table,
      to_regclass('public.easyparcel_oauth_tokens') AS easyparcel_oauth_tokens_table,
      to_regclass('public.store_settings') AS store_settings_table
  `;
  const row = rows[0] as Record<string, unknown> | undefined;
  return Boolean(
    row?.doc_table &&
      row?.media_table &&
      row?.products_table &&
      row?.variants_table &&
      row?.options_table &&
      row?.shipping_zones_table &&
      row?.shipping_rates_table &&
      row?.catalog_categories_table &&
      row?.orders_table &&
      row?.order_items_table &&
      row?.payment_transactions_table &&
      row?.admin_activity_logs_table &&
      row?.discount_codes_table &&
      row?.inventory_movements_table &&
      row?.customers_table &&
      row?.customer_addresses_table &&
      row?.customer_sessions_table &&
      row?.customer_password_resets_table &&
      row?.customer_notes_table &&
      row?.admin_users_table &&
      row?.revoked_admin_tokens_table &&
      row?.email_deliveries_table &&
      row?.easyparcel_settings_table &&
      row?.easyparcel_shipments_table &&
      row?.easyparcel_oauth_tokens_table &&
      row?.store_settings_table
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
          CONSTRAINT products_category_check CHECK (category_id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(category_id) <= 64),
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
      txn`
        CREATE TABLE IF NOT EXISTS catalog_categories (
          category_id TEXT PRIMARY KEY,
          parent_id TEXT NULL REFERENCES catalog_categories(category_id) ON DELETE CASCADE,
          name_ms TEXT NOT NULL,
          name_en TEXT NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT catalog_categories_id_check CHECK (category_id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(category_id) <= 64),
          CONSTRAINT catalog_categories_no_self_parent CHECK (parent_id IS NULL OR parent_id <> category_id)
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS catalog_categories_parent_sort_idx ON catalog_categories (parent_id, sort_order, created_at)`,
      txn`
        ALTER TABLE products
          ADD COLUMN IF NOT EXISTS subcategory_id TEXT NULL,
          ADD COLUMN IF NOT EXISTS new_arrival BOOLEAN NOT NULL DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS best_seller BOOLEAN NOT NULL DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS popularity_score INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ NULL
      `,
      txn`
        ALTER TABLE product_variants
          ADD COLUMN IF NOT EXISTS size_label TEXT NULL,
          ADD COLUMN IF NOT EXISTS color_label TEXT NULL,
          ADD COLUMN IF NOT EXISTS color_hex TEXT NULL
      `,
      txn`
        CREATE TABLE IF NOT EXISTS orders (
          order_number TEXT PRIMARY KEY,
          access_token TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending_payment',
          payment_status TEXT NOT NULL DEFAULT 'unpaid',
          payment_provider TEXT NOT NULL DEFAULT 'bayarcash',
          payment_channel INTEGER NULL,
          payment_intent_id TEXT NULL,
          payment_transaction_id TEXT NULL,
          payment_url TEXT NULL,
          currency TEXT NOT NULL DEFAULT 'MYR',
          subtotal_sen INTEGER NOT NULL,
          shipping_sen INTEGER NOT NULL,
          total_sen INTEGER NOT NULL,
          shipping_zone_id TEXT NULL,
          shipping_rate_id TEXT NULL,
          shipping_method_name TEXT NOT NULL DEFAULT '',
          customer_name TEXT NOT NULL,
          customer_email TEXT NOT NULL,
          customer_phone TEXT NOT NULL,
          shipping_address_line1 TEXT NOT NULL,
          shipping_address_line2 TEXT NOT NULL DEFAULT '',
          shipping_city TEXT NOT NULL,
          shipping_state TEXT NOT NULL,
          shipping_postcode TEXT NOT NULL,
          customer_notes TEXT NOT NULL DEFAULT '',
          stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
          paid_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT orders_number_check CHECK (order_number ~ '^[A-Z0-9-]{6,30}$'),
          CONSTRAINT orders_status_check CHECK (status IN ('pending_payment', 'paid', 'failed', 'cancelled', 'expired', 'processing', 'shipped', 'completed', 'refunded')),
          CONSTRAINT orders_payment_status_check CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'cancelled', 'abandoned', 'expired')),
          CONSTRAINT orders_channel_check CHECK (payment_channel IS NULL OR payment_channel IN (1, 5, 6)),
          CONSTRAINT orders_subtotal_check CHECK (subtotal_sen > 0 AND subtotal_sen <= 100000000),
          CONSTRAINT orders_shipping_check CHECK (shipping_sen >= 0 AND shipping_sen <= 10000000),
          CONSTRAINT orders_total_check CHECK (total_sen >= 0)
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC)`,
      txn`CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status, payment_status, created_at DESC)`,
      txn`CREATE INDEX IF NOT EXISTS orders_payment_intent_idx ON orders (payment_intent_id)`,
      txn`
        CREATE TABLE IF NOT EXISTS order_items (
          id BIGSERIAL PRIMARY KEY,
          order_number TEXT NOT NULL REFERENCES orders(order_number) ON DELETE CASCADE,
          product_id TEXT NOT NULL,
          slug TEXT NOT NULL,
          sku TEXT NOT NULL,
          variant_id TEXT NULL,
          variant_name_ms TEXT NULL,
          variant_name_en TEXT NULL,
          name_ms TEXT NOT NULL,
          name_en TEXT NOT NULL,
          unit_price_sen INTEGER NOT NULL,
          quantity INTEGER NOT NULL,
          line_total_sen INTEGER NOT NULL,
          custom_options JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT order_items_unit_price_check CHECK (unit_price_sen > 0 AND unit_price_sen <= 100000000),
          CONSTRAINT order_items_qty_check CHECK (quantity > 0 AND quantity <= 999),
          CONSTRAINT order_items_line_total_check CHECK (line_total_sen = unit_price_sen * quantity),
          CONSTRAINT order_items_custom_options_is_object CHECK (jsonb_typeof(custom_options) = 'object')
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS order_items_order_number_idx ON order_items (order_number)`,
      txn`
        CREATE TABLE IF NOT EXISTS payment_transactions (
          id BIGSERIAL PRIMARY KEY,
          order_number TEXT NOT NULL REFERENCES orders(order_number) ON DELETE CASCADE,
          provider TEXT NOT NULL DEFAULT 'bayarcash',
          transaction_id TEXT NOT NULL,
          payment_intent_id TEXT NULL,
          payment_channel INTEGER NULL,
          status_code INTEGER NOT NULL,
          status_description TEXT NOT NULL DEFAULT '',
          amount_sen INTEGER NOT NULL,
          verified_checksum BOOLEAN NOT NULL DEFAULT FALSE,
          verified_via_api BOOLEAN NOT NULL DEFAULT FALSE,
          raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT payment_tx_amount_check CHECK (amount_sen >= 0 AND amount_sen <= 100000000),
          CONSTRAINT payment_tx_raw_is_object CHECK (jsonb_typeof(raw_payload) = 'object'),
          CONSTRAINT payment_tx_unique_event UNIQUE (provider, transaction_id, status_code)
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS payment_transactions_order_idx ON payment_transactions (order_number, created_at DESC)`,
      txn`
        ALTER TABLE orders
          ADD COLUMN IF NOT EXISTS idempotency_key TEXT NULL,
          ADD COLUMN IF NOT EXISTS payment_expires_at TIMESTAMPTZ NULL
      `,
      txn`CREATE UNIQUE INDEX IF NOT EXISTS orders_idempotency_key_uidx ON orders (idempotency_key) WHERE idempotency_key IS NOT NULL`,
      txn`
        ALTER TABLE payment_transactions
          ADD COLUMN IF NOT EXISTS merchant_reference TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'MYR'
      `,
      txn`CREATE INDEX IF NOT EXISTS payment_transactions_status_created_idx ON payment_transactions (status_code, created_at DESC)`,
      txn`
        CREATE TABLE IF NOT EXISTS admin_activity_logs (
          id BIGSERIAL PRIMARY KEY,
          actor TEXT NOT NULL,
          action TEXT NOT NULL,
          target_type TEXT NOT NULL,
          target_id TEXT NULL,
          details JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT admin_activity_details_is_object CHECK (jsonb_typeof(details) = 'object')
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS admin_activity_logs_created_idx ON admin_activity_logs (created_at DESC)`,
      txn`
        ALTER TABLE orders
          ADD COLUMN IF NOT EXISTS discount_sen INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS coupon_code TEXT NULL,
          ADD COLUMN IF NOT EXISTS customer_id TEXT NULL,
          ADD COLUMN IF NOT EXISTS tracking_number TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS courier_name TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS estimated_delivery TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ NULL
      `,
      txn`CREATE INDEX IF NOT EXISTS orders_customer_id_idx ON orders (customer_id, created_at DESC) WHERE customer_id IS NOT NULL`,
      txn`CREATE INDEX IF NOT EXISTS orders_customer_email_lower_idx ON orders (LOWER(customer_email), created_at DESC)`,
      txn`
        CREATE TABLE IF NOT EXISTS discount_codes (
          code TEXT PRIMARY KEY,
          description_ms TEXT NOT NULL DEFAULT '',
          description_en TEXT NOT NULL DEFAULT '',
          discount_type TEXT NOT NULL,
          discount_value INTEGER NOT NULL,
          min_order_sen INTEGER NOT NULL DEFAULT 0,
          max_discount_sen INTEGER NULL,
          usage_limit INTEGER NULL,
          used_count INTEGER NOT NULL DEFAULT 0,
          starts_at TIMESTAMPTZ NULL,
          ends_at TIMESTAMPTZ NULL,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS discount_codes_active_idx ON discount_codes (active, created_at DESC)`,
      txn`
        CREATE TABLE IF NOT EXISTS inventory_movements (
          id BIGSERIAL PRIMARY KEY,
          product_id TEXT NOT NULL,
          variant_id TEXT NULL,
          sku TEXT NOT NULL,
          delta INTEGER NOT NULL,
          previous_stock INTEGER NOT NULL,
          new_stock INTEGER NOT NULL,
          reason TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          reference_id TEXT NULL,
          actor TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS inventory_movements_created_idx ON inventory_movements (created_at DESC)`,
      txn`CREATE INDEX IF NOT EXISTS inventory_movements_product_idx ON inventory_movements (product_id, created_at DESC)`,
      txn`
        CREATE TABLE IF NOT EXISTS customers (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          full_name TEXT NOT NULL,
          phone TEXT NOT NULL DEFAULT '',
          wishlist_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`CREATE UNIQUE INDEX IF NOT EXISTS customers_email_lower_uidx ON customers (LOWER(email))`,
      txn`
        CREATE TABLE IF NOT EXISTS customer_addresses (
          id TEXT PRIMARY KEY,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
          label TEXT NOT NULL DEFAULT 'Home',
          recipient_name TEXT NOT NULL,
          phone TEXT NOT NULL,
          address_line1 TEXT NOT NULL,
          address_line2 TEXT NOT NULL DEFAULT '',
          city TEXT NOT NULL,
          state TEXT NOT NULL,
          postcode TEXT NOT NULL,
          is_default BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS customer_addresses_customer_idx ON customer_addresses (customer_id, is_default DESC, created_at DESC)`,
      txn`
        CREATE TABLE IF NOT EXISTS customer_sessions (
          session_id TEXT PRIMARY KEY,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS customer_sessions_customer_idx ON customer_sessions (customer_id, expires_at DESC)`,
      txn`
        CREATE TABLE IF NOT EXISTS customer_password_resets (
          token_hash TEXT PRIMARY KEY,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL,
          used_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`
        CREATE TABLE IF NOT EXISTS customer_notes (
          customer_email TEXT PRIMARY KEY,
          note TEXT NOT NULL DEFAULT '',
          updated_by TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`
        CREATE TABLE IF NOT EXISTS admin_users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          display_name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          last_login_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`CREATE UNIQUE INDEX IF NOT EXISTS admin_users_username_lower_uidx ON admin_users (LOWER(username))`,
      txn`
        CREATE TABLE IF NOT EXISTS revoked_admin_tokens (
          jti TEXT PRIMARY KEY,
          expires_at TIMESTAMPTZ NOT NULL,
          revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS revoked_admin_tokens_exp_idx ON revoked_admin_tokens (expires_at)`,
      txn`
        CREATE TABLE IF NOT EXISTS email_deliveries (
          id BIGSERIAL PRIMARY KEY,
          idempotency_key TEXT NOT NULL UNIQUE,
          event_type TEXT NOT NULL,
          recipient_role TEXT NOT NULL,
          recipient_masked TEXT NOT NULL,
          reference_id TEXT NULL,
          status TEXT NOT NULL,
          provider_message_id TEXT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          error_summary TEXT NOT NULL DEFAULT '',
          last_attempt_at TIMESTAMPTZ NULL,
          sent_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS email_deliveries_created_idx ON email_deliveries (created_at DESC)`,
      txn`CREATE INDEX IF NOT EXISTS email_deliveries_status_idx ON email_deliveries (status, created_at DESC)`,
      txn`CREATE INDEX IF NOT EXISTS email_deliveries_event_idx ON email_deliveries (event_type, created_at DESC)`,
      txn`
        ALTER TABLE orders
          ADD COLUMN IF NOT EXISTS shipping_provider TEXT NOT NULL DEFAULT 'zone',
          ADD COLUMN IF NOT EXISTS easyparcel_service_id TEXT NULL,
          ADD COLUMN IF NOT EXISTS easyparcel_courier_id TEXT NULL,
          ADD COLUMN IF NOT EXISTS parcel_weight_kg NUMERIC(8,2) NULL,
          ADD COLUMN IF NOT EXISTS parcel_dimensions_cm JSONB NULL
      `,
      txn`
        CREATE TABLE IF NOT EXISTS easyparcel_settings (
          config_key TEXT PRIMARY KEY DEFAULT 'default',
          enabled BOOLEAN NOT NULL DEFAULT TRUE,
          auto_book_on_paid BOOLEAN NOT NULL DEFAULT TRUE,
          sender_name TEXT NOT NULL DEFAULT '',
          sender_company TEXT NOT NULL DEFAULT 'Bylianiesa',
          sender_phone TEXT NOT NULL DEFAULT '',
          sender_mobile TEXT NOT NULL DEFAULT '',
          sender_address_line1 TEXT NOT NULL DEFAULT '',
          sender_address_line2 TEXT NOT NULL DEFAULT '',
          sender_city TEXT NOT NULL DEFAULT '',
          sender_state TEXT NOT NULL DEFAULT 'SGR',
          sender_postcode TEXT NOT NULL DEFAULT '',
          default_unit_weight_kg NUMERIC(8,2) NOT NULL DEFAULT 0.25,
          min_parcel_weight_kg NUMERIC(8,2) NOT NULL DEFAULT 0.50,
          default_width_cm NUMERIC(8,2) NOT NULL DEFAULT 15.00,
          default_length_cm NUMERIC(8,2) NOT NULL DEFAULT 20.00,
          default_height_cm NUMERIC(8,2) NOT NULL DEFAULT 5.00,
          default_content_description TEXT NOT NULL DEFAULT 'Charms and DIY Accessories',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`
        CREATE TABLE IF NOT EXISTS easyparcel_shipments (
          id BIGSERIAL PRIMARY KEY,
          order_number TEXT NOT NULL UNIQUE REFERENCES orders(order_number) ON DELETE CASCADE,
          idempotency_key TEXT NOT NULL UNIQUE,
          easyparcel_env TEXT NOT NULL DEFAULT 'demo',
          easyparcel_order_no TEXT NULL,
          parcel_number TEXT NULL,
          awb_number TEXT NOT NULL DEFAULT '',
          awb_label_url TEXT NOT NULL DEFAULT '',
          tracking_url TEXT NOT NULL DEFAULT '',
          courier_id TEXT NOT NULL DEFAULT '',
          courier_name TEXT NOT NULL DEFAULT '',
          service_id TEXT NOT NULL DEFAULT '',
          service_name TEXT NOT NULL DEFAULT '',
          service_detail TEXT NOT NULL DEFAULT '',
          delivery_eta TEXT NOT NULL DEFAULT '',
          pickup_date TEXT NULL,
          pickup_info JSONB NOT NULL DEFAULT '{}'::jsonb,
          weight_kg NUMERIC(8,2) NOT NULL DEFAULT 0.50,
          width_cm NUMERIC(8,2) NOT NULL DEFAULT 15.00,
          length_cm NUMERIC(8,2) NOT NULL DEFAULT 20.00,
          height_cm NUMERIC(8,2) NOT NULL DEFAULT 5.00,
          shipment_price_sen INTEGER NOT NULL DEFAULT 0,
          shipment_status TEXT NOT NULL DEFAULT 'pending',
          easyparcel_order_status TEXT NOT NULL DEFAULT '',
          easyparcel_parcel_status TEXT NOT NULL DEFAULT '',
          tracking_events JSONB NOT NULL DEFAULT '[]'::jsonb,
          history JSONB NOT NULL DEFAULT '[]'::jsonb,
          booked_at TIMESTAMPTZ NULL,
          last_synced_at TIMESTAMPTZ NULL,
          retry_count INTEGER NOT NULL DEFAULT 0,
          last_error_code TEXT NULL,
          last_error_message TEXT NOT NULL DEFAULT '',
          last_attempt_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`CREATE INDEX IF NOT EXISTS easyparcel_shipments_status_idx ON easyparcel_shipments (shipment_status, created_at DESC)`,
      txn`CREATE INDEX IF NOT EXISTS easyparcel_shipments_awb_idx ON easyparcel_shipments (awb_number) WHERE awb_number <> ''`,
      txn`CREATE INDEX IF NOT EXISTS easyparcel_shipments_ep_order_idx ON easyparcel_shipments (easyparcel_order_no) WHERE easyparcel_order_no IS NOT NULL`,
      txn`
        ALTER TABLE products
          ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(8,3) NULL,
          ADD COLUMN IF NOT EXISTS length_cm NUMERIC(8,2) NULL,
          ADD COLUMN IF NOT EXISTS width_cm NUMERIC(8,2) NULL,
          ADD COLUMN IF NOT EXISTS height_cm NUMERIC(8,2) NULL
      `,
      txn`
        ALTER TABLE easyparcel_settings
          ADD COLUMN IF NOT EXISTS fulfilment_mode TEXT NOT NULL DEFAULT 'dropoff',
          ADD COLUMN IF NOT EXISTS origin_postcode TEXT NOT NULL DEFAULT '40200',
          ADD COLUMN IF NOT EXISTS origin_city TEXT NOT NULL DEFAULT 'Shah Alam',
          ADD COLUMN IF NOT EXISTS origin_state TEXT NOT NULL DEFAULT 'SGR',
          ADD COLUMN IF NOT EXISTS volumetric_divisor INTEGER NOT NULL DEFAULT 5000,
          ADD COLUMN IF NOT EXISTS preferred_dropoff_points JSONB NOT NULL DEFAULT '{}'::jsonb
      `,
      txn`
        ALTER TABLE orders
          ADD COLUMN IF NOT EXISTS shipping_fulfilment_mode TEXT NULL,
          ADD COLUMN IF NOT EXISTS shipping_origin_postcode TEXT NULL,
          ADD COLUMN IF NOT EXISTS easyparcel_quotation_ref TEXT NULL,
          ADD COLUMN IF NOT EXISTS easyparcel_quoted_at TIMESTAMPTZ NULL,
          ADD COLUMN IF NOT EXISTS easyparcel_quote_expires_at TIMESTAMPTZ NULL
      `,
      txn`
        ALTER TABLE easyparcel_shipments
          ADD COLUMN IF NOT EXISTS fulfilment_mode TEXT NOT NULL DEFAULT 'dropoff',
          ADD COLUMN IF NOT EXISTS quotation_ref TEXT NULL,
          ADD COLUMN IF NOT EXISTS dropoff_point_id TEXT NULL,
          ADD COLUMN IF NOT EXISTS dropoff_point_name TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS volumetric_weight_kg NUMERIC(8,2) NULL,
          ADD COLUMN IF NOT EXISTS chargeable_weight_kg NUMERIC(8,2) NULL
      `,
      txn`
        CREATE TABLE IF NOT EXISTS easyparcel_oauth_tokens (
          config_key TEXT PRIMARY KEY DEFAULT 'default',
          environment TEXT NOT NULL DEFAULT 'sandbox',
          client_id TEXT NOT NULL DEFAULT '',
          redirect_uri TEXT NOT NULL DEFAULT '',
          access_token_encrypted TEXT NOT NULL DEFAULT '',
          refresh_token_encrypted TEXT NOT NULL DEFAULT '',
          token_type TEXT NOT NULL DEFAULT 'Bearer',
          access_token_expires_at TIMESTAMPTZ,
          refresh_token_expires_at TIMESTAMPTZ,
          account_name TEXT NOT NULL DEFAULT '',
          account_type TEXT NOT NULL DEFAULT '',
          connected_by TEXT NOT NULL DEFAULT '',
          connected_at TIMESTAMPTZ,
          last_refreshed_at TIMESTAMPTZ,
          last_error TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `,
      txn`
        CREATE TABLE IF NOT EXISTS store_settings (
          config_key TEXT PRIMARY KEY DEFAULT 'default',
          store_name TEXT NOT NULL DEFAULT 'Bylianiesa',
          support_email TEXT NOT NULL DEFAULT '',
          whatsapp_support_url TEXT NOT NULL DEFAULT '',
          business_hours_ms TEXT NOT NULL DEFAULT 'Setiap hari, 10:00 pagi - 10:00 malam (MYT)',
          business_hours_en TEXT NOT NULL DEFAULT 'Daily, 10:00 AM - 10:00 PM (MYT)',
          maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
          maintenance_message_ms TEXT NOT NULL DEFAULT 'Laman web Bylianiesa sedang menjalani penyelenggaraan berjadual. Sila kembali sebentar lagi.',
          maintenance_message_en TEXT NOT NULL DEFAULT 'The Bylianiesa storefront is currently undergoing scheduled maintenance. Please check back shortly.',
          updated_by TEXT NOT NULL DEFAULT 'system',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT store_settings_key_check CHECK (config_key = 'default')
        )
      `,
      txn`ALTER TABLE customers ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'`,
      txn`ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1`,
      txn`CREATE INDEX IF NOT EXISTS customer_sessions_expires_idx ON customer_sessions (expires_at)`,
      txn`CREATE INDEX IF NOT EXISTS customer_password_resets_customer_idx ON customer_password_resets (customer_id, created_at DESC)`,
      txn`CREATE INDEX IF NOT EXISTS customer_password_resets_expires_idx ON customer_password_resets (expires_at)`,
      txn`CREATE INDEX IF NOT EXISTS orders_pending_expires_idx ON orders (payment_expires_at) WHERE payment_status IN ('unpaid', 'pending')`,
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
