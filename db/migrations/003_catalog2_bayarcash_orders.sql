-- Bylianiesa Migration 003: Catalog 2.0 (Categories, Subcategories, Badges, Variant Size/Color, Archiving)
-- and Bayarcash Orders & Verified Payment Transaction Ledger.
-- Safe additive migration: preserves all existing product IDs, CMS documents, media, and shipping data.

-- 1. Admin-managed Categories & Subcategories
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
);

CREATE INDEX IF NOT EXISTS catalog_categories_parent_sort_idx
  ON catalog_categories (parent_id, sort_order, created_at);

-- Seed the 4 existing built-in storefront categories idempotently
INSERT INTO catalog_categories (category_id, parent_id, name_ms, name_en, sort_order, active)
VALUES
  ('charms', NULL, 'Charm & Pek Borong', 'Charms & Bulk Packs', 0, TRUE),
  ('keychain', NULL, 'Keychain', 'Keychains', 1, TRUE),
  ('diy-hardware', NULL, 'Alat & Komponen DIY', 'DIY Hardware & Beads', 2, TRUE),
  ('custom', NULL, 'Tempahan Custom', 'Custom Orders', 3, TRUE)
ON CONFLICT (category_id) DO NOTHING;

-- 2. Extend existing products table with Catalog 2.0 fields (non-destructive)
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS subcategory_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS new_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS best_seller BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS popularity_score INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ NULL;

ALTER TABLE products DROP CONSTRAINT IF EXISTS products_category_check;
ALTER TABLE products
  ADD CONSTRAINT products_category_check
  CHECK (category_id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(category_id) <= 64);

ALTER TABLE products DROP CONSTRAINT IF EXISTS products_subcategory_check;
ALTER TABLE products
  ADD CONSTRAINT products_subcategory_check
  CHECK (subcategory_id IS NULL OR (subcategory_id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(subcategory_id) <= 64));

ALTER TABLE products DROP CONSTRAINT IF EXISTS products_popularity_check;
ALTER TABLE products
  ADD CONSTRAINT products_popularity_check
  CHECK (popularity_score >= 0 AND popularity_score <= 100000000);

CREATE INDEX IF NOT EXISTS products_subcategory_status_idx ON products (subcategory_id, status);
CREATE INDEX IF NOT EXISTS products_badges_idx ON products (status, best_seller, new_arrival, popularity_score DESC);

-- 3. Extend existing product_variants table with optional size & colour attributes
ALTER TABLE product_variants
  ADD COLUMN IF NOT EXISTS size_label TEXT NULL,
  ADD COLUMN IF NOT EXISTS color_label TEXT NULL,
  ADD COLUMN IF NOT EXISTS color_hex TEXT NULL;

ALTER TABLE product_variants DROP CONSTRAINT IF EXISTS product_variants_color_hex_check;
ALTER TABLE product_variants
  ADD CONSTRAINT product_variants_color_hex_check
  CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-Fa-f]{6}$');

-- 4. Orders table (Bayarcash checkout & order lifecycle)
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
  CONSTRAINT orders_status_check CHECK (status IN ('pending_payment', 'paid', 'failed', 'cancelled', 'processing', 'shipped', 'completed', 'refunded')),
  CONSTRAINT orders_payment_status_check CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'cancelled', 'abandoned')),
  CONSTRAINT orders_channel_check CHECK (payment_channel IS NULL OR payment_channel IN (1, 5, 6)),
  CONSTRAINT orders_subtotal_check CHECK (subtotal_sen > 0 AND subtotal_sen <= 100000000),
  CONSTRAINT orders_shipping_check CHECK (shipping_sen >= 0 AND shipping_sen <= 10000000),
  CONSTRAINT orders_total_check CHECK (total_sen = subtotal_sen + shipping_sen)
);

CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status, payment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_payment_intent_idx ON orders (payment_intent_id);

-- 5. Order line items snapshot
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
);

CREATE INDEX IF NOT EXISTS order_items_order_number_idx ON order_items (order_number);

-- 6. Verified Bayarcash Payment Transactions Ledger (idempotent audit log)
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
);

CREATE INDEX IF NOT EXISTS payment_transactions_order_idx ON payment_transactions (order_number, created_at DESC);
