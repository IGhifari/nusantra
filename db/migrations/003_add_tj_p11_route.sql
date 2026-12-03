-- 003_add_tj_p11_route.sql
-- Adds TransJabodetabek P11 (Bogor - Blok M) route, 9 new verified stops outside Jakarta,
-- ordered route_stops for both directions (reusing 10 existing Jakarta TJ stops),
-- PostGIS transfer edges for new stops, and explicit Bogor KRL <-> Botani Square link.
--
-- Primary Source: Official PT Transportasi Jakarta GTFS (2026-11-20)
--   https://gtfs.transjakarta.co.id/files/file_gtfs.zip
-- Cross-checked with jakarta.go.id & kotabogor.go.id (accessed 2026-12-03).
-- See data/p11_sources.md for full source comparison and matching decisions.
-- Idempotent: safe to run multiple times.

BEGIN;

-- 1. Upsert TransJabodetabek P11 route
INSERT INTO routes (external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
VALUES (
  'tj:P11',
  'P11',
  'TJ P11 (Bogor - Blok M)',
  'transjakarta',
  '#FFFF6D',
  20.0,
  8.5,
  TRUE
)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  color_hex = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 2. Upsert 9 new verified P11 stops (outside Jakarta / Cibubur-Sentul-Bogor corridor)
--    10 Jakarta stops already exist in stops table and are reused directly:
--    tj:P00017 (Blok M, 23m from B06579P), tj:G00083 (Kejaksaan Agung),
--    tj:G00584 & tj:G00583 (Pasar Santa), tj:G00582 & tj:G00581 (Rawa Barat),
--    tj:G00007 (Tegal Mampang), tj:G00737 (Pancoran Arah Barat),
--    tj:G00735 (Pancoran Arah Timur), tj:G00418 (Pancoran Tugu Arah Timur).
INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active)
VALUES
  (
    'tj:B08181P', 'B08181P', 'Botani Square', 'transjakarta',
    -6.601931, 106.806343,
    '{"source":"gtfs_transjakarta_2026_11_20","service_type":"transjabodetabek","route":"P11","area":"Bogor","notes":"Titik awal & akhir P11 di Bogor (relokasi permanen dari Cidangiang/Baranangsiang sejak 30 Juni 2025)"}'::jsonb,
    TRUE
  ),
  (
    'tj:B08174P', 'B08174P', 'Mall Bellanova Sentul', 'transjakarta',
    -6.565897, 106.844813,
    '{"source":"gtfs_transjakarta_2026_11_20","service_type":"transjabodetabek","route":"P11","area":"Sentul"}'::jsonb,
    TRUE
  ),
  (
    'tj:B08175P', 'B08175P', 'Sentul', 'transjakarta',
    -6.531852, 106.851737,
    '{"source":"gtfs_transjakarta_2026_11_20","service_type":"transjabodetabek","route":"P11","area":"Sentul","direction_note":"Arah Bogor -> Blok M"}'::jsonb,
    TRUE
  ),
  (
    'tj:B08177P', 'B08177P', 'Simpang Sentul', 'transjakarta',
    -6.531293, 106.851760,
    '{"source":"gtfs_transjakarta_2026_11_20","service_type":"transjabodetabek","route":"P11","area":"Sentul","direction_note":"Arah Bogor -> Blok M"}'::jsonb,
    TRUE
  ),
  (
    'tj:B08178P', 'B08178P', 'Monumen Pancakarsa', 'transjakarta',
    -6.532481, 106.853647,
    '{"source":"gtfs_transjakarta_2026_11_20","service_type":"transjabodetabek","route":"P11","area":"Sentul","direction_note":"Arah Blok M -> Bogor"}'::jsonb,
    TRUE
  ),
  (
    'tj:B07103P', 'B07103P', 'Pintu Tol Citeureup 1', 'transjakarta',
    -6.485352, 106.872031,
    '{"source":"gtfs_transjakarta_2026_11_20","service_type":"transjabodetabek","route":"P11","area":"Citeureup","direction_note":"Arah Bogor -> Blok M"}'::jsonb,
    TRUE
  ),
  (
    'tj:B07104P', 'B07104P', 'Pintu Tol Citeureup 2', 'transjakarta',
    -6.485142, 106.873398,
    '{"source":"gtfs_transjakarta_2026_11_20","service_type":"transjabodetabek","route":"P11","area":"Citeureup","direction_note":"Arah Blok M -> Bogor"}'::jsonb,
    TRUE
  ),
  (
    'tj:B00248P', 'B00248P', 'Cibubur Junction', 'transjakarta',
    -6.368735, 106.893660,
    '{"source":"gtfs_transjakarta_2026_11_20","service_type":"transjabodetabek","route":"P11","area":"Cibubur","direction_note":"Arah Bogor -> Blok M"}'::jsonb,
    TRUE
  ),
  (
    'tj:B00226P', 'B00226P', 'Buperta Cibubur', 'transjakarta',
    -6.369608, 106.896189,
    '{"source":"gtfs_transjakarta_2026_11_20","service_type":"transjabodetabek","route":"P11","area":"Cibubur","direction_note":"Arah Blok M -> Bogor"}'::jsonb,
    TRUE
  )
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 3. Rebuild route_stops for P11 (idempotent: delete existing P11 sequences first)
--    est_minutes_from_prev is distributed proportionally to distance (~95 min total per direction,
--    matching official jakarta.go.id 90-110 min travel time via Tol Jagorawi).
DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'tj:P11');

