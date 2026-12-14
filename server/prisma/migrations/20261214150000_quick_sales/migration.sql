ALTER TABLE `products`
  ADD COLUMN `sales_process` ENUM('ACCOMPANIED', 'QUICK', 'BOTH') NOT NULL DEFAULT 'ACCOMPANIED';

ALTER TABLE `transactions`
  MODIFY COLUMN `type` ENUM('GAIN_RAPPORT', 'GAIN_VENTE_RAPIDE', 'AJUSTEMENT') NOT NULL,
  ADD COLUMN `quick_sale_id` INTEGER NULL;

CREATE TABLE `quick_sales` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `agent_id` INTEGER NOT NULL,
  `product_id` INTEGER NOT NULL,
  `request_token` CHAR(36) NOT NULL,
  `product_title` VARCHAR(200) NOT NULL,
  `customer_name_ciphertext` TEXT NOT NULL,
  `customer_phone_ciphertext` TEXT NOT NULL,
  `customer_email_ciphertext` TEXT NULL,
  `customer_city_ciphertext` TEXT NOT NULL,
  `delivery_address_ciphertext` TEXT NULL,
  `agent_note_ciphertext` TEXT NULL,
  `quantity` INTEGER NOT NULL DEFAULT 1,
  `unit_price` BIGINT NOT NULL,
  `total_amount` BIGINT NOT NULL,
  `commission_amount` BIGINT NOT NULL,
  `status` ENUM('NEW', 'CONTACTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'NEW',
  `payment_method` ENUM('MVOLA', 'ORANGE_MONEY', 'AIRTEL_MONEY', 'ESPECES') NULL,
  `payment_reference` VARCHAR(100) NULL,
  `completed_at` DATETIME(3) NULL,
  `paid_at` DATETIME(3) NULL,
  `completed_by_id` INTEGER NULL,
  `paid_by_id` INTEGER NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `quick_sales_request_token_key` (`request_token`),
  INDEX `quick_sales_agent_id_created_at_idx` (`agent_id`, `created_at`),
  INDEX `quick_sales_status_created_at_idx` (`status`, `created_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `quick_sales_agent_id_fkey` FOREIGN KEY (`agent_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `quick_sales_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `quick_sales_completed_by_id_fkey` FOREIGN KEY (`completed_by_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `quick_sales_paid_by_id_fkey` FOREIGN KEY (`paid_by_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE UNIQUE INDEX `transactions_quick_sale_id_key` ON `transactions` (`quick_sale_id`);
ALTER TABLE `transactions`
  ADD CONSTRAINT `transactions_quick_sale_id_fkey` FOREIGN KEY (`quick_sale_id`) REFERENCES `quick_sales` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
