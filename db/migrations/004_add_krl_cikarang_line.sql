-- Migration 004: Add KRL Commuter Line Cikarang (Blue Line) routes, verified stops,
-- PostGIS-derived segment distances, and KRL <-> TransJakarta walking transfers (<= 450 m).
-- Sources documented in data/blue_line_sources.md (verified 2026-12-03).
-- Safe to run multiple times (idempotent).

BEGIN;

-- 1. Upsert Cikarang Line routes (Blue Line, code 'C', color '#0084D6')
--    Split into two operating corridors to satisfy UNIQUE (route_id, direction_id, stop_id)
--    without duplicating stops across the Jakarta inner loop:
--      (a) krl:cikarang-line       : Cikarang - Kampung Bandan via Manggarai (Full & Half Racket)
--      (b) krl:cikarang-line-senen : Cikarang - Kampung Bandan via Pasar Senen (dir 0 stops at Pasar Senen;
--                                    dir 1 clockwise passes through Pasar Senen per KAI Commuter ops)
INSERT INTO routes (external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
VALUES
  (
    'krl:cikarang-line',
    'C',
    'KRL Commuter Line Cikarang (Cikarang - Kampung Bandan via Manggarai)',
    'krl',
    '#0084D6',
    15.00,
    3.00,
    TRUE
  ),
  (
    'krl:cikarang-line-senen',
    'C',
    'KRL Commuter Line Cikarang (Cikarang - Kampung Bandan via Pasar Senen)',
    'krl',
    '#0084D6',
    17.00,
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

-- 2. Upsert 25 new Cikarang Line stations (OSM Nominatim verified 2026-12-03, cross-checked Wikidata P625).
--    Manggarai (C13) reuses existing stop krl:B09 (0 m match) to avoid duplicates and enable direct KRL transfers.
--    Stasiun Karet is omitted because it is closed 1 Sep - 31 Dec 2026 for Karet-BNI City integration.
INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active)
VALUES
  ('krl:C01', 'C01', 'Pondok Jati',         'krl', -6.209124, 106.862342, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4800675082"}'::jsonb, TRUE),
  ('krl:C02', 'C02', 'Kramat',              'krl', -6.193566, 106.856450, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4149249345"}'::jsonb, TRUE),
  ('krl:C03', 'C03', 'Gang Sentiong',       'krl', -6.186038, 106.850763, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4921653106"}'::jsonb, TRUE),
  ('krl:C04', 'C04', 'Pasar Senen',         'krl', -6.174423, 106.844574, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4849162195", "bus_transit": "Terminal Pasar Senen", "notes": "Hanya melayani arah Kampung Bandan (berlawanan arah jarum jam); kereta arah Bekasi/Cikarang melintas langsung"}'::jsonb, TRUE),
  ('krl:C05', 'C05', 'Kemayoran',           'krl', -6.161678, 106.841520, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4899822033"}'::jsonb, TRUE),
  ('krl:C06', 'C06', 'Rajawali',            'krl', -6.145087, 106.836813, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4963127710"}'::jsonb, TRUE),
  ('krl:C07', 'C07', 'Kampung Bandan',      'krl', -6.132702, 106.828488, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/5579655834", "notes": "Stasiun ujung/putar balik pola half-racket & full-racket; integrasi Lin Tanjung Priok"}'::jsonb, TRUE),
  ('krl:C08', 'C08', 'Angke',               'krl', -6.144737, 106.800779, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4961436159", "notes": "Sebagian perjalanan pola half-racket berakhir di sini"}'::jsonb, TRUE),
  ('krl:C09', 'C09', 'Duri',                'krl', -6.155281, 106.801325, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "way/1129992365", "notes": "Stasiun transit Lin Tangerang & Commuter Line Bandara Soekarno-Hatta"}'::jsonb, TRUE),
  ('krl:C10', 'C10', 'Tanah Abang',         'krl', -6.185713, 106.810894, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4836555990", "notes": "Stasiun transit Lin Rangkasbitung"}'::jsonb, TRUE),
  ('krl:C11', 'C11', 'BNI City',            'krl', -6.201594, 106.819717, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4908440160", "notes": "Melayani KRL Cikarang & KA Bandara; pengalihan naik-turun penumpang eks Stasiun Karet (1 Sep - 31 Des 2026)"}'::jsonb, TRUE),
  ('krl:C12', 'C12', 'Sudirman',            'krl', -6.202516, 106.823639, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "way/605550229", "notes": "Terintegrasi kawasan TOD Dukuh Atas (MRT, LRT Jabodebek, TransJakarta)"}'::jsonb, TRUE),
  ('krl:C14', 'C14', 'Matraman',            'krl', -6.212567, 106.859753, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/7764926504", "notes": "Dekat Halte TransJakarta Matraman Baru"}'::jsonb, TRUE),
  ('krl:C15', 'C15', 'Jatinegara',          'krl', -6.214925, 106.870339, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4797813240", "notes": "Titik percabangan jalur lingkar via Manggarai dan via Pasar Senen"}'::jsonb, TRUE),
  ('krl:C16', 'C16', 'Klender',             'krl', -6.213319, 106.899413, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4900932061"}'::jsonb, TRUE),
  ('krl:C17', 'C17', 'Buaran',              'krl', -6.215606, 106.923160, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/3865048155"}'::jsonb, TRUE),
  ('krl:C18', 'C18', 'Klender Baru',        'krl', -6.217659, 106.940183, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/4901690569"}'::jsonb, TRUE),
  ('krl:C19', 'C19', 'Cakung',              'krl', -6.219081, 106.952479, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/3865048788", "bus_transit": "Terminal Pulo Gebang"}'::jsonb, TRUE),
  ('krl:C20', 'C20', 'Kranji',              'krl', -6.224513, 106.979827, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/316743611"}'::jsonb, TRUE),
  ('krl:C21', 'C21', 'Bekasi',              'krl', -6.236214, 106.998744, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/3469731328", "notes": "Sebagian perjalanan berakhir di sini (perpendekan relasi)"}'::jsonb, TRUE),
  ('krl:C22', 'C22', 'Bekasi Timur',        'krl', -6.246795, 107.018105, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/5155429394", "bus_transit": "Terminal Bekasi"}'::jsonb, TRUE),
  ('krl:C23', 'C23', 'Tambun',              'krl', -6.258647, 107.055819, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "way/908259555", "notes": "Sebagian perjalanan berakhir di sini pada jadwal tertentu"}'::jsonb, TRUE),
  ('krl:C24', 'C24', 'Cibitung',            'krl', -6.261825, 107.083798, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/316744738"}'::jsonb, TRUE),
  ('krl:C25', 'C25', 'Metland Telagamurni', 'krl', -6.257474, 107.111227, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/5312478122"}'::jsonb, TRUE),
  ('krl:C26', 'C26', 'Cikarang',            'krl', -6.255314, 107.145073, '{"line": "cikarang", "distance_source": "postgis_estimated", "osm_ref": "node/11185037567", "notes": "Stasiun ujung timur (terminus); integrasi KA Lokal Walahar/Jatiluhur"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  mode = EXCLUDED.mode,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 3. Rebuild route_stops for both Cikarang Line routes with PostGIS-computed segment distances
DELETE FROM route_stops
WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN ('krl:cikarang-line', 'krl:cikarang-line-senen')
);

-- 3a. krl:cikarang-line — direction_id = 0 (Cikarang -> Kampung Bandan via Manggarai, 20 stops)
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    ( 1, 'krl:C26'),
    ( 2, 'krl:C25'),
    ( 3, 'krl:C24'),
    ( 4, 'krl:C23'),
    ( 5, 'krl:C22'),
    ( 6, 'krl:C21'),
    ( 7, 'krl:C20'),
    ( 8, 'krl:C19'),
    ( 9, 'krl:C18'),
    (10, 'krl:C17'),
    (11, 'krl:C16'),
    (12, 'krl:C15'),
    (13, 'krl:C14'),
    (14, 'krl:B09'), -- Manggarai (shared existing KRL Bogor Line hub)
    (15, 'krl:C12'),
    (16, 'krl:C11'),
    (17, 'krl:C10'),
    (18, 'krl:C09'),
    (19, 'krl:C08'),
    (20, 'krl:C07')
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
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:cikarang-line') r
ORDER BY d.stop_sequence;

-- 3b. krl:cikarang-line — direction_id = 1 (Kampung Bandan -> Cikarang via Manggarai, 20 stops)
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    ( 1, 'krl:C07'),
    ( 2, 'krl:C08'),
    ( 3, 'krl:C09'),
    ( 4, 'krl:C10'),
    ( 5, 'krl:C11'),
    ( 6, 'krl:C12'),
    ( 7, 'krl:B09'), -- Manggarai (shared existing KRL Bogor Line hub)
    ( 8, 'krl:C14'),
    ( 9, 'krl:C15'),
    (10, 'krl:C16'),
    (11, 'krl:C17'),
    (12, 'krl:C18'),
    (13, 'krl:C19'),
    (14, 'krl:C20'),
    (15, 'krl:C21'),
    (16, 'krl:C22'),
    (17, 'krl:C23'),
    (18, 'krl:C24'),
    (19, 'krl:C25'),
    (20, 'krl:C26')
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
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:cikarang-line') r
ORDER BY d.stop_sequence;

-- 3c. krl:cikarang-line-senen — direction_id = 0 (Cikarang -> Kampung Bandan via Pasar Senen, 19 stops)
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    ( 1, 'krl:C26'),
    ( 2, 'krl:C25'),
    ( 3, 'krl:C24'),
    ( 4, 'krl:C23'),
    ( 5, 'krl:C22'),
    ( 6, 'krl:C21'),
    ( 7, 'krl:C20'),
    ( 8, 'krl:C19'),
    ( 9, 'krl:C18'),
    (10, 'krl:C17'),
    (11, 'krl:C16'),
    (12, 'krl:C15'),
    (13, 'krl:C01'),
    (14, 'krl:C02'),
    (15, 'krl:C03'),
    (16, 'krl:C04'), -- Pasar Senen (stops counterclockwise toward Kampung Bandan)
    (17, 'krl:C05'),
    (18, 'krl:C06'),
    (19, 'krl:C07')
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
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:cikarang-line-senen') r
ORDER BY d.stop_sequence;

-- 3d. krl:cikarang-line-senen — direction_id = 1 (Kampung Bandan -> Cikarang via Pasar Senen corridor, 18 stops)
--     Pasar Senen (C04) is intentionally omitted in this direction (clockwise pass-through per KAI Commuter ops).
WITH seq(stop_sequence, stop_ext) AS (
  VALUES
    ( 1, 'krl:C07'),
    ( 2, 'krl:C06'),
    ( 3, 'krl:C05'),
    ( 4, 'krl:C03'), -- Passes through Pasar Senen (C04) without stopping
    ( 5, 'krl:C02'),
    ( 6, 'krl:C01'),
    ( 7, 'krl:C15'),
    ( 8, 'krl:C16'),
    ( 9, 'krl:C17'),
    (10, 'krl:C18'),
    (11, 'krl:C19'),
    (12, 'krl:C20'),
    (13, 'krl:C21'),
    (14, 'krl:C22'),
    (15, 'krl:C23'),
    (16, 'krl:C24'),
    (17, 'krl:C25'),
    (18, 'krl:C26')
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
CROSS JOIN (SELECT id FROM routes WHERE external_id = 'krl:cikarang-line-senen') r
ORDER BY d.stop_sequence;

-- 4. Generate intermodal KRL <-> TransJakarta walking transfers (<= 450 m) for the new Cikarang Line stations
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
 AND k.external_id LIKE 'krl:C%'
 AND t.mode = 'transjakarta'
 AND k.is_active = TRUE
 AND t.is_active = TRUE
 AND ST_DWithin(k.geom, t.geom, 450)
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

COMMIT;
