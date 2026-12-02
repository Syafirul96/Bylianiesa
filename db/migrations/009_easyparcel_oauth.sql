-- Migration 009: EasyParcel Open API OAuth 2.0 Encrypted Token Storage
-- Additive only: preserves all existing products, customers, orders, shipping zones, and shipments.

CREATE TABLE IF NOT EXISTS easyparcel_oauth_tokens (
  config_key TEXT PRIMARY KEY DEFAULT 'default',
  environment TEXT NOT NULL DEFAULT 'sandbox',
  client_id TEXT NOT NULL DEFAULT '',
  redirect_uri TEXT NOT NULL DEFAULT '',
  access_token_encrypted TEXT NOT NULL DEFAULT '',
  refresh_token_encrypted TEXT NOT NULL DEFAULT '',
  token_type TEXT NOT NULL DEFAULT 'Bearer',
  access_token_expires_at TIMESTAMPTZ,
  refresh_token_expires_at TIMESTAMPTZ,
  account_name TEXT NOT NULL DEFAULT '',
  account_type TEXT NOT NULL DEFAULT '',
  connected_by TEXT NOT NULL DEFAULT '',
  connected_at TIMESTAMPTZ,
  last_refreshed_at TIMESTAMPTZ,
  last_error TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
