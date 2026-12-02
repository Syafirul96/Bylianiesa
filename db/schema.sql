-- Bylianiesa CMS, Uploaded Media & Structured Product Engine schema for Neon PostgreSQL
-- Apply manually with `npm run db:init` or let the server initialize idempotently on first use.

CREATE TABLE IF NOT EXISTS cms_documents (
  doc_key TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL DEFAULT 1,
  content JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cms_documents_key_check CHECK (doc_key ~ '^[a-z0-9_-]{1,64}$' AND doc_key !~ E'[\r\n]'),
  CONSTRAINT cms_documents_content_is_object CHECK (jsonb_typeof(content) = 'object')
);

CREATE TABLE IF NOT EXISTS cms_media (
  filename TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cms_media_filename_check CHECK (filename ~ '^[a-zA-Z0-9_-]{4,80}\.(jpg|png|webp)$' AND filename !~ E'[\r\n]'),
  CONSTRAINT cms_media_mime_check CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  CONSTRAINT cms_media_size_check CHECK (size_bytes > 0 AND size_bytes <= 2500000)
);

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
  subcategory_id TEXT NULL,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  new_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  best_seller BOOLEAN NOT NULL DEFAULT FALSE,
  popularity_score INTEGER NOT NULL DEFAULT 0,
  archived_at TIMESTAMPTZ NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  weight_kg NUMERIC(8,3) NULL,
  length_cm NUMERIC(8,2) NULL,
  width_cm NUMERIC(8,2) NULL,
  height_cm NUMERIC(8,2) NULL,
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
  CONSTRAINT products_subcategory_check CHECK (subcategory_id IS NULL OR (subcategory_id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(subcategory_id) <= 64)),
  CONSTRAINT products_popularity_check CHECK (popularity_score >= 0 AND popularity_score <= 100000000),
  CONSTRAINT products_images_is_array CHECK (jsonb_typeof(images) = 'array'),
  CONSTRAINT products_editorial_meta_is_object CHECK (jsonb_typeof(editorial_meta) = 'object')
);

CREATE UNIQUE INDEX IF NOT EXISTS products_slug_lower_uidx ON products (LOWER(slug));
CREATE UNIQUE INDEX IF NOT EXISTS products_sku_lower_uidx ON products (LOWER(sku));
CREATE INDEX IF NOT EXISTS products_status_sort_idx ON products (status, sort_order, created_at);
CREATE INDEX IF NOT EXISTS products_category_status_idx ON products (category_id, status);
CREATE INDEX IF NOT EXISTS products_subcategory_status_idx ON products (subcategory_id, status);
CREATE INDEX IF NOT EXISTS products_badges_idx ON products (status, best_seller, new_arrival, popularity_score DESC);
CREATE INDEX IF NOT EXISTS products_purchase_mode_idx ON products (purchase_mode);

CREATE TABLE IF NOT EXISTS product_variants (
  variant_id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_name_ms TEXT NOT NULL,
  variant_name_en TEXT NOT NULL,
  sku TEXT NOT NULL,
  price_adjustment_sen INTEGER NOT NULL DEFAULT 0,
  stock_quantity INTEGER NOT NULL DEFAULT 0,
  size_label TEXT NULL,
  color_label TEXT NULL,
  color_hex TEXT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT product_variants_id_check CHECK (variant_id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  CONSTRAINT product_variants_sku_check CHECK (sku ~ '^[A-Z0-9][A-Z0-9_-]{1,63}$'),
  CONSTRAINT product_variants_adj_check CHECK (price_adjustment_sen >= -100000000 AND price_adjustment_sen <= 100000000),
  CONSTRAINT product_variants_stock_check CHECK (stock_quantity >= 0 AND stock_quantity <= 1000000),
  CONSTRAINT product_variants_color_hex_check CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS product_variants_sku_lower_uidx ON product_variants (LOWER(sku));
CREATE INDEX IF NOT EXISTS product_variants_product_sort_idx ON product_variants (product_id, sort_order);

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
);

CREATE INDEX IF NOT EXISTS product_custom_options_product_sort_idx ON product_custom_options (product_id, sort_order);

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
);

CREATE INDEX IF NOT EXISTS shipping_zones_active_sort_idx ON shipping_zones (active, sort_order, created_at);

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
);

CREATE INDEX IF NOT EXISTS shipping_rates_zone_sort_idx ON shipping_rates (zone_id, sort_order, min_order_sen);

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

