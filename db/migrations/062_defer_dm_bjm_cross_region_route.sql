-- Phase 15.4D: Defer unsupported cross-region DM-BJM (kalsel:damri:banjarmasin) routing
-- and add honest routing_unavailable_reason to searchable legacy stop kalsel:damri:gambut.
-- Resolves Phase 15.4F P2 finding 15.4F-closure-01: DM-BJM spans kaltim and kalsel, which are
-- intentionally separate regional connectivity groups, leaving DM-BJM with 0 production ride edges
-- and kalsel:damri:gambut as an unexplained isolated active stop.
-- Preserves kaltim:bacitra:batu-ampar active Bacitra connectivity and historical records.
-- Idempotent: uses stable external_ids, safe to re-run.

BEGIN;

UPDATE routes
SET is_active = FALSE,
    updated_at = NOW()
WHERE external_id = 'kalsel:damri:banjarmasin';

DELETE FROM route_service_windows
WHERE route_id IN (
  SELECT id FROM routes WHERE external_id = 'kalsel:damri:banjarmasin'
);

UPDATE stops
SET metadata = metadata || jsonb_build_object(
      'routing_unavailable_reason',
      'Layanan DAMRI lintas Kalimantan Timur–Kalimantan Selatan (DM-BJM) belum didukung pada perencanaan rute antarwilayah. Konfirmasi jadwal dan titik naik langsung ke DAMRI Apps.'
    ),
    updated_at = NOW()
WHERE external_id = 'kalsel:damri:gambut';

COMMIT;
