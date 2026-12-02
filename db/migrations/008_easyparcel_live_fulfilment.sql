-- Phase 8: EasyParcel Live Fulfilment Modes (Drop-off & Pickup), Origin 40200 Defaults,
-- Product Weight/Dimensions, Volumetric Weight & Quotation Reference Persistence.
-- Strictly additive migration: zero existing rows modified or deleted.

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(8,3) NULL,
  ADD COLUMN IF NOT EXISTS length_cm NUMERIC(8,2) NULL,
  ADD COLUMN IF NOT EXISTS width_cm NUMERIC(8,2) NULL,
  ADD COLUMN IF NOT EXISTS height_cm NUMERIC(8,2) NULL;

ALTER TABLE easyparcel_settings
  ADD COLUMN IF NOT EXISTS fulfilment_mode TEXT NOT NULL DEFAULT 'dropoff',
  ADD COLUMN IF NOT EXISTS origin_postcode TEXT NOT NULL DEFAULT '40200',
  ADD COLUMN IF NOT EXISTS origin_city TEXT NOT NULL DEFAULT 'Shah Alam',
  ADD COLUMN IF NOT EXISTS origin_state TEXT NOT NULL DEFAULT 'SGR',
  ADD COLUMN IF NOT EXISTS volumetric_divisor INTEGER NOT NULL DEFAULT 5000,
  ADD COLUMN IF NOT EXISTS preferred_dropoff_points JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS shipping_fulfilment_mode TEXT NULL,
  ADD COLUMN IF NOT EXISTS shipping_origin_postcode TEXT NULL,
  ADD COLUMN IF NOT EXISTS easyparcel_quotation_ref TEXT NULL,
  ADD COLUMN IF NOT EXISTS easyparcel_quoted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS easyparcel_quote_expires_at TIMESTAMPTZ NULL;

ALTER TABLE easyparcel_shipments
  ADD COLUMN IF NOT EXISTS fulfilment_mode TEXT NOT NULL DEFAULT 'dropoff',
  ADD COLUMN IF NOT EXISTS quotation_ref TEXT NULL,
  ADD COLUMN IF NOT EXISTS dropoff_point_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS dropoff_point_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS volumetric_weight_kg NUMERIC(8,2) NULL,
  ADD COLUMN IF NOT EXISTS chargeable_weight_kg NUMERIC(8,2) NULL;
