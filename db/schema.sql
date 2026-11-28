-- Bylianiesa CMS & Uploaded Media schema for Neon PostgreSQL
-- Apply manually with `npm run db:init` or let the server initialize idempotently on first use.

CREATE TABLE IF NOT EXISTS cms_documents (
  doc_key TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL DEFAULT 1,
  content JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cms_documents_key_check CHECK (doc_key ~ '^[a-z0-9_-]{1,64}$' AND doc_key !~ E'[\r\n]'),
  CONSTRAINT cms_documents_content_is_object CHECK (jsonb_typeof(content) = 'object')
);

CREATE TABLE IF NOT EXISTS cms_media (
  filename TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cms_media_filename_check CHECK (filename ~ '^[a-zA-Z0-9_-]{4,80}\.(jpg|png|webp)$' AND filename !~ E'[\r\n]'),
  CONSTRAINT cms_media_mime_check CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  CONSTRAINT cms_media_size_check CHECK (size_bytes > 0 AND size_bytes <= 2500000)
);
