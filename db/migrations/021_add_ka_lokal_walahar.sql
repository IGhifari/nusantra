-- Migration 021: Add Commuter Line Walahar (LW) to Jabodetabek using existing mode 'ka_lokal':
--   Cikarang - Karawang - Cikampek - Purwakarta (10 stations, flat PSO Rp4.000, 05:05-20:20 WIB, 5 trips PP/day)
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-06 (see data/ka_lokal_jabodetabek_sources.md):
--   - Coordinates: OpenStreetMap Nominatim (ODbL 1.0)
--   - Operations & fares: KAI Commuter (Gapeka 2026)

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Fare (mode = ka_lokal, region_code = jabodetabek, non-JakLingko)
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'JKT-KA-WALAHAR', 'ka_lokal', 'jabodetabek',
    'Commuter Line Walahar (Cikarang – Purwakarta)', 'flat',
    4000, NULL, 0, NULL, 4000,
    '05:05-20:20', DATE '2024-01-01', NULL, TRUE,
    'Tarif flat PSO resmi KAI Commuter Line Walahar Rp4.000 (pemesanan via Access by KAI; 5 perjalanan PP/hari). Terpisah dari tarif KRL Jabodetabek dan non-JakLingko.'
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
-- 2. Stops: Commuter Line Walahar (10 OSM-verified stations)
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('jkt:ka:LW01', 'LW01', 'Cikarang (KA Lokal)', 'ka_lokal', 'jabodetabek', -6.255314, 107.145073, '{"operator":"kai_commuter","line":"walahar","osm_id":"node/11185037567","distance_source":"haversine_osm","notes":"Transit langsung ke KRL Cikarang Line (C26)"}'::jsonb, TRUE),
  ('jkt:ka:LW02', 'LW02', 'Lemahabang', 'ka_lokal', 'jabodetabek', -6.270514, 107.179652, '{"operator":"kai_commuter","line":"walahar","osm_id":"way/1082805898","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LW03', 'LW03', 'Kedunggedeh', 'ka_lokal', 'jabodetabek', -6.269918, 107.261153, '{"operator":"kai_commuter","line":"walahar","osm_id":"node/656132766","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LW04', 'LW04', 'Karawang', 'ka_lokal', 'jabodetabek', -6.305083, 107.300259, '{"operator":"kai_commuter","line":"walahar","osm_id":"node/1228413279","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LW05', 'LW05', 'Klari', 'ka_lokal', 'jabodetabek', -6.349852, 107.345373, '{"operator":"kai_commuter","line":"walahar","osm_id":"node/11738786421","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LW06', 'LW06', 'Kosambi', 'ka_lokal', 'jabodetabek', -6.369083, 107.374787, '{"operator":"kai_commuter","line":"walahar","osm_id":"node/7835804488","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LW07', 'LW07', 'Dawuan', 'ka_lokal', 'jabodetabek', -6.393108, 107.433347, '{"operator":"kai_commuter","line":"walahar","osm_id":"node/1228413273","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LW08', 'LW08', 'Cikampek', 'ka_lokal', 'jabodetabek', -6.406430, 107.458907, '{"operator":"kai_commuter","line":"walahar","osm_id":"node/7835804886","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LW09', 'LW09', 'Cibungur', 'ka_lokal', 'jabodetabek', -6.467838, 107.479565, '{"operator":"kai_commuter","line":"walahar","osm_id":"node/6466270050","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LW10', 'LW10', 'Purwakarta', 'ka_lokal', 'jabodetabek', -6.552780, 107.446532, '{"operator":"kai_commuter","line":"walahar","osm_id":"node/6483392223","distance_source":"haversine_osm","notes":"Stasiun ujung timur Commuter Line Walahar"}'::jsonb, TRUE)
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
-- 3. Route (1 bidirectional ka_lokal route in jabodetabek)
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('jkt:ka:walahar', 'LW', 'Commuter Line Walahar (Cikarang – Karawang – Cikampek – Purwakarta)', 'ka_lokal', 'jabodetabek', '#1D4ED8', 60.00, 10.79, TRUE)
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
-- 4. Route Stops (20 bidirectional entries; ~97.1 min total, 57.48 km Haversine)
-- ---------------------------------------------------------------------------
WITH seed_route_stops (route_ext_id, stop_ext_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev) AS (
  VALUES
    -- LW Direction 0: Cikarang -> Purwakarta
    ('jkt:ka:walahar', 'jkt:ka:LW01', 0,  1,  0.00,  0.00,  0.00),
    ('jkt:ka:walahar', 'jkt:ka:LW02', 0,  2,  4.18,  4.18,  7.60),
    ('jkt:ka:walahar', 'jkt:ka:LW03', 0,  3,  9.01, 13.19, 14.60),
    ('jkt:ka:walahar', 'jkt:ka:LW04', 0,  4,  5.83, 19.02, 10.00),
    ('jkt:ka:walahar', 'jkt:ka:LW05', 0,  5,  7.05, 26.07, 11.70),
    ('jkt:ka:walahar', 'jkt:ka:LW06', 0,  6,  3.89, 29.96,  7.20),
    ('jkt:ka:walahar', 'jkt:ka:LW07', 0,  7,  7.00, 36.96, 11.70),
    ('jkt:ka:walahar', 'jkt:ka:LW08', 0,  8,  3.19, 40.15,  6.10),
    ('jkt:ka:walahar', 'jkt:ka:LW09', 0,  9,  7.20, 47.35, 12.00),
    ('jkt:ka:walahar', 'jkt:ka:LW10', 0, 10, 10.13, 57.48, 16.20),
    -- LW Direction 1: Purwakarta -> Cikarang
    ('jkt:ka:walahar', 'jkt:ka:LW10', 1,  1,  0.00,  0.00,  0.00),
    ('jkt:ka:walahar', 'jkt:ka:LW09', 1,  2, 10.13, 10.13, 16.20),
    ('jkt:ka:walahar', 'jkt:ka:LW08', 1,  3,  7.20, 17.33, 12.00),
    ('jkt:ka:walahar', 'jkt:ka:LW07', 1,  4,  3.19, 20.52,  6.10),
    ('jkt:ka:walahar', 'jkt:ka:LW06', 1,  5,  7.00, 27.52, 11.70),
    ('jkt:ka:walahar', 'jkt:ka:LW05', 1,  6,  3.89, 31.41,  7.20),
    ('jkt:ka:walahar', 'jkt:ka:LW04', 1,  7,  7.05, 38.46, 11.70),
    ('jkt:ka:walahar', 'jkt:ka:LW03', 1,  8,  5.83, 44.29, 10.00),
    ('jkt:ka:walahar', 'jkt:ka:LW02', 1,  9,  9.01, 53.30, 14.60),
    ('jkt:ka:walahar', 'jkt:ka:LW01', 1, 10,  4.18, 57.48,  7.60)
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
-- 5. Route Service Window (05:05-20:20 WIB = 305..1220)
-- ---------------------------------------------------------------------------
WITH seed_windows (
  route_ext_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
) AS (
  VALUES
    ('jkt:ka:walahar', 'all', 305, 1220, 60.00, FALSE,
      'KAI Commuter Gapeka 2026', 'https://commuterline.id', DATE '2026-12-06',
      'Jam operasional resmi Commuter Line Walahar 05:05-20:20 WIB (5 perjalanan PP/hari; cek jadwal pasti & pesan tiket di Access by KAI)')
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
-- 6. Walking Transfer (Stasiun Cikarang antar-peron KRL C26 <-> KA Lokal LW01)
-- ---------------------------------------------------------------------------
WITH seed_transfers (from_ext_id, to_ext_id, walk_distance_m, walk_minutes, notes) AS (
  VALUES
    ('jkt:ka:LW01', 'krl:C26', 50, 3.0,
      'Transfer antar-peron Stasiun Cikarang (KRL Cikarang Line ↔ Commuter Line Walahar, ~50m)')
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
-- 7. Data Source Attribution (Jabodetabek ka_lokal Walahar)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'jkt-ka-walahar', 'ka_lokal', 'jabodetabek',
    'Commuter Line Walahar (Cikarang – Purwakarta)',
    'KAI Commuter (Gapeka 2026) & OpenStreetMap (Nominatim)',
    'https://commuterline.id',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    '10/10 stasiun lengkap (Cikarang – Karawang – Cikampek – Purwakarta), tarif flat PSO Rp4.000, operasional 05:05-20:20 WIB (5 perjalanan PP/hari; cek jadwal di Access by KAI). Commuter Line Jatiluhur (2x PP/hari Cikarang-Cikampek Rp3.000) belum dimodelkan terpisah.',
    'data/ka_lokal_jabodetabek_sources.md',
    'verified'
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
