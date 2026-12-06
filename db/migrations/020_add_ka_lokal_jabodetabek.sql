-- Migration 020: Add Jabodetabek local rail extensions using existing mode 'ka_lokal':
--   1. Commuter Line Merak (LM): Rangkasbitung - Serang - Merak (11 stations, flat PSO Rp3.000, 05:05-23:10 WIB)
--   2. KA Pangrango (PG): Bogor Paledang - Sukabumi (10 stations, Economy from Rp45.000 estimated, 05:10-21:40 WIB)
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-06 (see data/ka_lokal_jabodetabek_sources.md):
--   - Coordinates: OpenStreetMap Nominatim (ODbL 1.0)
--   - Operations & fares: KAI Commuter & PT KAI Daop 1 Jakarta (Gapeka 2026)

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Fares (mode = ka_lokal, region_code = jabodetabek, non-JakLingko)
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'JKT-KA-MERAK', 'ka_lokal', 'jabodetabek',
    'Commuter Line Merak (Rangkasbitung – Merak)', 'flat',
    3000, NULL, 0, NULL, 3000,
    '05:05-23:10', DATE '2024-01-01', NULL, TRUE,
    'Tarif flat PSO resmi KAI Commuter Line Merak Rp3.000 (pemesanan via Access by KAI; 7 perjalanan PP/hari). Terpisah dari tarif KRL Jabodetabek dan non-JakLingko.'
  ),
  (
    'JKT-KA-PANGRANGO', 'ka_lokal', 'jabodetabek',
    'KA Pangrango (Bogor Paledang – Sukabumi)', 'flat',
    45000, NULL, 0, NULL, 45000,
    '05:10-21:40', DATE '2024-01-01', NULL, TRUE,
    'Tarif acuan kelas Ekonomi KA Pangrango mulai Rp45.000 (kelas Eksekutif tersedia dengan tarif lebih tinggi; 4 perjalanan PP/hari via Access by KAI). Terpisah dari tarif KRL Jabodetabek dan non-JakLingko.'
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
-- 2. Stops: Commuter Line Merak (11) & KA Pangrango (10) — 21 OSM-verified stations
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  -- Commuter Line Merak (LM)
  ('jkt:ka:LM01', 'LM01', 'Rangkasbitung (KA Lokal)', 'ka_lokal', 'jabodetabek', -6.352639, 106.251112, '{"operator":"kai_commuter","line":"merak","osm_id":"way/998224047","distance_source":"haversine_osm","notes":"Transit langsung ke KRL Rangkasbitung Line (R22)"}'::jsonb, TRUE),
  ('jkt:ka:LM02', 'LM02', 'Jambubaru', 'ka_lokal', 'jabodetabek', -6.302998, 106.260485, '{"operator":"kai_commuter","line":"merak","osm_id":"node/5311399822","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LM03', 'LM03', 'Catang', 'ka_lokal', 'jabodetabek', -6.265724, 106.267973, '{"operator":"kai_commuter","line":"merak","osm_id":"way/1317056156","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LM04', 'LM04', 'Cikeusal', 'ka_lokal', 'jabodetabek', -6.217074, 106.244720, '{"operator":"kai_commuter","line":"merak","osm_id":"way/1132375506","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LM05', 'LM05', 'Walantaka', 'ka_lokal', 'jabodetabek', -6.155416, 106.218817, '{"operator":"kai_commuter","line":"merak","osm_id":"way/1132375505","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LM06', 'LM06', 'Serang', 'ka_lokal', 'jabodetabek', -6.112278, 106.158579, '{"operator":"kai_commuter","line":"merak","osm_id":"way/1067062963","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LM07', 'LM07', 'Karangantu', 'ka_lokal', 'jabodetabek', -6.039166, 106.161984, '{"operator":"kai_commuter","line":"merak","osm_id":"node/1190110909","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LM08', 'LM08', 'Tonjong Baru', 'ka_lokal', 'jabodetabek', -6.031296, 106.121460, '{"operator":"kai_commuter","line":"merak","osm_id":"node/9120108311","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LM09', 'LM09', 'Cilegon', 'ka_lokal', 'jabodetabek', -6.019731, 106.053105, '{"operator":"kai_commuter","line":"merak","osm_id":"node/1190110908","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LM10', 'LM10', 'Krenceng', 'ka_lokal', 'jabodetabek', -6.009824, 106.023117, '{"operator":"kai_commuter","line":"merak","osm_id":"node/9167208014","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:LM11', 'LM11', 'Merak', 'ka_lokal', 'jabodetabek', -5.930241, 105.996794, '{"operator":"kai_commuter","line":"merak","osm_id":"node/12105567570","distance_source":"haversine_osm","notes":"Stasiun ujung barat, terhubung ke Pelabuhan Merak"}'::jsonb, TRUE),
  -- KA Pangrango (PG)
  ('jkt:ka:PG01', 'PG01', 'Bogor Paledang', 'ka_lokal', 'jabodetabek', -6.597852, 106.790669, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/9794787443","distance_source":"haversine_osm","notes":"Terhubung via Skybridge ke Stasiun Bogor (KRL B26) dan halte BisKita Trans Pakuan"}'::jsonb, TRUE),
  ('jkt:ka:PG02', 'PG02', 'Batutulis', 'ka_lokal', 'jabodetabek', -6.626143, 106.809740, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/1989244032","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:PG03', 'PG03', 'Maseng', 'ka_lokal', 'jabodetabek', -6.702780, 106.814568, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/1235353417","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:PG04', 'PG04', 'Cigombong', 'ka_lokal', 'jabodetabek', -6.742249, 106.802938, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/1235353418","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:PG05', 'PG05', 'Cicurug', 'ka_lokal', 'jabodetabek', -6.790115, 106.779769, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/12001817642","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:PG06', 'PG06', 'Parungkuda', 'ka_lokal', 'jabodetabek', -6.846661, 106.760564, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/3318197253","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:PG07', 'PG07', 'Cibadak', 'ka_lokal', 'jabodetabek', -6.888289, 106.780434, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/1196313268","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:PG08', 'PG08', 'Karangtengah', 'ka_lokal', 'jabodetabek', -6.896360, 106.822417, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/1196313145","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:PG09', 'PG09', 'Cisaat', 'ka_lokal', 'jabodetabek', -6.913999, 106.887552, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/1235360980","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('jkt:ka:PG10', 'PG10', 'Sukabumi', 'ka_lokal', 'jabodetabek', -6.924971, 106.929623, '{"operator":"pt_kai","line":"pangrango","osm_id":"node/12001817641","distance_source":"haversine_osm","notes":"Stasiun ujung selatan KA Pangrango"}'::jsonb, TRUE)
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
-- 3. Routes (2 bidirectional ka_lokal routes in jabodetabek)
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('jkt:ka:merak', 'LM', 'Commuter Line Merak (Rangkasbitung – Serang – Merak)', 'ka_lokal', 'jabodetabek', '#1D4ED8', 60.00, 11.00, TRUE),
  ('jkt:ka:pangrango', 'PG', 'KA Pangrango (Bogor Paledang – Sukabumi)', 'ka_lokal', 'jabodetabek', '#1D4ED8', 60.00, 11.33, TRUE)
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
-- 4. Route Stops (42 bidirectional entries: 22 for LM + 20 for PG)
--    Total ride time: LM ~110.0 min (64.67 km), PG ~102.0 min (51.54 km)
-- ---------------------------------------------------------------------------
WITH seed_route_stops (route_ext_id, stop_ext_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev) AS (
  VALUES
    -- LM Direction 0: Rangkasbitung -> Merak
    ('jkt:ka:merak', 'jkt:ka:LM01', 0,  1, 0.00,  0.00,  0.00),
    ('jkt:ka:merak', 'jkt:ka:LM02', 0,  2, 5.62,  5.62,  9.80),
    ('jkt:ka:merak', 'jkt:ka:LM03', 0,  3, 4.23,  9.85,  7.70),
    ('jkt:ka:merak', 'jkt:ka:LM04', 0,  4, 5.99, 15.84, 10.30),
    ('jkt:ka:merak', 'jkt:ka:LM05', 0,  5, 7.43, 23.27, 12.40),
    ('jkt:ka:merak', 'jkt:ka:LM06', 0,  6, 8.21, 31.48, 13.60),
    ('jkt:ka:merak', 'jkt:ka:LM07', 0,  7, 8.14, 39.62, 13.50),
    ('jkt:ka:merak', 'jkt:ka:LM08', 0,  8, 4.57, 44.19,  8.20),
    ('jkt:ka:merak', 'jkt:ka:LM09', 0,  9, 7.67, 51.86, 12.80),
    ('jkt:ka:merak', 'jkt:ka:LM10', 0, 10, 3.49, 55.35,  6.60),
    ('jkt:ka:merak', 'jkt:ka:LM11', 0, 11, 9.32, 64.67, 15.10),
    -- LM Direction 1: Merak -> Rangkasbitung
    ('jkt:ka:merak', 'jkt:ka:LM11', 1,  1, 0.00,  0.00,  0.00),
    ('jkt:ka:merak', 'jkt:ka:LM10', 1,  2, 9.32,  9.32, 15.10),
    ('jkt:ka:merak', 'jkt:ka:LM09', 1,  3, 3.49, 12.81,  6.60),
    ('jkt:ka:merak', 'jkt:ka:LM08', 1,  4, 7.67, 20.48, 12.80),
    ('jkt:ka:merak', 'jkt:ka:LM07', 1,  5, 4.57, 25.05,  8.20),
    ('jkt:ka:merak', 'jkt:ka:LM06', 1,  6, 8.14, 33.19, 13.50),
    ('jkt:ka:merak', 'jkt:ka:LM05', 1,  7, 8.21, 41.40, 13.60),
    ('jkt:ka:merak', 'jkt:ka:LM04', 1,  8, 7.43, 48.83, 12.40),
    ('jkt:ka:merak', 'jkt:ka:LM03', 1,  9, 5.99, 54.82, 10.30),
    ('jkt:ka:merak', 'jkt:ka:LM02', 1, 10, 4.23, 59.05,  7.70),
    ('jkt:ka:merak', 'jkt:ka:LM01', 1, 11, 5.62, 64.67,  9.80),

    -- PG Direction 0: Bogor Paledang -> Sukabumi
    ('jkt:ka:pangrango', 'jkt:ka:PG01', 0,  1, 0.00,  0.00,  0.00),
    ('jkt:ka:pangrango', 'jkt:ka:PG02', 0,  2, 3.79,  3.79,  8.00),
    ('jkt:ka:pangrango', 'jkt:ka:PG03', 0,  3, 8.54, 12.33, 16.20),
    ('jkt:ka:pangrango', 'jkt:ka:PG04', 0,  4, 4.57, 16.90,  9.30),
    ('jkt:ka:pangrango', 'jkt:ka:PG05', 0,  5, 5.91, 22.81, 11.60),
    ('jkt:ka:pangrango', 'jkt:ka:PG06', 0,  6, 6.64, 29.45, 12.90),
    ('jkt:ka:pangrango', 'jkt:ka:PG07', 0,  7, 5.12, 34.57, 10.30),
    ('jkt:ka:pangrango', 'jkt:ka:PG08', 0,  8, 4.72, 39.29,  9.60),
    ('jkt:ka:pangrango', 'jkt:ka:PG09', 0,  9, 7.45, 46.74, 14.30),
    ('jkt:ka:pangrango', 'jkt:ka:PG10', 0, 10, 4.80, 51.54,  9.80),
    -- PG Direction 1: Sukabumi -> Bogor Paledang
    ('jkt:ka:pangrango', 'jkt:ka:PG10', 1,  1, 0.00,  0.00,  0.00),
    ('jkt:ka:pangrango', 'jkt:ka:PG09', 1,  2, 4.80,  4.80,  9.80),
    ('jkt:ka:pangrango', 'jkt:ka:PG08', 1,  3, 7.45, 12.25, 14.30),
    ('jkt:ka:pangrango', 'jkt:ka:PG07', 1,  4, 4.72, 16.97,  9.60),
    ('jkt:ka:pangrango', 'jkt:ka:PG06', 1,  5, 5.12, 22.09, 10.30),
    ('jkt:ka:pangrango', 'jkt:ka:PG05', 1,  6, 6.64, 28.73, 12.90),
    ('jkt:ka:pangrango', 'jkt:ka:PG04', 1,  7, 5.91, 34.64, 11.60),
    ('jkt:ka:pangrango', 'jkt:ka:PG03', 1,  8, 4.57, 39.21,  9.30),
    ('jkt:ka:pangrango', 'jkt:ka:PG02', 1,  9, 8.54, 47.75, 16.20),
    ('jkt:ka:pangrango', 'jkt:ka:PG01', 1, 10, 3.79, 51.54,  8.00)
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
-- 5. Route Service Windows (WIB / UTC+7)
-- ---------------------------------------------------------------------------
WITH seed_windows (
  route_ext_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
) AS (
  VALUES
    ('jkt:ka:merak', 'all', 305, 1390, 60.00, FALSE,
      'KAI Commuter Gapeka 2026', 'https://commuterline.id', DATE '2026-12-06',
      'Jam operasional resmi Commuter Line Merak 05:05-23:10 WIB (7 perjalanan PP/hari; cek jadwal pasti & pesan tiket di Access by KAI)'),
    ('jkt:ka:pangrango', 'all', 310, 1300, 60.00, FALSE,
      'PT KAI Daop 1 Jakarta Gapeka 2026', 'https://www.kai.id', DATE '2026-12-06',
      'Jam operasional resmi KA Pangrango 05:10-21:40 WIB (4 perjalanan PP/hari; cek jadwal & kelas Ekonomi/Eksekutif di Access by KAI)')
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
-- 6. Walking Transfers (6 bidirectional pairs: Rangkasbitung & Bogor Paledang)
-- ---------------------------------------------------------------------------
WITH seed_transfers (from_ext_id, to_ext_id, walk_distance_m, walk_minutes, notes) AS (
  VALUES
    ('jkt:ka:LM01', 'krl:R22', 50, 3.0,
      'Transfer antar-peron Stasiun Rangkasbitung (KRL Rangkasbitung Line ↔ Commuter Line Merak, ~50m)'),
    ('jkt:ka:PG01', 'krl:B26', 396, 5.0,
      'Transfer via Skybridge / JPO Stasiun Bogor ↔ Stasiun Bogor Paledang (KRL Bogor Line ↔ KA Pangrango, ~396m)'),
    ('jkt:ka:PG01', 'bodetabek:tp:node:3887172572', 186, 3.0,
      'Transfer jalan kaki Stasiun Bogor Paledang ↔ Halte Taman Topi (BisKita Trans Pakuan TP-K2/K5/K6, ~186m)'),
    ('jkt:ka:PG01', 'bodetabek:tp:node:3887172570', 236, 3.5,
      'Transfer jalan kaki Stasiun Bogor Paledang ↔ Halte Katedral (BisKita Trans Pakuan TP-K2, ~236m)'),
    ('jkt:ka:PG01', 'bodetabek:tp:node:3887172571', 262, 3.5,
      'Transfer jalan kaki Stasiun Bogor Paledang ↔ Halte Jembatan Merah (BisKita Trans Pakuan TP-K2, ~262m)'),
    ('jkt:ka:PG01', 'bodetabek:tp:node:4991557619', 291, 4.0,
      'Transfer jalan kaki Stasiun Bogor Paledang ↔ Bappeda (BisKita Trans Pakuan TP-K6, ~291m)')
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
-- 7. Data Sources Attribution (Jabodetabek ka_lokal)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'jkt-ka-merak', 'ka_lokal', 'jabodetabek',
    'Commuter Line Merak (Rangkasbitung – Merak)',
    'KAI Commuter (Gapeka 2026) & OpenStreetMap (Nominatim)',
    'https://commuterline.id',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    '11/11 stasiun lengkap (Rangkasbitung – Serang – Merak), tarif flat PSO Rp3.000, operasional 05:05-23:10 WIB (7 perjalanan PP/hari; cek jadwal pasti di Access by KAI).',
    'data/ka_lokal_jabodetabek_sources.md',
    'verified'
  ),
  (
    'jkt-ka-pangrango', 'ka_lokal', 'jabodetabek',
    'KA Pangrango (Bogor Paledang – Sukabumi)',
    'PT KAI Daop 1 Jakarta (Gapeka 2026) & OpenStreetMap (Nominatim)',
    'https://www.kai.id',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    '10/10 stasiun lengkap (Bogor Paledang – Sukabumi), tarif acuan Ekonomi mulai Rp45.000 (estimasi karena variasi kelas Ekonomi/Eksekutif), operasional 05:10-21:40 WIB (4 perjalanan PP/hari; cek jadwal di Access by KAI).',
    'data/ka_lokal_jabodetabek_sources.md',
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
