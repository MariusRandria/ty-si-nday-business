ALTER TABLE `collaboration_prospect_hash_claims`
    ADD COLUMN `product_key` VARCHAR(80) NULL;

UPDATE `collaboration_prospect_hash_claims` AS claim
JOIN `collaboration_deals` AS deal ON deal.`id` = claim.`deal_id`
JOIN `reports` AS report ON report.`id` = deal.`report_id`
SET claim.`product_key` = CASE
    WHEN report.`product_id` IS NOT NULL THEN CONCAT('PRODUCT:', report.`product_id`)
    ELSE CONCAT('CUSTOM:', SHA2(LOWER(TRIM(COALESCE(report.`custom_service_description`, ''))), 256))
END;

ALTER TABLE `collaboration_prospect_hash_claims`
    MODIFY `product_key` VARCHAR(80) NOT NULL,
    DROP INDEX `collaboration_prospect_hash_claims_contact_type_contact_hash_key`,
    ADD UNIQUE INDEX `collaboration_prospect_product_claim_unique` (`contact_type`, `contact_hash`, `product_key`);

INSERT IGNORE INTO `collaboration_prospect_hash_claims`
    (`contact_type`, `contact_hash`, `product_key`, `deal_id`, `supplier_id`, `claimed_at`)
SELECT 'PHONE', secret.`phone_hash`,
    CASE
        WHEN report.`product_id` IS NOT NULL THEN CONCAT('PRODUCT:', report.`product_id`)
        ELSE CONCAT('CUSTOM:', SHA2(LOWER(TRIM(COALESCE(report.`custom_service_description`, ''))), 256))
    END,
    deal.`id`, deal.`supplier_id`, deal.`declared_at`
FROM `collaboration_prospect_secrets` AS secret
JOIN `collaboration_deals` AS deal ON deal.`id` = secret.`deal_id`
JOIN `reports` AS report ON report.`id` = deal.`report_id`
ORDER BY deal.`declared_at`, deal.`id`;

INSERT IGNORE INTO `collaboration_prospect_hash_claims`
    (`contact_type`, `contact_hash`, `product_key`, `deal_id`, `supplier_id`, `claimed_at`)
SELECT 'EMAIL', secret.`email_hash`,
    CASE
        WHEN report.`product_id` IS NOT NULL THEN CONCAT('PRODUCT:', report.`product_id`)
        ELSE CONCAT('CUSTOM:', SHA2(LOWER(TRIM(COALESCE(report.`custom_service_description`, ''))), 256))
    END,
    deal.`id`, deal.`supplier_id`, deal.`declared_at`
FROM `collaboration_prospect_secrets` AS secret
JOIN `collaboration_deals` AS deal ON deal.`id` = secret.`deal_id`
JOIN `reports` AS report ON report.`id` = deal.`report_id`
WHERE secret.`email_hash` IS NOT NULL
ORDER BY deal.`declared_at`, deal.`id`;
