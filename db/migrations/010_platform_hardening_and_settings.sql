-- Migration 010: Store Settings, Maintenance Mode, Customer Status, Admin Token Version & Operational Indexes
-- Strictly additive & idempotent: preserves all existing products, customers, orders, payments, shipments, and logs.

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

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customers_status_check'
  ) THEN
    ALTER TABLE customers
      ADD CONSTRAINT customers_status_check CHECK (status IN ('active', 'vip', 'suspended'));
  END IF;
END $$;

ALTER TABLE admin_users
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'admin_users_token_version_check'
  ) THEN
    ALTER TABLE admin_users
      ADD CONSTRAINT admin_users_token_version_check CHECK (token_version >= 1);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS customer_sessions_expires_idx ON customer_sessions (expires_at);
CREATE INDEX IF NOT EXISTS customer_password_resets_customer_idx ON customer_password_resets (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_password_resets_expires_idx ON customer_password_resets (expires_at);
CREATE INDEX IF NOT EXISTS orders_pending_expires_idx ON orders (payment_expires_at) WHERE payment_status IN ('unpaid', 'pending');
