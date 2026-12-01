-- Run once against an existing QuickBite database before using distance-based delivery.
-- The store_settings table is also created automatically by SQLAlchemy at backend startup.
ALTER TABLE orders
  ADD COLUMN delivery_latitude DECIMAL(10, 7) NULL AFTER delivery_address,
  ADD COLUMN delivery_longitude DECIMAL(10, 7) NULL AFTER delivery_latitude,
  ADD COLUMN delivery_distance_km DECIMAL(8, 2) NOT NULL DEFAULT 0 AFTER delivery_longitude,
  ADD COLUMN delivery_fee DECIMAL(12, 0) NOT NULL DEFAULT 0 AFTER delivery_distance_km;

CREATE TABLE IF NOT EXISTS store_settings (
  id INT NOT NULL PRIMARY KEY,
  address VARCHAR(500) NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL
);
