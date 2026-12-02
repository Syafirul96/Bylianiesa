-- Phase 7: EasyParcel Malaysia Individual API v1.4.0.0 integration
-- Adds non-secret sender/parcel configuration, idempotent shipment persistence,
-- and selected EasyParcel shipping metadata columns on orders.

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS shipping_provider TEXT NOT NULL DEFAULT 'zone',
  ADD COLUMN IF NOT EXISTS easyparcel_service_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS easyparcel_courier_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS parcel_weight_kg NUMERIC(8,2) NULL,
  ADD COLUMN IF NOT EXISTS parcel_dimensions_cm JSONB NULL;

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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT easyparcel_settings_key_check CHECK (config_key = 'default'),
  CONSTRAINT easyparcel_settings_weight_check CHECK (default_unit_weight_kg > 0 AND min_parcel_weight_kg > 0)
);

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
