-- 002_moderation_log.sql
-- Adds moderation_log audit table and admin_reviewed flag on reports so
-- admin-unhidden reports are not immediately re-auto-hidden by abuse flags.
-- Idempotent: safe to re-run multiple times.

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS hidden_reason TEXT;

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS admin_reviewed BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS moderation_log (
  id         BIGSERIAL PRIMARY KEY,
  report_id  BIGINT NOT NULL,
  action     TEXT NOT NULL CHECK (action IN ('hide', 'unhide', 'delete', 'auto_hide')),
  actor      TEXT NOT NULL CHECK (actor IN ('admin', 'system')),
  reason     TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_moderation_log_created
  ON moderation_log (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_log_report_id
  ON moderation_log (report_id);
