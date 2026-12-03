-- Migration 008: Add KRL Commuter Line Tanjung Priok (Pink Line) and KA Bandara Soekarno-Hatta (Basoetta),
-- 4 new verified stations (Ancol, Jakarta International Stadium, Tanjung Priok, Bandara Soekarno-Hatta),
-- reusing all shared KRL hub stops, plus PostGIS KRL <-> TransJakarta transfers (<= 450 m).
-- Sources documented in data/pink_basoetta_sources.md (verified 2026-12-03).
-- Safe to run multiple times (idempotent).

BEGIN;

-- 1. Upsert Pink Line (Tanjung Priok) and KA Bandara Soekarno-Hatta (Basoetta) routes
INSERT INTO routes (external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
VALUES
  (
    'krl:tanjung-priok-line',
    'TP',
    'KRL Commuter Line Tanjung Priok (Jakarta Kota - Tanjung Priok)',
    'krl',
    '#DB2777',
    30.00,
    3.00,
    TRUE
  ),
  (
    'krl:basoetta',
    'A',
    'KA Bandara Soekarno-Hatta (Manggarai - Bandara SHIA)',
    'krl',
    '#2D2A70',
    30.00,
    9.00,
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

-- 2. Upsert 4 new verified stations (OSM Nominatim verified 2026-12-03, cross-checked Wikidata P625).
--    Shared hubs reused without duplicates:
--      Pink Line  : Jakarta Kota (krl:B01), Kampung Bandan (krl:C07)
--      KA Bandara : Manggarai (krl:B09), BNI City (krl:C11), Duri (krl:C09), Rawa Buaya (krl:T06), Batu Ceper (krl:T09)
INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active)
VALUES
  ('krl:TP03', 'TP03', 'Ancol',                         'krl', -6.128115, 106.845137, '{"line": "tanjung_priok", "distance_source": "postgis_estimated", "osm_ref": "node/5124126895"}'::jsonb, TRUE),
  ('krl:TP04', 'TP04', 'Jakarta International Stadium', 'krl', -6.122963, 106.860816, '{"line": "tanjung_priok", "distance_source": "postgis_estimated", "osm_ref": "way/1527894677", "notes": "Beroperasi sejak Juni 2026; hanya melayani arah Jakarta Kota (arah Tanjung Priok melintas langsung)"}'::jsonb, TRUE),
  ('krl:TP05', 'TP05', 'Tanjung Priok',                 'krl', -6.110691, 106.881498, '{"line": "tanjung_priok", "distance_source": "postgis_estimated", "osm_ref": "node/5023480157", "bus_transit": "Terminal Tanjung Priok", "notes": "Stasiun ujung Pink Line; integrasi Halte TJ & Terminal Tanjung Priok"}'::jsonb, TRUE),
  ('krl:A05',  'A05',  'Bandara Soekarno-Hatta',        'krl', -6.127402, 106.652188, '{"line": "basoetta", "distance_source": "postgis_estimated", "osm_ref": "way/475871027", "notes": "Stasiun ujung KA Bandara Soekarno-Hatta (SHIA); terhubung Skytrain Kalayang ke Terminal 1, 2, dan 3"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 3. Rebuild route_stops for Pink Line & KA Bandara
DELETE FROM route_stops
WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN ('krl:tanjung-priok-line', 'krl:basoetta')
);

-- 3a. Pink Line — direction_id = 0 (Jakarta Kota -> Tanjung Priok, 4 stops; passes through JIS per KAI Commuter ops)
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    (1, 'krl:B01'),  -- Jakarta Kota (existing)
    (2, 'krl:C07'),  -- Kampung Bandan (existing)
    (3, 'krl:TP03'), -- Ancol
    (4, 'krl:TP05')  -- Tanjung Priok (passes through JIS TP04 eastbound)
),
pts AS (
  SELECT seq.stop_sequence, s.id AS stop_id, s.geom, LAG(s.geom) OVER (ORDER BY seq.stop_sequence) AS prev_geom
  FROM seq JOIN stops s ON s.external_id = seq.stop_ext
),
dists AS (
  SELECT stop_sequence, stop_id, COALESCE(ROUND((ST_Distance(prev_geom, geom) / 1000.0)::numeric, 2), 0.00) AS seg_km
  FROM pts
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT r.id, d.stop_id, 0, d.stop_sequence, d.seg_km, SUM(d.seg_km) OVER (ORDER BY d.stop_sequence)
FROM dists d CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:tanjung-priok-line') r
ORDER BY d.stop_sequence;

-- 3b. Pink Line — direction_id = 1 (Tanjung Priok -> Jakarta Kota, 5 stops; stops at JIS TP04 westbound)
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    (1, 'krl:TP05'), -- Tanjung Priok
    (2, 'krl:TP04'), -- Jakarta International Stadium (one-way westbound stop)
    (3, 'krl:TP03'), -- Ancol
    (4, 'krl:C07'),  -- Kampung Bandan (existing)
    (5, 'krl:B01')   -- Jakarta Kota (existing)
),
pts AS (
  SELECT seq.stop_sequence, s.id AS stop_id, s.geom, LAG(s.geom) OVER (ORDER BY seq.stop_sequence) AS prev_geom
  FROM seq JOIN stops s ON s.external_id = seq.stop_ext
),
dists AS (
  SELECT stop_sequence, stop_id, COALESCE(ROUND((ST_Distance(prev_geom, geom) / 1000.0)::numeric, 2), 0.00) AS seg_km
  FROM pts
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT r.id, d.stop_id, 1, d.stop_sequence, d.seg_km, SUM(d.seg_km) OVER (ORDER BY d.stop_sequence)
FROM dists d CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:tanjung-priok-line') r
ORDER BY d.stop_sequence;

-- 3c. KA Bandara Basoetta — direction_id = 0 (Manggarai -> Bandara Soekarno-Hatta, 6 stops, realistic ~48 min ride)
WITH seq(stop_sequence, stop_ext, est_min) AS (
  VALUES
    (1, 'krl:B09',  0.00), -- Manggarai (existing)
    (2, 'krl:C11',  7.00), -- BNI City (existing)
    (3, 'krl:C09', 10.00), -- Duri (existing)
    (4, 'krl:T06', 11.00), -- Rawa Buaya (existing)
    (5, 'krl:T09',  9.00), -- Batu Ceper (existing)
    (6, 'krl:A05', 11.00)  -- Bandara Soekarno-Hatta
),
pts AS (
  SELECT seq.stop_sequence, seq.est_min, s.id AS stop_id, s.geom, LAG(s.geom) OVER (ORDER BY seq.stop_sequence) AS prev_geom
  FROM seq JOIN stops s ON s.external_id = seq.stop_ext
),
dists AS (
  SELECT stop_sequence, stop_id, est_min, COALESCE(ROUND((ST_Distance(prev_geom, geom) / 1000.0)::numeric, 2), 0.00) AS seg_km
  FROM pts
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, d.stop_id, 0, d.stop_sequence, d.seg_km, SUM(d.seg_km) OVER (ORDER BY d.stop_sequence), d.est_min
FROM dists d CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:basoetta') r
ORDER BY d.stop_sequence;

-- 3d. KA Bandara Basoetta — direction_id = 1 (Bandara Soekarno-Hatta -> Manggarai, 6 stops, realistic ~48 min ride)
WITH seq(stop_sequence, stop_ext, est_min) AS (
  VALUES
    (1, 'krl:A05',  0.00), -- Bandara Soekarno-Hatta
    (2, 'krl:T09', 11.00), -- Batu Ceper (existing)
    (3, 'krl:T06',  9.00), -- Rawa Buaya (existing)
    (4, 'krl:C09', 11.00), -- Duri (existing)
    (5, 'krl:C11', 10.00), -- BNI City (existing)
    (6, 'krl:B09',  7.00)  -- Manggarai (existing)
),
pts AS (
  SELECT seq.stop_sequence, seq.est_min, s.id AS stop_id, s.geom, LAG(s.geom) OVER (ORDER BY seq.stop_sequence) AS prev_geom
  FROM seq JOIN stops s ON s.external_id = seq.stop_ext
),
dists AS (
  SELECT stop_sequence, stop_id, est_min, COALESCE(ROUND((ST_Distance(prev_geom, geom) / 1000.0)::numeric, 2), 0.00) AS seg_km
  FROM pts
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, d.stop_id, 1, d.stop_sequence, d.seg_km, SUM(d.seg_km) OVER (ORDER BY d.stop_sequence), d.est_min
FROM dists d CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:basoetta') r
ORDER BY d.stop_sequence;

-- 4. Generate intermodal KRL <-> TransJakarta walking transfers (<= 450 m) for the 4 new stations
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
 AND k.external_id IN ('krl:TP03', 'krl:TP04', 'krl:TP05', 'krl:A05')
 AND t.mode = 'transjakarta'
 AND k.is_active = TRUE
 AND t.is_active = TRUE
 AND ST_DWithin(k.geom, t.geom, 450)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

COMMIT;