CREATE INDEX IF NOT EXISTS catalog_categories_parent_sort_idx ON catalog_categories (parent_id, sort_order, created_at);

CREATE TABLE IF NOT EXISTS orders (
  order_number TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  idempotency_key TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  payment_provider TEXT NOT NULL DEFAULT 'bayarcash',
  payment_channel INTEGER NULL,
  payment_intent_id TEXT NULL,
  payment_transaction_id TEXT NULL,
  payment_url TEXT NULL,
  payment_expires_at TIMESTAMPTZ NULL,
  currency TEXT NOT NULL DEFAULT 'MYR',
  subtotal_sen INTEGER NOT NULL,
  discount_sen INTEGER NOT NULL DEFAULT 0,
  coupon_code TEXT NULL,
  shipping_sen INTEGER NOT NULL,
  total_sen INTEGER NOT NULL,
  customer_id TEXT NULL,
  shipping_zone_id TEXT NULL,
  shipping_rate_id TEXT NULL,
  shipping_method_name TEXT NOT NULL DEFAULT '',
  shipping_provider TEXT NOT NULL DEFAULT 'zone',
  shipping_fulfilment_mode TEXT NULL,
  shipping_origin_postcode TEXT NULL,
  easyparcel_quotation_ref TEXT NULL,
  easyparcel_quoted_at TIMESTAMPTZ NULL,
  easyparcel_quote_expires_at TIMESTAMPTZ NULL,
  easyparcel_service_id TEXT NULL,
  easyparcel_courier_id TEXT NULL,
  parcel_weight_kg NUMERIC(8,2) NULL,
  parcel_dimensions_cm JSONB NULL,
  tracking_number TEXT NOT NULL DEFAULT '',
  courier_name TEXT NOT NULL DEFAULT '',
  estimated_delivery TEXT NOT NULL DEFAULT '',
  shipped_at TIMESTAMPTZ NULL,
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
  CONSTRAINT orders_total_check CHECK (discount_sen >= 0 AND discount_sen <= subtotal_sen AND total_sen = (subtotal_sen - discount_sen) + shipping_sen)
);

