-- Rollback for Migration 010 (non-destructive where possible; drops only additive objects introduced by 010)
DROP INDEX IF EXISTS orders_pending_expires_idx;
DROP INDEX IF EXISTS customer_password_resets_expires_idx;
DROP INDEX IF EXISTS customer_password_resets_customer_idx;
DROP INDEX IF EXISTS customer_sessions_expires_idx;
ALTER TABLE admin_users DROP CONSTRAINT IF EXISTS admin_users_token_version_check;
ALTER TABLE admin_users DROP COLUMN IF EXISTS token_version;
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_status_check;
ALTER TABLE customers DROP COLUMN IF EXISTS status;
DROP TABLE IF EXISTS store_settings;
