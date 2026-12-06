-- Migration 022: Connect Jabodetabek <-> Bandung Raya via Purwakarta - Padalarang link
--   Commuter Line Garut / Purwakarta-Padalarang (CG): 10 OSM-verified stations,
--   reference flat fare Rp8.000 (fare_estimated=true), 04:25-22:15 WIB (2-3 trips PP/day),
--   cross-region transfer at Purwakarta (CG01 <-> LW10) and Padalarang (CG10 <-> PDL).
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-06 (see data/bandung_raya_sources.md):
--   - Coordinates: OpenStreetMap Nominatim (ODbL 1.0)
--   - Operations & fares: KAI Commuter Wilayah 2 Bandung (Gapeka 2026)

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Fare (mode = ka_lokal, region_code = bandung_raya, reference Rp8.000)
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'BDG-KA-PURWAKARTA', 'ka_lokal', 'bandung_raya',
    'Commuter Line Garut (Purwakarta – Padalarang)', 'flat',
    8000, NULL, 0, NULL, 8000,
    '04:25-22:15', DATE '2024-01-01', NULL, TRUE,
    'Tarif acuan Commuter Line Garut ruas Purwakarta–Padalarang Rp8.000 (kisaran Rp7.000–Rp8.000 tergantung relasi penuh/sub-relasi; 2–3 perjalanan PP/hari via Access by KAI). Non-JakLingko.'
  )
ON CONFLICT (code) DO UPDATE SET
  mode             = EXCLUDED.mode,
  region_code      = EXCLUDED.region_code,
  service_name     = EXCLUDED.service_name,
  scheme           = EXCLUDED.scheme,
  base_fare_idr    = EXCLUDED.base_fare_idr,
  base_distance_km = EXCLUDED.base_distance_km,
  step_fare_idr    = EXCLUDED.step_fare_idr,
  step_distance_km = EXCLUDED.step_distance_km,
  max_fare_idr     = EXCLUDED.max_fare_idr,
  active_hours     = EXCLUDED.active_hours,
  valid_from       = EXCLUDED.valid_from,
  valid_to         = EXCLUDED.valid_to,
  is_active        = EXCLUDED.is_active,
  notes            = EXCLUDED.notes,
  updated_at       = NOW();

