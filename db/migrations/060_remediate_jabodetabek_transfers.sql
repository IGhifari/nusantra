-- Phase 15.4B: Jabodetabek Transfer Remediation.
-- 1. Remove unsupported 1,918m Bogor KRL <-> Botani Square TJ walking transfer (Finding 15.4A-01, P1).
-- 2. Remove unverified 354m Harjamukti 1 <-> Buperta Cibubur bus-bus transfer exceeding 300m gate (Finding 15.4A-04, P2).
-- 3. Preserve the specific JPM Dukuh Atas pedestrian exception (533m, 15.4A-02).
-- 4. Defer unverified LRT Jakarta Phase 1B passenger service; preserve Phase 1A.
-- Evidence: https://djka.kemenhub.go.id/post/view?id=4069 (30 October 2026).
-- Commercial opening and the Manggarai passenger link remain unverified on 16 December 2026.
-- Idempotent: uses stable stop external_ids, safe to re-run.

BEGIN;

DELETE FROM transfers t
USING stops sf, stops st
WHERE t.from_stop_id = sf.id
  AND t.to_stop_id = st.id
  AND (
    (sf.external_id = 'krl:B26' AND st.external_id = 'tj:B08181P')
    OR (sf.external_id = 'tj:B08181P' AND st.external_id = 'krl:B26')
    OR (sf.external_id = 'bodetabek:td:node:11684382598' AND st.external_id = 'tj:B00226P')
    OR (sf.external_id = 'tj:B00226P' AND st.external_id = 'bodetabek:td:node:11684382598')
  );

UPDATE transfers t
SET notes = 'JPM Dukuh Atas (pengecualian integrasi pejalan kaki terdokumentasi ~533m): MRT Dukuh Atas BNI <-> LRT Jabodebek Dukuh Atas'
FROM stops sf, stops st
WHERE t.from_stop_id = sf.id
  AND t.to_stop_id = st.id
  AND (
    (sf.external_id = 'mrt:M12' AND st.external_id = 'lrt:JB01')
    OR (sf.external_id = 'lrt:JB01' AND st.external_id = 'mrt:M12')
  );

DELETE FROM transfers
WHERE from_stop_id IN (SELECT id FROM stops WHERE external_id IN ('lrt:LJ07', 'lrt:LJ08', 'lrt:LJ11'))
   OR to_stop_id IN (SELECT id FROM stops WHERE external_id IN ('lrt:LJ07', 'lrt:LJ08', 'lrt:LJ11'));

-- Rebuild only this route's remaining sequences, retaining row IDs and measured
-- segment values. Reverse-direction distances restart at Velodrome, not Manggarai.
WITH previous AS (
  DELETE FROM route_stops
  WHERE route_id = (SELECT id FROM routes WHERE external_id = 'lrt:jakarta-line')
  RETURNING *
), retained AS (
  SELECT p.*,
    ROW_NUMBER() OVER (PARTITION BY direction_id ORDER BY stop_sequence) AS position,
    FIRST_VALUE(cumulative_distance_km) OVER (PARTITION BY direction_id ORDER BY stop_sequence) AS initial_distance
  FROM previous p
  WHERE stop_id IN (SELECT id FROM stops WHERE external_id IN (
    'lrt:LJ01', 'lrt:LJ02', 'lrt:LJ03', 'lrt:LJ04', 'lrt:LJ05', 'lrt:LJ06'
  ))
)
INSERT INTO route_stops (id, route_id, stop_id, direction_id, stop_sequence,
  distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT id, route_id, stop_id, direction_id, position,
  CASE WHEN position = 1 THEN 0 ELSE distance_from_prev_km END,
  cumulative_distance_km - initial_distance,
  CASE WHEN position = 1 THEN 0 ELSE est_minutes_from_prev END
FROM retained;

UPDATE routes SET name = 'LRT Jakarta (Pegangsaan Dua - Velodrome)'
WHERE external_id = 'lrt:jakarta-line';

-- Keep the verified OSM alignment, clipped at the retained Phase 1A terminus.
WITH clipped AS (
  SELECT sh.route_id, sh.direction_id,
    ST_LineSubstring(sh.geom,
      CASE WHEN sh.direction_id = 0 THEN 0 ELSE ST_LineLocatePoint(sh.geom, s.geom::geometry) END,
      CASE WHEN sh.direction_id = 0 THEN ST_LineLocatePoint(sh.geom, s.geom::geometry) ELSE 1 END
    ) AS geom
  FROM route_shapes sh JOIN routes r ON r.id = sh.route_id
  JOIN stops s ON s.external_id = 'lrt:LJ06'
  WHERE r.external_id = 'lrt:jakarta-line'
    -- Avoid re-projecting an already clipped endpoint (floating-point drift).
    AND ((sh.direction_id = 0 AND ST_LineLocatePoint(sh.geom, s.geom::geometry) < 1 - 1e-9)
      OR (sh.direction_id = 1 AND ST_LineLocatePoint(sh.geom, s.geom::geometry) > 1e-9))
)
UPDATE route_shapes sh SET geom = c.geom, simplified_vertices = ST_NPoints(c.geom)
FROM clipped c WHERE sh.route_id = c.route_id AND sh.direction_id = c.direction_id;

UPDATE stops SET metadata = (metadata - 'bus_transit') || jsonb_build_object(
  'notes', 'Infrastruktur Fase 1B; operasi penumpang komersial belum terverifikasi.',
  'routing_unavailable_reason',
  'Operasi penumpang komersial LRT Jakarta Fase 1B belum terverifikasi. Perencanaan dari/ke stasiun ini ditunda; konfirmasi langsung ke operator.'
)
WHERE external_id IN ('lrt:LJ07', 'lrt:LJ08', 'lrt:LJ11');

UPDATE data_sources SET coverage_notes =
  '18 stasiun LRT Jabodebek; LRT Jakarta Fase 1A Pegangsaan Dua-Velodrome (6 stasiun). Tiga lokasi Fase 1B tetap dapat dicari, tanpa boarding atau transfer sampai operasi komersial terverifikasi (migrasi 060).',
  status = 'partial'
WHERE code = 'lrt-jabodebek-jakarta';

COMMIT;
