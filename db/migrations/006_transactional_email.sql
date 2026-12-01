-- Bylianiesa Migration 006: Transactional Email Deliveries & Idempotency Ledger
-- Strictly additive migration: preserves all existing tables and records.

CREATE TABLE IF NOT EXISTS email_deliveries (
  id BIGSERIAL PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  recipient_role TEXT NOT NULL,
  recipient_masked TEXT NOT NULL,
  reference_id TEXT NULL,
  status TEXT NOT NULL,
  provider_message_id TEXT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT NOT NULL DEFAULT '',
  last_attempt_at TIMESTAMPTZ NULL,
  sent_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT email_deliveries_role_check CHECK (recipient_role IN ('customer', 'admin')),
  CONSTRAINT email_deliveries_status_check CHECK (status IN ('pending', 'sent', 'skipped_unconfigured', 'failed')),
  CONSTRAINT email_deliveries_attempts_check CHECK (attempts >= 0)
);

CREATE INDEX IF NOT EXISTS email_deliveries_created_idx ON email_deliveries (created_at DESC);
CREATE INDEX IF NOT EXISTS email_deliveries_status_idx ON email_deliveries (status, created_at DESC);
CREATE INDEX IF NOT EXISTS email_deliveries_event_idx ON email_deliveries (event_type, created_at DESC);