CREATE UNIQUE INDEX IF NOT EXISTS orders_idempotency_key_uidx ON orders (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status, payment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_payment_intent_idx ON orders (payment_intent_id);
CREATE INDEX IF NOT EXISTS orders_customer_id_idx ON orders (customer_id, created_at DESC) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_customer_email_lower_idx ON orders (LOWER(customer_email), created_at DESC);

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

CREATE TABLE IF NOT EXISTS payment_transactions (
  id BIGSERIAL PRIMARY KEY,
  order_number TEXT NOT NULL REFERENCES orders(order_number) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'bayarcash',
  transaction_id TEXT NOT NULL,
  merchant_reference TEXT NOT NULL DEFAULT '',
  payment_intent_id TEXT NULL,
  payment_channel INTEGER NULL,
  currency TEXT NOT NULL DEFAULT 'MYR',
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
CREATE INDEX IF NOT EXISTS payment_transactions_status_created_idx ON payment_transactions (status_code, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id BIGSERIAL PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT admin_activity_details_is_object CHECK (jsonb_typeof(details) = 'object')
);

CREATE INDEX IF NOT EXISTS admin_activity_logs_created_idx ON admin_activity_logs (created_at DESC);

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

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  wishlist_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT customers_id_check CHECK (id ~ '^[a-z0-9][a-z0-9_-]{3,63}$'),
  CONSTRAINT customers_status_check CHECK (status IN ('active', 'vip', 'suspended')),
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
CREATE INDEX IF NOT EXISTS customer_sessions_expires_idx ON customer_sessions (expires_at);

CREATE TABLE IF NOT EXISTS customer_password_resets (
  token_hash TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS customer_password_resets_customer_idx ON customer_password_resets (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_password_resets_expires_idx ON customer_password_resets (expires_at);

CREATE TABLE IF NOT EXISTS customer_notes (
  customer_email TEXT PRIMARY KEY,
  note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  token_version INTEGER NOT NULL DEFAULT 1,
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT admin_users_id_check CHECK (id ~ '^[a-z0-9][a-z0-9_-]{3,63}$'),
  CONSTRAINT admin_users_username_check CHECK (username ~ '^[a-zA-Z0-9._-]{3,64}$'),
  CONSTRAINT admin_users_role_check CHECK (role IN ('super_admin', 'operations', 'finance', 'content_editor')),
  CONSTRAINT admin_users_token_version_check CHECK (token_version >= 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS admin_users_username_lower_uidx ON admin_users (LOWER(username));

CREATE TABLE IF NOT EXISTS revoked_admin_tokens (
  jti TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS revoked_admin_tokens_exp_idx ON revoked_admin_tokens (expires_at);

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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT email_deliveries_role_check CHECK (recipient_role IN ('customer', 'admin')),
  CONSTRAINT email_deliveries_status_check CHECK (status IN ('pending', 'sent', 'skipped_unconfigured', 'failed')),
  CONSTRAINT email_deliveries_attempts_check CHECK (attempts >= 0)
);

CREATE INDEX IF NOT EXISTS email_deliveries_created_idx ON email_deliveries (created_at DESC);
CREATE INDEX IF NOT EXISTS email_deliveries_status_idx ON email_deliveries (status, created_at DESC);
CREATE INDEX IF NOT EXISTS email_deliveries_event_idx ON email_deliveries (event_type, created_at DESC);

CREATE TABLE IF NOT EXISTS easyparcel_settings (
  config_key TEXT PRIMARY KEY DEFAULT 'default',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  auto_book_on_paid BOOLEAN NOT NULL DEFAULT TRUE,
  fulfilment_mode TEXT NOT NULL DEFAULT 'dropoff',
  origin_postcode TEXT NOT NULL DEFAULT '40200',
  origin_city TEXT NOT NULL DEFAULT 'Shah Alam',
  origin_state TEXT NOT NULL DEFAULT 'SGR',
  volumetric_divisor INTEGER NOT NULL DEFAULT 5000,
  preferred_dropoff_points JSONB NOT NULL DEFAULT '{}'::jsonb,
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT easyparcel_settings_key_check CHECK (config_key = 'default'),
  CONSTRAINT easyparcel_settings_weight_check CHECK (default_unit_weight_kg > 0 AND min_parcel_weight_kg > 0)
);

CREATE TABLE IF NOT EXISTS easyparcel_shipments (
  id BIGSERIAL PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE REFERENCES orders(order_number) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL UNIQUE,
  easyparcel_env TEXT NOT NULL DEFAULT 'demo',
  fulfilment_mode TEXT NOT NULL DEFAULT 'dropoff',
  quotation_ref TEXT NULL,
  dropoff_point_id TEXT NULL,
  dropoff_point_name TEXT NOT NULL DEFAULT '',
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
  volumetric_weight_kg NUMERIC(8,2) NULL,
  chargeable_weight_kg NUMERIC(8,2) NULL,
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT easyparcel_shipments_env_check CHECK (easyparcel_env IN ('demo', 'live')),
  CONSTRAINT easyparcel_shipments_price_check CHECK (shipment_price_sen >= 0 AND shipment_price_sen <= 10000000),
  CONSTRAINT easyparcel_shipments_status_check CHECK (
    shipment_status IN (
      'pending',
      'booking_in_progress',
      'submitted',
      'booked',
      'collected',
      'in_transit',
      'delivered',
      'returned',
      'cancelled',
      'failed'
    )
  ),
  CONSTRAINT easyparcel_shipments_retry_check CHECK (retry_count >= 0),
  CONSTRAINT easyparcel_shipments_pickup_is_object CHECK (jsonb_typeof(pickup_info) = 'object'),
  CONSTRAINT easyparcel_shipments_events_is_array CHECK (jsonb_typeof(tracking_events) = 'array'),
  CONSTRAINT easyparcel_shipments_history_is_array CHECK (jsonb_typeof(history) = 'array')
);

CREATE INDEX IF NOT EXISTS easyparcel_shipments_status_idx ON easyparcel_shipments (shipment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS easyparcel_shipments_awb_idx ON easyparcel_shipments (awb_number) WHERE awb_number <> '';
CREATE INDEX IF NOT EXISTS easyparcel_shipments_ep_order_idx ON easyparcel_shipments (easyparcel_order_no) WHERE easyparcel_order_no IS NOT NULL;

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
);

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
);

CREATE INDEX IF NOT EXISTS orders_pending_expires_idx ON orders (payment_expires_at) WHERE payment_status IN ('unpaid', 'pending');
