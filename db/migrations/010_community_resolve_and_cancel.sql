-- 010_community_resolve_and_cancel.sql
-- Adds community "Sudah normal" resolution, self-cancel audit action, and admin reopen action.
-- Idempotent: safe to re-run multiple times.

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS resolve_count INTEGER NOT NULL DEFAULT 0 CHECK (resolve_count >= 0);

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

ALTER TABLE report_votes
  DROP CONSTRAINT IF EXISTS report_votes_vote_type_check;

ALTER TABLE report_votes
  ADD CONSTRAINT report_votes_vote_type_check
  CHECK (vote_type IN ('upvote', 'abuse_flag', 'resolve'));

ALTER TABLE moderation_log
  DROP CONSTRAINT IF EXISTS moderation_log_action_check;

ALTER TABLE moderation_log
  ADD CONSTRAINT moderation_log_action_check
  CHECK (action IN ('hide', 'unhide', 'delete', 'auto_hide', 'resolve', 'cancel_own', 'reopen'));

ALTER TABLE moderation_log
  DROP CONSTRAINT IF EXISTS moderation_log_actor_check;

ALTER TABLE moderation_log
  ADD CONSTRAINT moderation_log_actor_check
  CHECK (actor IN ('admin', 'system', 'reporter'));

-- Append new columns at the END of the SELECT list to preserve existing view column order
CREATE OR REPLACE VIEW active_reports AS
SELECT
    r.id,
    r.stop_id,
    r.device_id,
    r.category,
    r.severity,
    r.note,
    r.upvote_count,
    r.abuse_flag_count,
    r.created_at,
    r.expires_at,
    r.resolve_count,
    r.resolved_at
FROM reports r
WHERE r.is_hidden = FALSE
  AND r.expires_at > NOW()
  AND r.resolved_at IS NULL;
