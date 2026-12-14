ALTER TABLE `withdrawals`
  ADD COLUMN `payment_proof_filename` VARCHAR(100) NULL,
  ADD COLUMN `payment_proof_mime_type` VARCHAR(100) NULL;
