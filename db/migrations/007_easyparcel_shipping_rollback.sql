-- Rollback for Phase 7: EasyParcel Malaysia Individual API integration
DROP TABLE IF EXISTS easyparcel_shipments;
DROP TABLE IF EXISTS easyparcel_settings;

ALTER TABLE orders
  DROP COLUMN IF EXISTS parcel_dimensions_cm,
  DROP COLUMN IF EXISTS parcel_weight_kg,
  DROP COLUMN IF EXISTS easyparcel_courier_id,
  DROP COLUMN IF EXISTS easyparcel_service_id,
  DROP COLUMN IF EXISTS shipping_provider;
