ALTER TABLE `products`
  ADD COLUMN `price` BIGINT NULL,
  ADD COLUMN `domain` VARCHAR(100) NULL,
  ADD COLUMN `sector` VARCHAR(100) NULL,
  ADD COLUMN `category` VARCHAR(100) NULL;

CREATE TABLE `product_commission_rules` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `domain` VARCHAR(100) NOT NULL,
  `sector` VARCHAR(100) NOT NULL,
  `category` VARCHAR(100) NOT NULL,
  `supplier_rate_bps` INTEGER NOT NULL,
  `closer_rate_bps` INTEGER NOT NULL,
  `currency` VARCHAR(8) NOT NULL DEFAULT 'Ar',
  `is_active` BOOLEAN NOT NULL DEFAULT true,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `product_commission_rules_domain_sector_category_key`(`domain`, `sector`, `category`),
  INDEX `product_commission_rules_is_active_idx`(`is_active`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
