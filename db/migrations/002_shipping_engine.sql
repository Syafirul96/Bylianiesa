-- Phase 2 Migration: Admin-Managed Shipping Engine tables for Neon PostgreSQL
-- Preserves all existing CMS and Phase 1 product tables untouched.
-- Safe and idempotent: never invents courier rates.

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
