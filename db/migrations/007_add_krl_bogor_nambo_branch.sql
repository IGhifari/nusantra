-- Migration 007: Add KRL Commuter Line Bogor — Nambo Branch (Red Line: Jakarta Kota - Citayam - Nambo),
-- 3 new verified stations (Pondok Rajeg, Cibinong, Nambo), reusing all 21 existing Jakarta Kota..Citayam stops,
-- and PostGIS KRL <-> TransJakarta transfers (<= 450 m).
-- Sources documented in data/nambo_branch_sources.md (verified 2026-12-03).
-- Safe to run multiple times (idempotent).

BEGIN;

-- 1. Upsert KRL Bogor Line Nambo branch route (Red Line, code 'B', color '#D62828', Gapeka 2026 headway 60 min)
INSERT INTO routes (external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
VALUES (
  'krl:bogor-line-nambo',
  'B',
  'KRL Commuter Line Bogor (Jakarta Kota - Nambo)',
  'krl',
  '#D62828',
  60.00,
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

-- 2. Upsert 3 new Nambo branch stations (OSM Nominatim verified 2026-12-03, cross-checked Wikidata P625).
--    Uses distinct branch codes B23N/B24N/B26N so they never collide with main Bogor branch B23/B24/B26.
--    Gunung Putri (Bb25) is excluded because it remains inactive / planned for reconstruction.
INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active)
VALUES
  ('krl:B23N', 'B23N', 'Pondok Rajeg', 'krl', -6.460783, 106.824296, '{"line": "bogor", "branch": "nambo", "distance_source": "postgis_estimated", "osm_ref": "node/1228345121", "notes": "Cabang Nambo Lin Bogor; direaktivasi dan beroperasi kembali sejak 19 Oktober 2024"}'::jsonb, TRUE),
  ('krl:B24N', 'B24N', 'Cibinong',     'krl', -6.464248, 106.852520, '{"line": "bogor", "branch": "nambo", "distance_source": "postgis_estimated", "osm_ref": "node/1228345128", "bus_transit": "Terminal Cibinong", "notes": "Cabang Nambo Lin Bogor; dekat Terminal Bus Cibinong"}'::jsonb, TRUE),
  ('krl:B26N', 'B26N', 'Nambo',        'krl', -6.466282, 106.906269, '{"line": "bogor", "branch": "nambo", "distance_source": "postgis_estimated", "osm_ref": "node/1228345071", "notes": "Stasiun ujung cabang Nambo Lin Bogor (terminus)"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 3. Rebuild route_stops for KRL Bogor Line Nambo branch (both directions, 24 stops each).
--    Shared Jakarta Kota..Citayam (B01..B22) segments copy exact distance_from_prev_km from krl:bogor-line;
--    the 3 Nambo branch segments compute distance_from_prev_km via PostGIS ST_Distance.
DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'krl:bogor-line-nambo');

-- 3a. direction_id = 0 (Jakarta Kota -> Citayam -> Nambo, 24 stops)
WITH main_trunk AS (
  SELECT
    rs.stop_sequence,
    rs.stop_id,
    rs.distance_from_prev_km AS seg_km
  FROM route_stops rs
  JOIN routes r ON r.id = rs.route_id
  WHERE r.external_id = 'krl:bogor-line'
    AND rs.direction_id = 0
    AND rs.stop_sequence <= 21 -- B01 Jakarta Kota through B22 Citayam
),
branch_seq(stop_sequence, stop_ext, prev_ext) AS (
  VALUES
    (22, 'krl:B23N', 'krl:B22'),
    (23, 'krl:B24N', 'krl:B23N'),
    (24, 'krl:B26N', 'krl:B24N')
),
branch_segs AS (
  SELECT
    b.stop_sequence,
    s.id AS stop_id,
    ROUND((ST_Distance(p.geom, s.geom) / 1000.0)::numeric, 2) AS seg_km
  FROM branch_seq b
  JOIN stops s ON s.external_id = b.stop_ext
  JOIN stops p ON p.external_id = b.prev_ext
),
all_segs AS (
  SELECT stop_sequence, stop_id, seg_km FROM main_trunk
  UNION ALL
  SELECT stop_sequence, stop_id, seg_km FROM branch_segs
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT
  r.id,
  a.stop_id,
  0,
  a.stop_sequence,
  a.seg_km,
  SUM(a.seg_km) OVER (ORDER BY a.stop_sequence)
FROM all_segs a
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:bogor-line-nambo') r
ORDER BY a.stop_sequence;

-- 3b. direction_id = 1 (Nambo -> Citayam -> Jakarta Kota, 24 stops)
WITH dir0 AS (
  SELECT
    rs.stop_sequence AS d0_seq,
    rs.stop_id,
    rs.distance_from_prev_km AS d0_seg_km
  FROM route_stops rs
  JOIN routes r ON r.id = rs.route_id
  WHERE r.external_id = 'krl:bogor-line-nambo'
    AND rs.direction_id = 0
),
rev AS (
  SELECT
    (25 - d0_seq) AS stop_sequence,
    stop_id,
    COALESCE(LEAD(d0_seg_km) OVER (ORDER BY d0_seq), 0.00) AS seg_km
  FROM dir0
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT
  r.id,
  rv.stop_id,
  1,
  rv.stop_sequence,
  rv.seg_km,
  SUM(rv.seg_km) OVER (ORDER BY rv.stop_sequence)
FROM rev rv
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:bogor-line-nambo') r
ORDER BY rv.stop_sequence;

-- 4. Generate intermodal KRL <-> TransJakarta walking transfers (<= 450 m) for the 3 new Nambo branch stations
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
 AND k.external_id IN ('krl:B23N', 'krl:B24N', 'krl:B26N')
 AND t.mode = 'transjakarta'
 AND k.is_active = TRUE
 AND t.is_active = TRUE
 AND ST_DWithin(k.geom, t.geom, 450)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

COMMIT;
