-- 011_note_review_flag.sql
-- Adds lightweight automated note review flagging (URL/profanity) without
-- mutating abuse_flag_count or blocking legitimate commuter reports.
-- Idempotent: safe to re-run multiple times.

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS needs_review BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS needs_review_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_reports_needs_review
  ON reports (needs_review, created_at DESC)
  WHERE needs_review = TRUE;

ALTER TABLE moderation_log
  DROP CONSTRAINT IF EXISTS moderation_log_action_check;

ALTER TABLE moderation_log
  ADD CONSTRAINT moderation_log_action_check
  CHECK (
    action IN (
      'hide',
      'unhide',
      'delete',
      'auto_hide',
      'resolve',
      'cancel_own',
      'reopen',
      'auto_flag',
      'clear_review'
    )
  );
