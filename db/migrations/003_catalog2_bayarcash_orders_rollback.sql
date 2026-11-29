-- Rollback for Migration 003 (Catalog 2.0 + Bayarcash Orders)
-- Warning: Drops orders, order_items, payment_transactions, and catalog_categories tables and removes additive columns.

DROP TABLE IF EXISTS payment_transactions;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS catalog_categories;

DROP INDEX IF EXISTS products_subcategory_status_idx;
DROP INDEX IF EXISTS products_badges_idx;

ALTER TABLE product_variants DROP CONSTRAINT IF EXISTS product_variants_color_hex_check;
ALTER TABLE product_variants
  DROP COLUMN IF EXISTS size_label,
  DROP COLUMN IF EXISTS color_label,
  DROP COLUMN IF EXISTS color_hex;

ALTER TABLE products DROP CONSTRAINT IF EXISTS products_subcategory_check;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_popularity_check;
ALTER TABLE products
  DROP COLUMN IF EXISTS subcategory_id,
  DROP COLUMN IF EXISTS new_arrival,
  DROP COLUMN IF EXISTS best_seller,
  DROP COLUMN IF EXISTS popularity_score,
  DROP COLUMN IF EXISTS archived_at;
