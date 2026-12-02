-- Rollback for Phase 8: EasyParcel Live Fulfilment Modes & Product Parcel Specs
ALTER TABLE easyparcel_shipments
  DROP COLUMN IF EXISTS chargeable_weight_kg,
  DROP COLUMN IF EXISTS volumetric_weight_kg,
  DROP COLUMN IF EXISTS dropoff_point_name,
  DROP COLUMN IF EXISTS dropoff_point_id,
  DROP COLUMN IF EXISTS quotation_ref,
  DROP COLUMN IF EXISTS fulfilment_mode;

ALTER TABLE orders
  DROP COLUMN IF EXISTS easyparcel_quote_expires_at,
  DROP COLUMN IF EXISTS easyparcel_quoted_at,
  DROP COLUMN IF EXISTS easyparcel_quotation_ref,
  DROP COLUMN IF EXISTS shipping_origin_postcode,
  DROP COLUMN IF EXISTS shipping_fulfilment_mode;

ALTER TABLE easyparcel_settings
  DROP COLUMN IF EXISTS preferred_dropoff_points,
  DROP COLUMN IF EXISTS volumetric_divisor,
  DROP COLUMN IF EXISTS origin_state,
  DROP COLUMN IF EXISTS origin_city,
  DROP COLUMN IF EXISTS origin_postcode,
  DROP COLUMN IF EXISTS fulfilment_mode;

ALTER TABLE products
  DROP COLUMN IF EXISTS height_cm,
  DROP COLUMN IF EXISTS width_cm,
  DROP COLUMN IF EXISTS length_cm,
  DROP COLUMN IF EXISTS weight_kg;
