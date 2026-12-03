-- Migration 005: Add KRL Commuter Line Rangkasbitung (Green Line) route, 19 new verified stops
-- (reusing existing Tanah Abang krl:C10), PostGIS-derived segment distances, and KRL <-> TJ transfers (<= 450 m).
-- Sources documented in data/green_line_sources.md (verified 2026-12-03).
-- Safe to run multiple times (idempotent).

BEGIN;

-- 1. Upsert KRL Rangkasbitung Line route (Green Line, code 'R', color '#15803D', Gapeka 2026 headway 10 min)
INSERT INTO routes (external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
VALUES (
  'krl:rangkasbitung-line',
  'R',
  'KRL Commuter Line Rangkasbitung (Tanah Abang - Rangkasbitung)',
  'krl',
  '#15803D',
  10.00,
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

-- 2. Upsert 19 new Rangkasbitung Line stations (OSM Nominatim verified 2026-12-03, cross-checked Wikidata P625).
--    Tanah Abang (R01) reuses existing stop krl:C10 (0 m match) for direct Rangkasbitung <-> Cikarang KRL transfers.
--    Includes Stasiun Jatake (R11, operational since 28 Jan 2026). Planned stations R13 & R17 are excluded.
INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active)
VALUES
  ('krl:R02', 'R02', 'Palmerah',       'krl', -6.207920, 106.797232, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/4877432803"}'::jsonb, TRUE),
  ('krl:R03', 'R03', 'Kebayoran',      'krl', -6.237230, 106.782534, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/5070781613", "notes": "Terhubung jembatan penyeberangan ke Halte TransJakarta Kebayoran (Koridor 8) & Velbak (Koridor 13)"}'::jsonb, TRUE),
  ('krl:R04', 'R04', 'Pondok Ranji',   'krl', -6.276683, 106.744693, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/318718577"}'::jsonb, TRUE),
  ('krl:R05', 'R05', 'Jurangmangu',    'krl', -6.288582, 106.729146, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/318720710"}'::jsonb, TRUE),
  ('krl:R06', 'R06', 'Sudimara',       'krl', -6.296844, 106.712647, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/316848964"}'::jsonb, TRUE),
  ('krl:R07', 'R07', 'Rawa Buntu',     'krl', -6.314884, 106.676152, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/5459945761"}'::jsonb, TRUE),
  ('krl:R08', 'R08', 'Serpong',        'krl', -6.320153, 106.665584, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/4152468605", "notes": "Sebagian perjalanan berakhir di sini (perpendekan relasi)"}'::jsonb, TRUE),
  ('krl:R09', 'R09', 'Cisauk',         'krl', -6.324445, 106.641626, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/7249140957", "bus_transit": "Terminal Intermoda BSD"}'::jsonb, TRUE),
  ('krl:R10', 'R10', 'Cicayur',        'krl', -6.329549, 106.618935, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "way/459201811"}'::jsonb, TRUE),
  ('krl:R11', 'R11', 'Jatake',         'krl', -6.334549, 106.606564, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "way/631439998", "notes": "Stasiun baru beroperasi sejak 28 Januari 2026 (KM 37+045, kawasan BSD City / Pagedangan)"}'::jsonb, TRUE),
  ('krl:R12', 'R12', 'Parung Panjang', 'krl', -6.344259, 106.569953, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "way/631722826", "notes": "Sebagian perjalanan berakhir di sini (perpendekan relasi)"}'::jsonb, TRUE),
  ('krl:R14', 'R14', 'Cilejit',        'krl', -6.354359, 106.509577, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "way/481748444"}'::jsonb, TRUE),
  ('krl:R15', 'R15', 'Daru',           'krl', -6.338042, 106.492412, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "way/503921497"}'::jsonb, TRUE),
  ('krl:R16', 'R16', 'Tenjo',          'krl', -6.327318, 106.461659, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/1191930466"}'::jsonb, TRUE),
  ('krl:R18', 'R18', 'Tigaraksa',      'krl', -6.328836, 106.434060, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/1191729437", "notes": "Sebagian perjalanan berakhir di sini (perpendekan relasi)"}'::jsonb, TRUE),
  ('krl:R19', 'R19', 'Cikoya',         'krl', -6.335569, 106.411783, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "way/502638410"}'::jsonb, TRUE),
  ('krl:R20', 'R20', 'Maja',           'krl', -6.332282, 106.396373, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "relation/20292169"}'::jsonb, TRUE),
  ('krl:R21', 'R21', 'Citeras',        'krl', -6.335058, 106.332669, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "node/3888886416"}'::jsonb, TRUE),
  ('krl:R22', 'R22', 'Rangkasbitung',  'krl', -6.352639, 106.251112, '{"line": "rangkasbitung", "distance_source": "postgis_estimated", "osm_ref": "way/998224047", "notes": "Stasiun ujung barat (terminus); integrasi Commuter Line Merak"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 3. Rebuild route_stops for KRL Rangkasbitung Line (both directions, PostGIS-computed segment distances)
DELETE FROM route_stops
WHERE route_id = (SELECT id FROM routes WHERE external_id = 'krl:rangkasbitung-line');

-- 3a. direction_id = 0 (Tanah Abang -> Rangkasbitung, 20 stops)
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    ( 1, 'krl:C10'), -- Tanah Abang (shared existing KRL Cikarang Line hub, R01)
    ( 2, 'krl:R02'),
    ( 3, 'krl:R03'),
    ( 4, 'krl:R04'),
    ( 5, 'krl:R05'),
    ( 6, 'krl:R06'),
    ( 7, 'krl:R07'),
    ( 8, 'krl:R08'),
    ( 9, 'krl:R09'),
    (10, 'krl:R10'),
    (11, 'krl:R11'),
    (12, 'krl:R12'),
    (13, 'krl:R14'),
    (14, 'krl:R15'),
    (15, 'krl:R16'),
    (16, 'krl:R18'),
    (17, 'krl:R19'),
    (18, 'krl:R20'),
    (19, 'krl:R21'),
    (20, 'krl:R22')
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
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:rangkasbitung-line') r
ORDER BY d.stop_sequence;

-- 3b. direction_id = 1 (Rangkasbitung -> Tanah Abang, 20 stops)
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    ( 1, 'krl:R22'),
    ( 2, 'krl:R21'),
    ( 3, 'krl:R20'),
    ( 4, 'krl:R19'),
    ( 5, 'krl:R18'),
    ( 6, 'krl:R16'),
    ( 7, 'krl:R15'),
    ( 8, 'krl:R14'),
    ( 9, 'krl:R12'),
    (10, 'krl:R11'),
    (11, 'krl:R10'),
    (12, 'krl:R09'),
    (13, 'krl:R08'),
    (14, 'krl:R07'),
    (15, 'krl:R06'),
    (16, 'krl:R05'),
    (17, 'krl:R04'),
    (18, 'krl:R03'),
    (19, 'krl:R02'),
    (20, 'krl:C10') -- Tanah Abang (shared existing KRL Cikarang Line hub, R01)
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
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:rangkasbitung-line') r
ORDER BY d.stop_sequence;

-- 4. Generate intermodal KRL <-> TransJakarta walking transfers (<= 450 m) for the new Rangkasbitung Line stations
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
 AND k.external_id LIKE 'krl:R%'
 AND t.mode = 'transjakarta'
 AND k.is_active = TRUE
 AND t.is_active = TRUE
 AND ST_DWithin(k.geom, t.geom, 450)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

COMMIT;