-- Direction 0: Bogor (Botani Square) -> Blok M (12 stops, GTFS trip P11-R01, total 48.80 km, ~95.0 min)
WITH seq_dir0(stop_seq, ext_id, seg_km, cum_km, est_min) AS (
  VALUES
    ( 1, 'tj:B08181P',  0.00,  0.00,  0.0),
    ( 2, 'tj:B08174P',  5.84,  5.84, 12.0),
    ( 3, 'tj:B08175P',  3.86,  9.70,  7.5),
    ( 4, 'tj:B08177P',  0.06,  9.76,  1.0),
    ( 5, 'tj:B07103P',  5.58, 15.34, 10.5),
    ( 6, 'tj:B00248P', 13.19, 28.53, 22.0),
    ( 7, 'tj:G00737',  15.43, 43.96, 26.0),
    ( 8, 'tj:G00007',   0.73, 44.69,  2.5),
    ( 9, 'tj:G00582',   1.63, 46.32,  4.5),
    (10, 'tj:G00584',   0.94, 47.26,  3.0),
    (11, 'tj:G00083',   1.04, 48.30,  3.5),
    (12, 'tj:P00017',   0.50, 48.80,  2.5)
)
INSERT INTO route_stops (
  route_id, stop_id, direction_id, stop_sequence,
  distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev
)
SELECT r.id, s.id, 0, q.stop_seq, q.seg_km, q.cum_km, q.est_min
FROM seq_dir0 q
JOIN routes r ON r.external_id = 'tj:P11'
JOIN stops s ON s.external_id = q.ext_id;

-- Direction 1: Blok M -> Bogor (Botani Square) (10 stops, GTFS trip P11-R02, total 48.53 km, ~94.0 min)
WITH seq_dir1(stop_seq, ext_id, seg_km, cum_km, est_min) AS (
  VALUES
    ( 1, 'tj:P00017',   0.00,  0.00,  0.0),
    ( 2, 'tj:G00583',   0.81,  0.81,  3.5),
    ( 3, 'tj:G00581',   0.94,  1.75,  3.5),
    ( 4, 'tj:G00735',   2.40,  4.15,  6.5),
    ( 5, 'tj:G00418',   0.70,  4.85,  2.5),
    ( 6, 'tj:B00226P', 15.21, 20.06, 26.0),
    ( 7, 'tj:B07104P', 13.09, 33.15, 22.0),
    ( 8, 'tj:B08178P',  5.70, 38.85, 10.5),
    ( 9, 'tj:B08174P',  3.84, 42.69,  7.5),
    (10, 'tj:B08181P',  5.84, 48.53, 12.0)
)
INSERT INTO route_stops (
  route_id, stop_id, direction_id, stop_sequence,
  distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev
)
SELECT r.id, s.id, 1, q.stop_seq, q.seg_km, q.cum_km, q.est_min
FROM seq_dir1 q
JOIN routes r ON r.external_id = 'tj:P11'
JOIN stops s ON s.external_id = q.ext_id;

