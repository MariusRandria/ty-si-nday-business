ALTER TABLE `products`
  ADD COLUMN `price_mode` ENUM('FIXED', 'QUOTE') NOT NULL DEFAULT 'QUOTE',
  ADD COLUMN `lead_commission_amount` BIGINT NULL,
  ADD COLUMN `sale_commission_amount` BIGINT NULL,
  ADD COLUMN `full_cycle_commission_amount` BIGINT NULL;

UPDATE `products`
SET `price_mode` = 'FIXED'
WHERE `price` IS NOT NULL;
