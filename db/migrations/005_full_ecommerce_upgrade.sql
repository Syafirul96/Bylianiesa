-- Bylianiesa Migration 005: Full Ecommerce Upgrade (Coupons, Tracking, Inventory Movements,
-- Customer Accounts, Customer Notes, Admin RBAC Users, and Session Revocation).
-- Strictly additive migration: preserves all existing products, categories, shipping, orders, media, and CMS data.

-- 1. Sync prior constraints safely (matches Migrations 003 & 004 on fresh or upgraded DBs)
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_category_check;
ALTER TABLE products
  ADD CONSTRAINT products_category_check
  CHECK (category_id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(category_id) <= 64);

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending_payment', 'paid', 'failed', 'cancelled', 'expired', 'processing', 'shipped', 'completed', 'refunded'));

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'cancelled', 'abandoned', 'expired'));

-- 2. Extend orders with coupons, customer link, and shipping fulfillment tracking
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS discount_sen INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coupon_code TEXT NULL,
  ADD COLUMN IF NOT EXISTS customer_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS tracking_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS courier_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS estimated_delivery TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ NULL;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_total_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_total_check
  CHECK (
    discount_sen >= 0
    AND discount_sen <= subtotal_sen
    AND total_sen = (subtotal_sen - discount_sen) + shipping_sen
  );

CREATE INDEX IF NOT EXISTS orders_customer_id_idx
  ON orders (customer_id, created_at DESC)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_customer_email_lower_idx
  ON orders (LOWER(customer_email), created_at DESC);

-- 3. Server-verified Discount Codes / Coupons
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT discount_codes_code_check CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
  CONSTRAINT discount_codes_type_check CHECK (discount_type IN ('percentage', 'fixed_sen')),
  CONSTRAINT discount_codes_value_check CHECK (
    (discount_type = 'percentage' AND discount_value >= 1 AND discount_value <= 90)
    OR (discount_type = 'fixed_sen' AND discount_value >= 1 AND discount_value <= 10000000)
  ),
  CONSTRAINT discount_codes_min_order_check CHECK (min_order_sen >= 0 AND min_order_sen <= 100000000),
  CONSTRAINT discount_codes_max_discount_check CHECK (max_discount_sen IS NULL OR (max_discount_sen > 0 AND max_discount_sen <= 100000000)),
  CONSTRAINT discount_codes_usage_limit_check CHECK (usage_limit IS NULL OR usage_limit >= 1),
  CONSTRAINT discount_codes_used_count_check CHECK (used_count >= 0)
);

CREATE INDEX IF NOT EXISTS discount_codes_active_idx ON discount_codes (active, created_at DESC);

-- 4. Transactional Inventory Stock Movement Ledger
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT inventory_movements_stock_check CHECK (previous_stock >= 0 AND new_stock >= 0),
  CONSTRAINT inventory_movements_reason_check CHECK (
    reason IN ('order_paid', 'admin_adjustment', 'restock', 'damage', 'return_restock', 'catalog_sync')
  )
);

CREATE INDEX IF NOT EXISTS inventory_movements_created_idx ON inventory_movements (created_at DESC);
CREATE INDEX IF NOT EXISTS inventory_movements_product_idx ON inventory_movements (product_id, created_at DESC);

-- 5. Customer Accounts, Addresses, Sessions, Password Resets, and Admin Notes
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  wishlist_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT customers_id_check CHECK (id ~ '^[a-z0-9][a-z0-9_-]{3,63}$'),
  CONSTRAINT customers_wishlist_is_array CHECK (jsonb_typeof(wishlist_ids) = 'array')
);

CREATE UNIQUE INDEX IF NOT EXISTS customers_email_lower_uidx ON customers (LOWER(email));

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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT customer_addresses_id_check CHECK (id ~ '^[a-z0-9][a-z0-9_-]{3,63}$')
);

CREATE INDEX IF NOT EXISTS customer_addresses_customer_idx ON customer_addresses (customer_id, is_default DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS customer_sessions (
  session_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS customer_sessions_customer_idx ON customer_sessions (customer_id, expires_at DESC);

CREATE TABLE IF NOT EXISTS customer_password_resets (
  token_hash TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_notes (
  customer_email TEXT PRIMARY KEY,
  note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Admin Users (RBAC) & Revoked Admin Sessions
CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT admin_users_id_check CHECK (id ~ '^[a-z0-9][a-z0-9_-]{3,63}$'),
  CONSTRAINT admin_users_username_check CHECK (username ~ '^[a-zA-Z0-9._-]{3,64}$'),
  CONSTRAINT admin_users_role_check CHECK (role IN ('super_admin', 'operations', 'finance', 'content_editor'))
);

CREATE UNIQUE INDEX IF NOT EXISTS admin_users_username_lower_uidx ON admin_users (LOWER(username));

CREATE TABLE IF NOT EXISTS revoked_admin_tokens (
  jti TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS revoked_admin_tokens_exp_idx ON revoked_admin_tokens (expires_at);