-- ---------------------------------------------------------------------------
-- 2. Stops: Purwakarta - Padalarang (10 OSM-verified stations, bandung_raya)
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('bdg:ka:CG01', 'CG01', 'Purwakarta (Lintas Garut)', 'ka_lokal', 'bandung_raya', -6.552780, 107.446532, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/6483392223","distance_source":"haversine_osm","notes":"Simpul lintas wilayah ke Commuter Line Walahar (LW10)"}'::jsonb, TRUE),
  ('bdg:ka:CG02', 'CG02', 'Ciganea', 'ka_lokal', 'bandung_raya', -6.573442, 107.430761, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/7835804491","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CG03', 'CG03', 'Sukatani', 'ka_lokal', 'bandung_raya', -6.610825, 107.408464, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/1228291442","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CG04', 'CG04', 'Plered', 'ka_lokal', 'bandung_raya', -6.640929, 107.391308, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/1227377761","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CG05', 'CG05', 'Cikadongdong', 'ka_lokal', 'bandung_raya', -6.715510, 107.390829, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/1227377934","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CG06', 'CG06', 'Rendeh', 'ka_lokal', 'bandung_raya', -6.736222, 107.398553, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/1227320043","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CG07', 'CG07', 'Maswati', 'ka_lokal', 'bandung_raya', -6.760834, 107.408973, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/1227320035","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CG08', 'CG08', 'Sasaksaat', 'ka_lokal', 'bandung_raya', -6.780158, 107.431989, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/7835804895","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CG09', 'CG09', 'Cilame', 'ka_lokal', 'bandung_raya', -6.803314, 107.463446, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/7835804291","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CG10', 'CG10', 'Padalarang (Lintas Garut)', 'ka_lokal', 'bandung_raya', -6.842265, 107.496909, '{"operator":"kai_commuter","line":"garut_purwakarta","osm_id":"node/10693460259","distance_source":"haversine_osm","notes":"Transit antar-peron ke Commuter Line Bandung Raya (PDL)"}'::jsonb, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code        = EXCLUDED.code,
  name        = EXCLUDED.name,
  mode        = EXCLUDED.mode,
  region_code = EXCLUDED.region_code,
  latitude    = EXCLUDED.latitude,
  longitude   = EXCLUDED.longitude,
  metadata    = EXCLUDED.metadata,
  is_active   = EXCLUDED.is_active,
  updated_at  = NOW();

-- ---------------------------------------------------------------------------
-- 3. Route (1 bidirectional ka_lokal route in bandung_raya)
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('bdg:ka:purwakarta-padalarang', 'CG', 'Commuter Line Garut (Purwakarta – Padalarang)', 'ka_lokal', 'bandung_raya', '#1D4ED8', 60.00, 12.79, TRUE)
ON CONFLICT (external_id) DO UPDATE SET
  code                = EXCLUDED.code,
  name                = EXCLUDED.name,
  mode                = EXCLUDED.mode,
  region_code         = EXCLUDED.region_code,
  color_hex           = EXCLUDED.color_hex,
  avg_headway_minutes = EXCLUDED.avg_headway_minutes,
  avg_stop_minutes    = EXCLUDED.avg_stop_minutes,
  is_active           = EXCLUDED.is_active,
  updated_at          = NOW();

-- ---------------------------------------------------------------------------
-- 4. Route Stops (20 bidirectional entries; ~115.1 min total, 38.62 km Haversine)
-- ---------------------------------------------------------------------------
WITH seed_route_stops (route_ext_id, stop_ext_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev) AS (
  VALUES
    -- CG Direction 0: Purwakarta -> Padalarang
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG01', 0,  1, 0.00,  0.00,  0.00),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG02', 0,  2, 2.88,  2.88,  9.20),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG03', 0,  3, 4.83,  7.71, 14.10),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG04', 0,  4, 3.85, 11.56, 11.70),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG05', 0,  5, 8.29, 19.85, 22.80),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG06', 0,  6, 2.46, 22.31,  8.20),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG07', 0,  7, 2.97, 25.28,  9.50),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG08', 0,  8, 3.33, 28.61, 10.40),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG09', 0,  9, 4.32, 32.93, 12.90),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG10', 0, 10, 5.69, 38.62, 16.30),
    -- CG Direction 1: Padalarang -> Purwakarta
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG10', 1,  1, 0.00,  0.00,  0.00),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG09', 1,  2, 5.69,  5.69, 16.30),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG08', 1,  3, 4.32, 10.01, 12.90),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG07', 1,  4, 3.33, 13.34, 10.40),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG06', 1,  5, 2.97, 16.31,  9.50),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG05', 1,  6, 2.46, 18.77,  8.20),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG04', 1,  7, 8.29, 27.06, 22.80),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG03', 1,  8, 3.85, 30.91, 11.70),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG02', 1,  9, 4.83, 35.74, 14.10),
    ('bdg:ka:purwakarta-padalarang', 'bdg:ka:CG01', 1, 10, 2.88, 38.62,  9.20)
)
INSERT INTO route_stops (
  route_id, stop_id, direction_id, stop_sequence,
  distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev
)
SELECT
  r.id, s.id, v.direction_id, v.stop_sequence,
  v.distance_from_prev_km, v.cumulative_distance_km, v.est_minutes_from_prev
FROM seed_route_stops v
JOIN routes r ON r.external_id = v.route_ext_id
JOIN stops  s ON s.external_id = v.stop_ext_id
ON CONFLICT (route_id, direction_id, stop_sequence) DO UPDATE SET
  stop_id                = EXCLUDED.stop_id,
  distance_from_prev_km  = EXCLUDED.distance_from_prev_km,
  cumulative_distance_km = EXCLUDED.cumulative_distance_km,
  est_minutes_from_prev  = EXCLUDED.est_minutes_from_prev;

