-- Rollback plan for 001_structured_products.sql
-- Only run manually if reverting Phase 1 structured product tables.
-- Existing cms_documents and cms_media tables remain untouched.

DROP TABLE IF EXISTS product_custom_options;
DROP TABLE IF EXISTS product_variants;
DROP TABLE IF EXISTS products;
