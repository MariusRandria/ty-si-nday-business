ALTER TABLE `content_reactions`
  MODIFY `target_type` ENUM('POST', 'COMMENT', 'MESSAGE', 'PRODUCT') NOT NULL;

CREATE TABLE `product_views` (
  `product_id` INTEGER NOT NULL,
  `user_id` INTEGER NOT NULL,
  `viewed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`product_id`, `user_id`),
  INDEX `product_views_product_id_viewed_at_idx` (`product_id`, `viewed_at`),
  CONSTRAINT `product_views_product_id_fkey`
    FOREIGN KEY (`product_id`) REFERENCES `products`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `product_views_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
