-- 001_extend_tj_fares.sql
-- Remove 2026-12-31 expiration on TransJakarta regular & morning fares so routes
-- continue computing valid fares past 2026 until new official tariff rules are added.
-- Idempotent: safe to re-run multiple times.

UPDATE fares
SET valid_to = NULL,
    updated_at = NOW()
WHERE code IN ('TJ-REG', 'TJ-PAGI')
  AND valid_to IS NOT NULL
  AND valid_to <= DATE '2026-12-31';
