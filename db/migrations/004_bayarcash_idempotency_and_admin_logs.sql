-- Bylianiesa Migration 004: Checkout Idempotency, Payment Expiration, Merchant Reference & Admin Activity Logs
-- Safe additive migration: preserves all existing products, orders, transactions, shipping, and CMS data.

-- 1. Extend orders with idempotency_key, payment_expires_at, and 'expired' status support
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT NULL,
  ADD COLUMN IF NOT EXISTS payment_expires_at TIMESTAMPTZ NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_idempotency_key_uidx
  ON orders (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending_payment', 'paid', 'failed', 'cancelled', 'expired', 'processing', 'shipped', 'completed', 'refunded'));

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'cancelled', 'abandoned', 'expired'));

-- 2. Extend payment_transactions with merchant_reference and currency for full reconciliation auditing
ALTER TABLE payment_transactions
  ADD COLUMN IF NOT EXISTS merchant_reference TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'MYR';

CREATE INDEX IF NOT EXISTS payment_transactions_status_created_idx
  ON payment_transactions (status_code, created_at DESC);

-- 3. Admin Activity Logs table for role-protected audit trail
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

CREATE INDEX IF NOT EXISTS admin_activity_logs_created_idx
  ON admin_activity_logs (created_at DESC);
