-- Starter seed for TransJakarta Koridor 1 & Koridor 4 (OSM Nominatim coordinates)
-- plus manual intermodal walking transfers connecting KRL Bogor Line to TransJakarta.
-- Idempotent (safe to re-run). Can be replaced/extended with full TUMI Data Hub GTFS via import_gtfs_tj.py.

BEGIN;

-- 1. Upsert TransJakarta starter corridors
INSERT INTO routes (external_id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
VALUES
  ('tj:starter-cor1', '1', 'TransJakarta Koridor 1 (Blok M - Kota)', 'transjakarta', '#0055A5', 8.0, 4.0, TRUE),
  ('tj:starter-cor4', '4', 'TransJakarta Koridor 4 (Manggarai - Dukuh Atas)', 'transjakarta', '#7C3AED', 10.0, 5.0, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  color_hex = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes = EXCLUDED.avg_stop_minutes,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 2. Upsert 8 key TransJakarta shelters (real OSM Nominatim coordinates)
INSERT INTO stops (external_id, code, name, mode, latitude, longitude, metadata, is_active)
VALUES
  ('tj:starter-kota', 'TJ1-KOTA', 'Halte TransJakarta Kota', 'transjakarta', -6.136855, 106.815088, '{"source":"osm_starter","corridors":["1"]}'::jsonb, TRUE),
  ('tj:starter-glodok', 'TJ1-GLD', 'Halte TransJakarta Glodok', 'transjakarta', -6.143420, 106.815169, '{"source":"osm_starter","corridors":["1"]}'::jsonb, TRUE),
  ('tj:starter-harmoni', 'TJ1-HRM', 'Halte TransJakarta Harmoni', 'transjakarta', -6.162370, 106.819813, '{"source":"osm_starter","corridors":["1"]}'::jsonb, TRUE),
  ('tj:starter-monas', 'TJ1-MNS', 'Halte TransJakarta Monas', 'transjakarta', -6.176122, 106.822860, '{"source":"osm_starter","corridors":["1"]}'::jsonb, TRUE),
  ('tj:starter-bhi', 'TJ1-BHI', 'Halte TransJakarta Bundaran HI', 'transjakarta', -6.193494, 106.823037, '{"source":"osm_starter","corridors":["1"]}'::jsonb, TRUE),
  ('tj:starter-dukuh-atas', 'TJ1-DKA', 'Halte TransJakarta Dukuh Atas', 'transjakarta', -6.204399, 106.823420, '{"source":"osm_starter","corridors":["1","4"]}'::jsonb, TRUE),
  ('tj:starter-blok-m', 'TJ1-BLM', 'Halte TransJakarta Blok M', 'transjakarta', -6.243312, 106.802000, '{"source":"osm_starter","corridors":["1"]}'::jsonb, TRUE),
  ('tj:starter-manggarai', 'TJ4-MRI', 'Halte TransJakarta Manggarai', 'transjakarta', -6.208882, 106.847395, '{"source":"osm_starter","corridors":["4"]}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  metadata = EXCLUDED.metadata,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- 3. Rebuild route_stops for starter TransJakarta corridors (both directions)
DELETE FROM route_stops
WHERE route_id IN (SELECT id FROM routes WHERE external_id IN ('tj:starter-cor1', 'tj:starter-cor4'));

-- Koridor 1 Direction 0: Kota -> Blok M
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT r.id, s.id, 0, v.seq, v.seg_km, v.cum_km
FROM routes r
JOIN (VALUES
  (1, 'tj:starter-kota',       0.00,  0.00),
  (2, 'tj:starter-glodok',     0.73,  0.73),
  (3, 'tj:starter-harmoni',    2.17,  2.90),
  (4, 'tj:starter-monas',      1.57,  4.47),
  (5, 'tj:starter-bhi',        1.93,  6.40),
  (6, 'tj:starter-dukuh-atas', 1.21,  7.61),
  (7, 'tj:starter-blok-m',     4.93, 12.54)
) AS v(seq, ext_id, seg_km, cum_km) ON TRUE
JOIN stops s ON s.external_id = v.ext_id
WHERE r.external_id = 'tj:starter-cor1';

-- Koridor 1 Direction 1: Blok M -> Kota
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT r.id, s.id, 1, v.seq, v.seg_km, v.cum_km
FROM routes r
JOIN (VALUES
  (1, 'tj:starter-blok-m',     0.00,  0.00),
  (2, 'tj:starter-dukuh-atas', 4.93,  4.93),
  (3, 'tj:starter-bhi',        1.21,  6.14),
  (4, 'tj:starter-monas',      1.93,  8.07),
  (5, 'tj:starter-harmoni',    1.57,  9.64),
  (6, 'tj:starter-glodok',     2.17, 11.81),
  (7, 'tj:starter-kota',       0.73, 12.54)
) AS v(seq, ext_id, seg_km, cum_km) ON TRUE
JOIN stops s ON s.external_id = v.ext_id
WHERE r.external_id = 'tj:starter-cor1';

-- Koridor 4 Direction 0: Manggarai -> Dukuh Atas
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT r.id, s.id, 0, v.seq, v.seg_km, v.cum_km
FROM routes r
JOIN (VALUES
  (1, 'tj:starter-manggarai',  0.00, 0.00),
  (2, 'tj:starter-dukuh-atas', 2.70, 2.70)
) AS v(seq, ext_id, seg_km, cum_km) ON TRUE
JOIN stops s ON s.external_id = v.ext_id
WHERE r.external_id = 'tj:starter-cor4';

-- Koridor 4 Direction 1: Dukuh Atas -> Manggarai
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km)
SELECT r.id, s.id, 1, v.seq, v.seg_km, v.cum_km
FROM routes r
JOIN (VALUES
  (1, 'tj:starter-dukuh-atas', 0.00, 0.00),
  (2, 'tj:starter-manggarai',  2.70, 2.70)
) AS v(seq, ext_id, seg_km, cum_km) ON TRUE
JOIN stops s ON s.external_id = v.ext_id
WHERE r.external_id = 'tj:starter-cor4';

-- 4. Upsert manual intermodal KRL <-> TransJakarta walking transfers
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT s1.id, s2.id, 100, 2.0, TRUE, 'Jalan kaki keluar pintu timur Stasiun Jakarta Kota ke Halte TransJakarta Kota'
FROM stops s1, stops s2
WHERE s1.external_id = 'krl:B01' AND s2.external_id = 'tj:starter-kota'
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT s1.id, s2.id, 315, 5.0, TRUE, 'Jalan kaki dari Stasiun Manggarai ke Halte TransJakarta Manggarai'
FROM stops s1, stops s2
WHERE s1.external_id = 'krl:B09' AND s2.external_id = 'tj:starter-manggarai'
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m = EXCLUDED.walk_distance_m,
  walk_minutes = EXCLUDED.walk_minutes,
  notes = EXCLUDED.notes;

COMMIT;
