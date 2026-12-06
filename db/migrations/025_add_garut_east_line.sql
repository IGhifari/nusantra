-- Migration 025: Add Commuter Line Garut East Segment (GR: Cicalengka - Cibatu - Garut)
--   9 OSM-verified stations in bandung_raya reusing mode='ka_lokal',
--   reference flat fare Rp6.000 (BDG-KA-GARUT, fare_estimated=true; official range Rp6.000-Rp14.000),
--   05:35-22:15 WIB (~2-3 trips PP/day), ~98.9 min / 41.50 km Haversine,
--   direct platform transfer at Stasiun Cicalengka (GR01 <-> CCL).
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-06 (see data/bandung_raya_sources.md):
--   - Coordinates: OpenStreetMap Nominatim & Overpass (ODbL 1.0)
--   - Operations & fares: KAI Commuter Wilayah 2 Bandung (Gapeka 2026)

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Fare (mode = ka_lokal, region_code = bandung_raya, reference Rp6.000)
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'BDG-KA-GARUT', 'ka_lokal', 'bandung_raya',
    'Commuter Line Garut (Cicalengka – Garut)', 'flat',
    6000, NULL, 0, NULL, 14000,
    '05:35-22:15', DATE '2024-01-01', NULL, TRUE,
    'Tarif acuan Commuter Line Garut ruas Cicalengka–Cibatu–Garut Rp6.000 (tarif resmi bervariasi Rp6.000–Rp14.000 tergantung relasi; 2–3 perjalanan PP/hari via Access by KAI). Non-JakLingko.'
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
-- 2. Stops: Cicalengka - Cibatu - Garut (9 OSM-verified stations, bandung_raya)
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('bdg:ka:GR01', 'GR01', 'Cicalengka (Lintas Garut)', 'ka_lokal', 'bandung_raya', -6.981429, 107.832589, '{"operator":"kai_commuter","line":"garut_east","osm_id":"node/8022755448","distance_source":"haversine_osm","notes":"Transit antar-peron ke Commuter Line Bandung Raya (CCL)"}'::jsonb, TRUE),
  ('bdg:ka:GR02', 'GR02', 'Nagreg', 'ka_lokal', 'bandung_raya', -7.018236, 107.886264, '{"operator":"kai_commuter","line":"garut_east","osm_id":"node/535284215","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GR03', 'GR03', 'Leles', 'ka_lokal', 'bandung_raya', -7.084442, 107.899761, '{"operator":"kai_commuter","line":"garut_east","osm_id":"node/10312427697","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GR04', 'GR04', 'Karangsari', 'ka_lokal', 'bandung_raya', -7.098302, 107.931097, '{"operator":"kai_commuter","line":"garut_east","osm_id":"node/5298715925","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GR05', 'GR05', 'Leuwigoong', 'ka_lokal', 'bandung_raya', -7.103331, 107.958185, '{"operator":"kai_commuter","line":"garut_east","osm_id":"node/1229557441","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GR06', 'GR06', 'Cibatu', 'ka_lokal', 'bandung_raya', -7.100024, 107.979436, '{"operator":"kai_commuter","line":"garut_east","osm_id":"node/1229556924","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GR07', 'GR07', 'Pasirjengkol', 'ka_lokal', 'bandung_raya', -7.128316, 107.992448, '{"operator":"kai_commuter","line":"garut_east","osm_id":"node/7069851672","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GR08', 'GR08', 'Wanaraja', 'ka_lokal', 'bandung_raya', -7.164861, 107.976706, '{"operator":"kai_commuter","line":"garut_east","osm_id":"node/7069851671","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GR09', 'GR09', 'Garut', 'ka_lokal', 'bandung_raya', -7.213370, 107.903550, '{"operator":"kai_commuter","line":"garut_east","osm_id":"node/7069851670","distance_source":"haversine_osm"}'::jsonb, TRUE)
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
  ('bdg:ka:cicalengka-garut', 'GR', 'Commuter Line Garut (Cicalengka – Garut)', 'ka_lokal', 'bandung_raya', '#1D4ED8', 60.00, 12.36, TRUE)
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
-- 4. Route Stops (18 bidirectional entries; ~98.9 min total, 41.50 km Haversine)
-- ---------------------------------------------------------------------------
WITH seed_route_stops (route_ext_id, stop_ext_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev) AS (
  VALUES
    -- GR Direction 0: Cicalengka -> Cibatu -> Garut
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR01', 0, 1, 0.00,  0.00,  0.00),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR02', 0, 2, 7.20,  7.20, 16.40),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR03', 0, 3, 7.51, 14.71, 17.00),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR04', 0, 4, 3.79, 18.50,  9.60),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR05', 0, 5, 3.04, 21.54,  8.10),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR06', 0, 6, 2.37, 23.91,  6.70),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR07', 0, 7, 3.46, 27.37,  8.90),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR08', 0, 8, 4.42, 31.79, 10.80),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR09', 0, 9, 9.71, 41.50, 21.40),
    -- GR Direction 1: Garut -> Cibatu -> Cicalengka
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR09', 1, 1, 0.00,  0.00,  0.00),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR08', 1, 2, 9.71,  9.71, 21.40),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR07', 1, 3, 4.42, 14.13, 10.80),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR06', 1, 4, 3.46, 17.59,  8.90),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR05', 1, 5, 2.37, 19.96,  6.70),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR04', 1, 6, 3.04, 23.00,  8.10),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR03', 1, 7, 3.79, 26.79,  9.60),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR02', 1, 8, 7.51, 34.30, 17.00),
    ('bdg:ka:cicalengka-garut', 'bdg:ka:GR01', 1, 9, 7.20, 41.50, 16.40)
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
-- 5. Route Service Window (05:35-22:15 WIB = 335..1335)
-- ---------------------------------------------------------------------------
WITH seed_windows (
  route_ext_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
) AS (
  VALUES
    ('bdg:ka:cicalengka-garut', 'all', 335, 1335, 60.00, FALSE,
      'KAI Commuter Wilayah 2 Bandung Gapeka 2026', 'https://commuterline.id', DATE '2026-12-06',
      'Jam operasional resmi Commuter Line Garut lintas Cicalengka–Cibatu–Garut 05:35-22:15 WIB (2–3 perjalanan PP/hari; cek jadwal pasti & pesan tiket di Access by KAI)')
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
-- 6. Walking Transfer: Stasiun Cicalengka (GR01 <-> bdg:ka:CCL, same station complex)
-- ---------------------------------------------------------------------------
WITH seed_transfers (from_ext_id, to_ext_id, walk_distance_m, walk_minutes, notes) AS (
  VALUES
    ('bdg:ka:GR01', 'bdg:ka:CCL', 50, 3.0,
      'Transfer antar-peron Stasiun Cicalengka (Commuter Line Garut Cicalengka–Garut ↔ Commuter Line Bandung Raya, ~50 m)')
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
-- 7. Data Source Attribution (Bandung Raya Commuter Line Garut East segment)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'bdg-ka-garut', 'ka_lokal', 'bandung_raya',
    'Commuter Line Garut (Cicalengka – Cibatu – Garut)',
    'KAI Commuter Wilayah 2 Bandung (Gapeka 2026) & OpenStreetMap (Nominatim/Overpass)',
    'https://commuterline.id',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    '9/9 stasiun ruas Priangan Timur (Cicalengka – Nagreg – Leles – Karangsari – Leuwigoong – Cibatu – Pasirjengkol – Wanaraja – Garut), tarif acuan Rp6.000 (kisaran resmi Rp6.000–Rp14.000 tergantung relasi), operasional 05:35-22:15 WIB (2–3 perjalanan PP/hari; cek jadwal di Access by KAI).',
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
