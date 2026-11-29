-- Rollback for Migration 005 (only run if reverting Phase 5 before production use).
-- Preserves all products, categories, shipping, orders, order_items, payment_transactions, and CMS data.

DROP TABLE IF EXISTS revoked_admin_tokens;
DROP TABLE IF EXISTS admin_users;
DROP TABLE IF EXISTS customer_notes;
DROP TABLE IF EXISTS customer_password_resets;
DROP TABLE IF EXISTS customer_sessions;
DROP TABLE IF EXISTS customer_addresses;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS inventory_movements;
DROP TABLE IF EXISTS discount_codes;

DROP INDEX IF EXISTS orders_customer_id_idx;
DROP INDEX IF EXISTS orders_customer_email_lower_idx;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_total_check;
ALTER TABLE orders
  DROP COLUMN IF EXISTS shipped_at,
  DROP COLUMN IF EXISTS estimated_delivery,
  DROP COLUMN IF EXISTS courier_name,
  DROP COLUMN IF EXISTS tracking_number,
  DROP COLUMN IF EXISTS customer_id,
  DROP COLUMN IF EXISTS coupon_code,
  DROP COLUMN IF EXISTS discount_sen;

ALTER TABLE orders
  ADD CONSTRAINT orders_total_check CHECK (total_sen = subtotal_sen + shipping_sen);