-- ---------------------------------------------------------------------------
-- 5. Route Service Window (04:25-22:15 WIB = 265..1335)
-- ---------------------------------------------------------------------------
WITH seed_windows (
  route_ext_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
) AS (
  VALUES
    ('bdg:ka:purwakarta-padalarang', 'all', 265, 1335, 60.00, FALSE,
      'KAI Commuter Wilayah 2 Bandung Gapeka 2026', 'https://commuterline.id', DATE '2026-12-06',
      'Jam operasional resmi Commuter Line Garut lintas Purwakarta–Padalarang 04:25-22:15 WIB (2–3 perjalanan PP/hari; cek jadwal pasti & pesan tiket di Access by KAI)')
)
INSERT INTO route_service_windows (
  route_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
)
SELECT
  r.id, v.day_type, v.start_minute, v.end_minute, v.headway_minutes,
  v.is_assumed, v.source_name, v.source_url, v.verified_at, v.notes
FROM seed_windows v
JOIN routes r ON r.external_id = v.route_ext_id
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed      = EXCLUDED.is_assumed,
  source_name     = EXCLUDED.source_name,
  source_url      = EXCLUDED.source_url,
  verified_at     = EXCLUDED.verified_at,
  notes           = EXCLUDED.notes;

-- ---------------------------------------------------------------------------
-- 6. Walking Transfers:
--    - Cross-region Purwakarta hub: CG01 (bandung_raya) <-> LW10 (jabodetabek)
--    - Bandung Raya Padalarang hub: CG10 (bandung_raya) <-> PDL (bandung_raya)
-- ---------------------------------------------------------------------------
WITH seed_transfers (from_ext_id, to_ext_id, walk_distance_m, walk_minutes, notes) AS (
  VALUES
    ('bdg:ka:CG01', 'jkt:ka:LW10', 50, 3.0,
      'Transfer lintas wilayah Stasiun Purwakarta (Commuter Line Walahar ↔ Commuter Line Garut Purwakarta–Padalarang, ~50m)'),
    ('bdg:ka:CG10', 'bdg:ka:PDL', 50, 3.0,
      'Transfer antar-peron Stasiun Padalarang (Commuter Line Garut ↔ Commuter Line Bandung Raya, ~50m)')
)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT s1.id, s2.id, v.walk_distance_m, v.walk_minutes, TRUE, v.notes
FROM seed_transfers v
JOIN stops s1 ON s1.external_id = v.from_ext_id
JOIN stops s2 ON s2.external_id = v.to_ext_id
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m  = EXCLUDED.walk_distance_m,
  walk_minutes     = EXCLUDED.walk_minutes,
  is_bidirectional = EXCLUDED.is_bidirectional,
  notes            = EXCLUDED.notes;

-- ---------------------------------------------------------------------------
-- 7. Data Source Attribution (Bandung Raya Purwakarta-Padalarang link)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'bdg-ka-purwakarta', 'ka_lokal', 'bandung_raya',
    'Commuter Line Garut (Purwakarta – Padalarang)',
    'KAI Commuter Wilayah 2 Bandung (Gapeka 2026) & OpenStreetMap (Nominatim)',
    'https://commuterline.id',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    '10/10 stasiun ruas penghubung Jabodetabek–Bandung Raya (Purwakarta – Padalarang), tarif acuan Rp8.000 (estimasi Rp7.000–Rp8.000), operasional 04:25-22:15 WIB (2–3 perjalanan PP/hari; cek jadwal di Access by KAI).',
    'data/bandung_raya_sources.md',
    'partial'
  )
ON CONFLICT (code) DO UPDATE SET
  mode           = EXCLUDED.mode,
  region_code    = EXCLUDED.region_code,
  service_label  = EXCLUDED.service_label,
  source_name    = EXCLUDED.source_name,
  source_url     = EXCLUDED.source_url,
  license        = EXCLUDED.license,
  verified_at    = EXCLUDED.verified_at,
  coverage_notes = EXCLUDED.coverage_notes,
  doc_path       = EXCLUDED.doc_path,
  status         = EXCLUDED.status,
  updated_at     = NOW();

COMMIT;
