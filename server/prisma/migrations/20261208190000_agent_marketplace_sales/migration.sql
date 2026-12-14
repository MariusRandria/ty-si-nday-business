ALTER TABLE `marketplace_orders`
  ADD COLUMN `seller_id` INTEGER NULL;

CREATE INDEX `marketplace_orders_seller_id_created_at_idx`
  ON `marketplace_orders`(`seller_id`, `created_at`);

ALTER TABLE `marketplace_orders`
  ADD CONSTRAINT `marketplace_orders_seller_id_fkey`
  FOREIGN KEY (`seller_id`) REFERENCES `users`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
