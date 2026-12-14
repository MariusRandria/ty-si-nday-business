CREATE INDEX `products_quick_sales_catalog_idx`
  ON `products` (`status`, `sales_process`, `id`);

CREATE FULLTEXT INDEX `products_quick_sale_title_fts`
  ON `products` (`title`);
