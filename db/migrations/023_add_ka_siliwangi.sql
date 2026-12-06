-- Migration 023: Add KA Siliwangi (SL) Sukabumi - Cianjur - Cipatat to Jabodetabek using existing mode 'ka_lokal'
--   9 OSM-verified stations, bidirectional SL route (~135.0 min, 61.78 km Haversine),
--   official PSO zone fares (Sukabumi-Cianjur Rp3.000, Cianjur-Cipatat Rp2.000, cross-Cianjur Rp5.000),
--   operating hours 05:15-21:45 WIB (3 trips PP/day), Sukabumi platform transfer to KA Pangrango (PG10).
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-06 (see data/ka_lokal_jabodetabek_sources.md):
--   - Coordinates: OpenStreetMap Nominatim (ODbL 1.0)
--   - Operations & fares: PT KAI Daop 2 Bandung / Daop 1 Jakarta (Gapeka 2026)

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Fare (mode = ka_lokal, region_code = jabodetabek, non-JakLingko; base Rp5.000 full zone)
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'JKT-KA-SILIWANGI', 'ka_lokal', 'jabodetabek',
    'KA Siliwangi (Sukabumi – Cianjur – Cipatat)', 'flat',
    5000, NULL, 0, NULL, 5000,
    '05:15-21:45', DATE '2024-01-01', NULL, TRUE,
    'Tarif PSO resmi KA Siliwangi berbasis zona Cianjur: Sukabumi–Cianjur Rp3.000, Cianjur–Cipatat Rp2.000, lintas melewati Cianjur Rp5.000 (3 perjalanan PP/hari via Access by KAI). Non-JakLingko.'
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
-- 2. Stops: KA Siliwangi (9 OSM-verified stations)
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('jkt:ka:SL01', 'SL01', 'Sukabumi (KA Siliwangi)', 'ka_lokal', 'jabodetabek', -6.924971, 106.929623, '{"operator":"pt_kai","line":"siliwangi","osm_id":"node/12001817641","distance_source":"haversine_osm","notes":"Transit antar-peron ke KA Pangrango (PG10)"}'::jsonb, TRUE),
  ('jkt:ka:SL02', 'SL02', 'Gandasoli', 'ka_lokal', 'jabodetabek', -6.941468, 106.992051, '{"operator":"pt_kai","line":"siliwangi","osm_id":"node/1235360981","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:SL03', 'SL03', 'Cireungas', 'ka_lokal', 'jabodetabek', -6.958551, 107.037160, '{"operator":"pt_kai","line":"siliwangi","osm_id":"node/1196313314","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:SL04', 'SL04', 'Lampegan', 'ka_lokal', 'jabodetabek', -6.949950, 107.061370, '{"operator":"pt_kai","line":"siliwangi","osm_id":"node/1226210092","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:SL05', 'SL05', 'Cibeber', 'ka_lokal', 'jabodetabek', -6.937540, 107.121172, '{"operator":"pt_kai","line":"siliwangi","osm_id":"node/1226209916","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:SL06', 'SL06', 'Cianjur', 'ka_lokal', 'jabodetabek', -6.824594, 107.142642, '{"operator":"pt_kai","line":"siliwangi","osm_id":"node/12001790867","distance_source":"haversine_osm","notes":"Stasiun batas zona tarif KA Siliwangi (Barat Rp3.000 / Timur Rp2.000)"}'::jsonb, TRUE),
  ('jkt:ka:SL07', 'SL07', 'Ciranjang', 'ka_lokal', 'jabodetabek', -6.814202, 107.251210, '{"operator":"pt_kai","line":"siliwangi","osm_id":"node/1226209881","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:SL08', 'SL08', 'Cipeuyeum', 'ka_lokal', 'jabodetabek', -6.818469, 107.298172, '{"operator":"pt_kai","line":"siliwangi","osm_id":"node/7835804888","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:SL09', 'SL09', 'Cipatat', 'ka_lokal', 'jabodetabek', -6.822039, 107.386046, '{"operator":"pt_kai","line":"siliwangi","osm_id":"node/7835804889","distance_source":"haversine_osm","notes":"Stasiun ujung timur operasional KA Siliwangi (ruas Cipatat–Padalarang belum aktif)"}'::jsonb, TRUE)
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
  ('jkt:ka:siliwangi', 'SL', 'KA Siliwangi (Sukabumi – Cianjur – Cipatat)', 'ka_lokal', 'jabodetabek', '#1D4ED8', 60.00, 16.88, TRUE)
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
-- 4. Route Stops (18 bidirectional entries; ~135.0 min total, 61.78 km Haversine)
-- ---------------------------------------------------------------------------
WITH seed_route_stops (route_ext_id, stop_ext_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev) AS (
  VALUES
    -- SL Direction 0: Sukabumi -> Cipatat
    ('jkt:ka:siliwangi', 'jkt:ka:SL01', 0, 1,  0.00,  0.00,  0.00),
    ('jkt:ka:siliwangi', 'jkt:ka:SL02', 0, 2,  7.13,  7.13, 15.70),
    ('jkt:ka:siliwangi', 'jkt:ka:SL03', 0, 3,  5.33, 12.46, 12.30),
    ('jkt:ka:siliwangi', 'jkt:ka:SL04', 0, 4,  2.84, 15.30,  7.50),
    ('jkt:ka:siliwangi', 'jkt:ka:SL05', 0, 5,  6.74, 22.04, 15.00),
    ('jkt:ka:siliwangi', 'jkt:ka:SL06', 0, 6, 12.78, 34.82, 26.60),
    ('jkt:ka:siliwangi', 'jkt:ka:SL07', 0, 7, 12.04, 46.86, 25.20),
    ('jkt:ka:siliwangi', 'jkt:ka:SL08', 0, 8,  5.21, 52.07, 12.00),
    ('jkt:ka:siliwangi', 'jkt:ka:SL09', 0, 9,  9.71, 61.78, 20.70),
    -- SL Direction 1: Cipatat -> Sukabumi
    ('jkt:ka:siliwangi', 'jkt:ka:SL09', 1, 1,  0.00,  0.00,  0.00),
    ('jkt:ka:siliwangi', 'jkt:ka:SL08', 1, 2,  9.71,  9.71, 20.70),
    ('jkt:ka:siliwangi', 'jkt:ka:SL07', 1, 3,  5.21, 14.92, 12.00),
    ('jkt:ka:siliwangi', 'jkt:ka:SL06', 1, 4, 12.04, 26.96, 25.20),
    ('jkt:ka:siliwangi', 'jkt:ka:SL05', 1, 5, 12.78, 39.74, 26.60),
    ('jkt:ka:siliwangi', 'jkt:ka:SL04', 1, 6,  6.74, 46.48, 15.00),
    ('jkt:ka:siliwangi', 'jkt:ka:SL03', 1, 7,  2.84, 49.32,  7.50),
    ('jkt:ka:siliwangi', 'jkt:ka:SL02', 1, 8,  5.33, 54.65, 12.30),
    ('jkt:ka:siliwangi', 'jkt:ka:SL01', 1, 9,  7.13, 61.78, 15.70)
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
-- 5. Route Service Window (05:15-21:45 WIB = 315..1305)
-- ---------------------------------------------------------------------------
WITH seed_windows (
  route_ext_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
) AS (
  VALUES
    ('jkt:ka:siliwangi', 'all', 315, 1305, 60.00, FALSE,
      'PT KAI Gapeka 2026', 'https://www.kai.id', DATE '2026-12-06',
      'Jam operasional resmi KA Siliwangi 05:15-21:45 WIB (3 perjalanan PP/hari; cek jadwal pasti & pesan tiket di Access by KAI)')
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
-- 6. Walking Transfer (Stasiun Sukabumi antar-peron PG10 <-> SL01)
-- ---------------------------------------------------------------------------
WITH seed_transfers (from_ext_id, to_ext_id, walk_distance_m, walk_minutes, notes) AS (
  VALUES
    ('jkt:ka:SL01', 'jkt:ka:PG10', 50, 3.0,
      'Transfer antar-peron Stasiun Sukabumi (KA Pangrango ↔ KA Siliwangi, ~50m)')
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
-- 7. Data Source Attribution (KA Siliwangi)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'jkt-ka-siliwangi', 'ka_lokal', 'jabodetabek',
    'KA Siliwangi (Sukabumi – Cianjur – Cipatat)',
    'PT KAI (Gapeka 2026) & OpenStreetMap (Nominatim)',
    'https://www.kai.id',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    '9/9 stasiun aktif (Sukabumi – Cianjur – Cipatat), tarif zona PSO resmi Rp3.000 (Sukabumi–Cianjur) / Rp2.000 (Cianjur–Cipatat) / Rp5.000 (lintas Cianjur), operasional 05:15-21:45 WIB (3 perjalanan PP/hari; cek jadwal di Access by KAI). Ruas Cipatat–Padalarang belum aktif operasional.',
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
