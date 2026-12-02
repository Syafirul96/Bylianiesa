-- Rollback Migration 009: Remove EasyParcel Open API OAuth 2.0 token table
DROP TABLE IF EXISTS easyparcel_oauth_tokens;
