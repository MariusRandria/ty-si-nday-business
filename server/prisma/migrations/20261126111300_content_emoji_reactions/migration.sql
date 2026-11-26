CREATE TABLE `content_reactions` (
  `target_type` ENUM('POST', 'COMMENT', 'MESSAGE') NOT NULL,
  `target_id` INTEGER NOT NULL,
  `user_id` INTEGER NOT NULL,
  `emoji` VARCHAR(32) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`target_type`, `target_id`, `user_id`),
  INDEX `content_reactions_target_type_target_id_idx` (`target_type`, `target_id`),
  INDEX `content_reactions_user_id_created_at_idx` (`user_id`, `created_at`),
  CONSTRAINT `content_reactions_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
