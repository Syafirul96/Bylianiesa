-- Rollback plan for 002_shipping_engine.sql
-- Only run manually if reverting Phase 2 shipping tables.
-- Existing CMS and Phase 1 product tables remain untouched.

DROP TABLE IF EXISTS shipping_rates;
DROP TABLE IF EXISTS shipping_zones;
