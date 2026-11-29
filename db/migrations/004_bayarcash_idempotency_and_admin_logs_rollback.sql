-- Rollback for Migration 004
DROP TABLE IF EXISTS admin_activity_logs;
DROP INDEX IF EXISTS payment_transactions_status_created_idx;
DROP INDEX IF EXISTS orders_idempotency_key_uidx;

ALTER TABLE payment_transactions
  DROP COLUMN IF EXISTS merchant_reference,
  DROP COLUMN IF EXISTS currency;

ALTER TABLE orders
  DROP COLUMN IF EXISTS idempotency_key,
  DROP COLUMN IF EXISTS payment_expires_at;
