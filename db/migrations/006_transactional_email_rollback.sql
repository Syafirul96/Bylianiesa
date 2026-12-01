-- Rollback for Migration 006 (removes transactional email delivery ledger only).
DROP TABLE IF EXISTS email_deliveries;
