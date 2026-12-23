-- V4: Customer signature storage on deposits (supports PNG data URL from deposit signature pad)
-- Plain PostgreSQL + H2 compatible DDL. Never modify V1, V2, or V3.

ALTER TABLE hati.deposits ADD COLUMN IF NOT EXISTS customer_signature text;
ALTER TABLE hati.deposits ADD COLUMN IF NOT EXISTS customer_signed_at timestamptz;
