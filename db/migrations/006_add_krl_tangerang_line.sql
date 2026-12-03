-- Migration 006: Add KRL Commuter Line Tangerang (Brown Line) route, 10 new verified stops
-- (reusing existing Duri krl:C09), PostGIS-derived segment distances, and KRL <-> TJ transfers (<= 450 m).
-- Sources documented in data/brown_line_sources.md (verified 2026-12-03).
-- Safe to run multiple times (idempotent).

BEGIN;

-- 1. Upsert KRL Tangerang Line route (Brown Line, code 'T', color '#964B00', Gapeka 2026 avg headway 18 min)
INSERT INTO routes (external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
VALUES (
  'krl:tangerang-line',
  'T',
  'KRL Commuter Line Tangerang (Duri - Tangerang)',
  'krl',
  '#964B00',
  18.00,
  3.00,
  TRUE
)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  color_hex = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 2. Upsert 10 new Tangerang Line stations (OSM Nominatim verified 2026-12-03, cross-checked Wikidata P625).
--    Duri (T01) reuses existing stop krl:C09 (0 m match) for direct Tangerang <-> Cikarang KRL transfers.
INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active)
VALUES
  ('krl:T02', 'T02', 'Grogol',       'krl', -6.162035, 106.789610, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "node/5047494890", "notes": "Dekat Halte TransJakarta Kali Grogol (Koridor 9)"}'::jsonb, TRUE),
  ('krl:T03', 'T03', 'Pesing',       'krl', -6.161252, 106.771908, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "node/4149368915"}'::jsonb, TRUE),
  ('krl:T04', 'T04', 'Taman Kota',   'krl', -6.158627, 106.756573, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "node/5070875099", "notes": "Dekat Halte TransJakarta Taman Kota (Koridor 3)"}'::jsonb, TRUE),
  ('krl:T05', 'T05', 'Bojong Indah', 'krl', -6.160214, 106.736134, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "node/11201927617"}'::jsonb, TRUE),
  ('krl:T06', 'T06', 'Rawa Buaya',   'krl', -6.162744, 106.722754, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "node/5033751697", "notes": "Stasiun pemberhentian Commuter Line Bandara Soekarno-Hatta"}'::jsonb, TRUE),
  ('krl:T07', 'T07', 'Kalideres',    'krl', -6.165966, 106.703728, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "node/4905517383"}'::jsonb, TRUE),
  ('krl:T08', 'T08', 'Poris',        'krl', -6.169735, 106.680752, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "node/4149415299"}'::jsonb, TRUE),
  ('krl:T09', 'T09', 'Batu Ceper',   'krl', -6.172027, 106.665287, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "node/9201422096", "bus_transit": "Terminal Poris Plawad", "notes": "Integrasi Commuter Line Bandara Soekarno-Hatta & Terminal Poris Plawad"}'::jsonb, TRUE),
  ('krl:T10', 'T10', 'Tanah Tinggi', 'krl', -6.175170, 106.646710, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "node/316739060"}'::jsonb, TRUE),
  ('krl:T11', 'T11', 'Tangerang',    'krl', -6.176753, 106.631991, '{"line": "tangerang", "distance_source": "postgis_estimated", "osm_ref": "way/787308981", "notes": "Stasiun ujung barat (terminus)"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 3. Rebuild route_stops for KRL Tangerang Line (both directions, PostGIS-computed segment distances)
DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'krl:tangerang-line');

-- 3a. direction_id = 0 (Duri -> Tangerang, 11 stops)
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    ( 1, 'krl:C09'), -- Duri (shared existing KRL Cikarang Line hub, T01)
    ( 2, 'krl:T02'),
    ( 3, 'krl:T03'),
    ( 4, 'krl:T04'),
    ( 5, 'krl:T05'),
    ( 6, 'krl:T06'),
    ( 7, 'krl:T07'),
    ( 8, 'krl:T08'),
    ( 9, 'krl:T09'),
    (10, 'krl:T10'),
    (11, 'krl:T11')
),
pts AS (
  SELECT
    seq.stop_sequence,
    s.id AS stop_id,
    s.geom,
    LAG(s.geom) OVER (ORDER BY seq.stop_sequence) AS prev_geom
  FROM seq
  JOIN stops s ON s.external_id = seq.stop_ext
),
dists AS (
  SELECT
    stop_sequence,
    stop_id,
    COALESCE(ROUND((ST_Distance(prev_geom, geom) / 1000.0)::numeric, 2), 0.00) AS seg_km
  FROM pts
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT
  r.id,
  d.stop_id,
  0,
  d.stop_sequence,
  d.seg_km,
  SUM(d.seg_km) OVER (ORDER BY d.stop_sequence)
FROM dists d
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:tangerang-line') r
ORDER BY d.stop_sequence;

-- 3b. direction_id = 1 (Tangerang -> Duri, 11 stops)
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    ( 1, 'krl:T11'),
    ( 2, 'krl:T10'),
    ( 3, 'krl:T09'),
    ( 4, 'krl:T08'),
    ( 5, 'krl:T07'),
    ( 6, 'krl:T06'),
    ( 7, 'krl:T05'),
    ( 8, 'krl:T04'),
    ( 9, 'krl:T03'),
    (10, 'krl:T02'),
    (11, 'krl:C09') -- Duri (shared existing KRL Cikarang Line hub, T01)
),
pts AS (
  SELECT
    seq.stop_sequence,
    s.id AS stop_id,
    s.geom,
    LAG(s.geom) OVER (ORDER BY seq.stop_sequence) AS prev_geom
  FROM seq
  JOIN stops s ON s.external_id = seq.stop_ext
),
dists AS (
  SELECT
    stop_sequence,
    stop_id,
    COALESCE(ROUND((ST_Distance(prev_geom, geom) / 1000.0)::numeric, 2), 0.00) AS seg_km
  FROM pts
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT
  r.id,
  d.stop_id,
  1,
  d.stop_sequence,
  d.seg_km,
  SUM(d.seg_km) OVER (ORDER BY d.stop_sequence)
FROM dists d
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:tangerang-line') r
ORDER BY d.stop_sequence;

-- 4. Generate intermodal KRL <-> TransJakarta walking transfers (<= 450 m) for the new Tangerang Line stations
--    using the exact same PostGIS logic and max distance as db/seeds/transfers_krl_tj.sql.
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
 AND k.external_id LIKE 'krl:T%'
 AND t.mode = 'transjakarta'
 AND k.is_active = TRUE
 AND t.is_active = TRUE
 AND ST_DWithin(k.geom, t.geom, 450)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

COMMIT;