-- 4. Generate PostGIS transfer edges for the 9 new P11 stops (same thresholds as transfers_krl_tj.sql)
-- 4a. KRL <-> new TJ stops within 450 m
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT
  k.id AS from_stop_id,
  t.id AS to_stop_id,
  ROUND(ST_Distance(k.geom, t.geom))::int AS walk_distance_m,
  GREATEST(2.0, ROUND((ST_Distance(k.geom, t.geom) / 65.0)::numeric, 1)) AS walk_minutes,
  TRUE AS is_bidirectional,
  'Transit antarmoda KRL ' || k.name || ' <-> Halte TJ ' || t.name
FROM stops k
JOIN stops t
  ON k.mode = 'krl'
 AND t.mode = 'transjakarta'
 AND t.external_id IN (
   'tj:B08181P', 'tj:B08174P', 'tj:B08175P', 'tj:B08177P', 'tj:B08178P',
   'tj:B07103P', 'tj:B07104P', 'tj:B00248P', 'tj:B00226P'
 )
 AND k.is_active = TRUE
 AND t.is_active = TRUE
 AND ST_DWithin(k.geom, t.geom, 450)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

-- 4b. TJ <-> TJ same-hub transfers within 150 m involving any new P11 stop
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT
  LEAST(t1.id, t2.id) AS from_stop_id,
  GREATEST(t1.id, t2.id) AS to_stop_id,
  ROUND(ST_Distance(t1.geom, t2.geom))::int AS walk_distance_m,
  GREATEST(1.0, ROUND((ST_Distance(t1.geom, t2.geom) / 70.0)::numeric, 1)) AS walk_minutes,
  TRUE AS is_bidirectional,
  'Transit peron / koridor TransJakarta (' || t1.name || ' <-> ' || t2.name || ')'
FROM stops t1
JOIN stops t2
  ON t1.mode = 'transjakarta'
 AND t2.mode = 'transjakarta'
 AND t1.id < t2.id
 AND (
   t1.external_id IN (
     'tj:B08181P', 'tj:B08174P', 'tj:B08175P', 'tj:B08177P', 'tj:B08178P',
     'tj:B07103P', 'tj:B07104P', 'tj:B00248P', 'tj:B00226P'
   )
   OR t2.external_id IN (
     'tj:B08181P', 'tj:B08174P', 'tj:B08175P', 'tj:B08177P', 'tj:B08178P',
     'tj:B07103P', 'tj:B07104P', 'tj:B00248P', 'tj:B00226P'
   )
 )
 AND t1.is_active = TRUE
 AND t2.is_active = TRUE
 AND ST_DWithin(t1.geom, t2.geom, 150)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

-- 4c. Explicit intermodal feeder connection: Stasiun Bogor (KRL) <-> Botani Square (P11)
--     Actual PostGIS distance ~1,918 m (~25 min walk / short angkot ride along Jl. Ir. H. Juanda).
--     Enables Bogor <-> Blok M route planning to surface both KRL and TransJabodetabek P11 options.
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT
  k.id AS from_stop_id,
  t.id AS to_stop_id,
  ROUND(ST_Distance(k.geom, t.geom))::int AS walk_distance_m,
  25.0 AS walk_minutes,
  TRUE AS is_bidirectional,
  'Koneksi antarmoda Stasiun Bogor <-> Halte P11 Botani Square (angkot/jalan kaki ~1,9 km)'
FROM stops k
JOIN stops t
  ON k.external_id = 'krl:B26'
 AND t.external_id = 'tj:B08181P'
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

COMMIT;
