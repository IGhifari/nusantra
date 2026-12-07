-- Migration 031: Semarang Raya & Central Java Rail Backbone — KA Joglosemarkerto (JM) & KA Kaligung (KG)
--   Opens active region 'semarang_raya' (connected into the 4-region Java rail spine) reusing existing
--   mode 'ka_lokal' (zero CHECK constraint changes, zero new mode filter buttons):
--   1. Region 'semarang_raya' (Semarang Raya, Jawa, Asia/Jakarta, center -6.9667, 110.4167, zoom 12, active)
--   2. KA Joglosemarkerto (JM, Purwokerto <-> Solo Balapan via Bumiayu–Prupuk–Slawi–Tegal–Pemalang–Pekalongan–
--      Weleri–Semarang Poncol–Semarang Tawang–Brumbung–Kedungjati–Gundih):
--      14 OSM-verified stations, ~405 min, 05:10-23:59 WIB, reference Economy fare JTG-KA-JOGLOSEMARKERTO Rp130.000
--   3. KA Kaligung (KG, Cirebon <-> Semarang Tawang via Brebes–Tegal–Pemalang–Pekalongan–Weleri–Semarang Poncol):
--      8 OSM-verified stations, ~210 min, 05:00-22:00 WIB, reference Economy fare JTG-KA-KALIGUNG Rp110.000
--   4. Verified 0 m platform transfers (strictly <= 450 m PostGIS) at Purwokerto, Cirebon, Solo Balapan,
--      and all 6 shared Pantura Central Java stations (Tegal, Pemalang, Pekalongan, Weleri, Semarang Poncol, Semarang Tawang).
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-07 (see data/jateng_rail_sources.md):
--   - Coordinates: OpenStreetMap Nominatim (ODbL 1.0)
--   - Fares & operations: PT KAI (Gapeka 2025 / Access by KAI)

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Region: Semarang Raya (active, WIB)
-- ---------------------------------------------------------------------------
INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('semarang_raya', 'Semarang Raya', 'Jawa', 'Asia/Jakarta', -6.9667, 110.4167, 12, 'active')
ON CONFLICT (code) DO UPDATE SET
  name         = EXCLUDED.name,
  island       = EXCLUDED.island,
  timezone     = EXCLUDED.timezone,
  center_lat   = EXCLUDED.center_lat,
  center_lng   = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status       = EXCLUDED.status;

-- ---------------------------------------------------------------------------
-- 2. Fares: JTG-KA-JOGLOSEMARKERTO (Rp130.000) & JTG-KA-KALIGUNG (Rp110.000)
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'JTG-KA-JOGLOSEMARKERTO', 'ka_lokal', 'semarang_raya',
    'KA Joglosemarkerto (Lingkar Jateng: Purwokerto – Tegal – Semarang – Solo Balapan)', 'flat',
    130000, NULL, 0, NULL, 130000,
    '05:10-23:59', DATE '2025-02-01', NULL, TRUE,
    'Tarif acuan Ekonomi KA Joglosemarkerto lingkar Jawa Tengah (Purwokerto – Tegal – Pekalongan – Semarang – Solo Balapan) mulai Rp130.000 (tarif aktual mengikuti relasi, kelas Ekonomi/Eksekutif, & tanggal di Access by KAI). Non-JakLingko.'
  ),
  (
    'JTG-KA-KALIGUNG', 'ka_lokal', 'semarang_raya',
    'KA Kaligung (Pantura Jateng: Cirebon – Brebes – Tegal – Pekalongan – Semarang Tawang)', 'flat',
    110000, NULL, 0, NULL, 110000,
    '05:00-22:00', DATE '2025-02-01', NULL, TRUE,
    'Tarif acuan Ekonomi KA Kaligung Pantura Jawa Tengah (Cirebon – Brebes – Tegal – Pekalongan – Semarang Tawang) mulai Rp110.000 (tarif aktual mengikuti relasi, kelas Ekonomi/Eksekutif, & tanggal di Access by KAI). Non-JakLingko.'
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
-- 3. Stops: JM (14) + KG (8) = 22 stops in semarang_raya (mode='ka_lokal')
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  -- KA Joglosemarkerto (JM01..JM14): Purwokerto <-> Solo Balapan via Tegal & Semarang
  ('smg:ka:JM01', 'JM01', 'Purwokerto',      'ka_lokal', 'semarang_raya', -7.419465, 109.221842, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"node/12048382009","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM02', 'JM02', 'Bumiayu',         'ka_lokal', 'semarang_raya', -7.237281, 109.009886, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"node/7849153594","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM03', 'JM03', 'Prupuk',          'ka_lokal', 'semarang_raya', -7.122924, 108.982736, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"node/7849153593","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM04', 'JM04', 'Slawi',           'ka_lokal', 'semarang_raya', -6.981897, 109.136560, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"node/1239880309","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM05', 'JM05', 'Tegal',           'ka_lokal', 'semarang_raya', -6.867313, 109.142750, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"node/1236835787","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM06', 'JM06', 'Pemalang',        'ka_lokal', 'semarang_raya', -6.887505, 109.388189, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"way/1052576003","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM07', 'JM07', 'Pekalongan',      'ka_lokal', 'semarang_raya', -6.889603, 109.664468, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"way/1081140778","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM08', 'JM08', 'Weleri',          'ka_lokal', 'semarang_raya', -6.970884, 110.069723, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"way/1313852259","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM09', 'JM09', 'Semarang Poncol', 'ka_lokal', 'semarang_raya', -6.973006, 110.414755, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"way/23960267","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM10', 'JM10', 'Semarang Tawang', 'ka_lokal', 'semarang_raya', -6.964446, 110.427859, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"way/23960262","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM11', 'JM11', 'Brumbung',        'ka_lokal', 'semarang_raya', -7.025628, 110.522072, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"way/1314561791","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM12', 'JM12', 'Kedungjati',      'ka_lokal', 'semarang_raya', -7.163689, 110.635563, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"way/907947713","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM13', 'JM13', 'Gundih',          'ka_lokal', 'semarang_raya', -7.218647, 110.900017, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"way/374384568","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:JM14', 'JM14', 'Solo Balapan',    'ka_lokal', 'semarang_raya', -7.556632, 110.821487, '{"operator":"kai","service":"ka_jateng","line":"JM","osm_id":"node/7965312126","distance_source":"haversine_osm"}'::jsonb, TRUE),
  -- KA Kaligung (KG01..KG08): Cirebon <-> Semarang Tawang via Brebes, Tegal & Pekalongan
  ('smg:ka:KG01', 'KG01', 'Cirebon',         'ka_lokal', 'semarang_raya', -6.705355, 108.555350, '{"operator":"kai","service":"ka_jateng","line":"KG","osm_id":"node/5529652925","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:KG02', 'KG02', 'Brebes',          'ka_lokal', 'semarang_raya', -6.874512, 109.043715, '{"operator":"kai","service":"ka_jateng","line":"KG","osm_id":"node/7855165785","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:KG03', 'KG03', 'Tegal',           'ka_lokal', 'semarang_raya', -6.867313, 109.142750, '{"operator":"kai","service":"ka_jateng","line":"KG","osm_id":"node/1236835787","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:KG04', 'KG04', 'Pemalang',        'ka_lokal', 'semarang_raya', -6.887505, 109.388189, '{"operator":"kai","service":"ka_jateng","line":"KG","osm_id":"way/1052576003","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:KG05', 'KG05', 'Pekalongan',      'ka_lokal', 'semarang_raya', -6.889603, 109.664468, '{"operator":"kai","service":"ka_jateng","line":"KG","osm_id":"way/1081140778","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:KG06', 'KG06', 'Weleri',          'ka_lokal', 'semarang_raya', -6.970884, 110.069723, '{"operator":"kai","service":"ka_jateng","line":"KG","osm_id":"way/1313852259","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:KG07', 'KG07', 'Semarang Poncol', 'ka_lokal', 'semarang_raya', -6.973006, 110.414755, '{"operator":"kai","service":"ka_jateng","line":"KG","osm_id":"way/23960267","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('smg:ka:KG08', 'KG08', 'Semarang Tawang', 'ka_lokal', 'semarang_raya', -6.964446, 110.427859, '{"operator":"kai","service":"ka_jateng","line":"KG","osm_id":"way/23960262","distance_source":"haversine_osm"}'::jsonb, TRUE)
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
-- 4. Routes: JM (KA Joglosemarkerto) & KG (KA Kaligung) in semarang_raya
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('smg:ka:joglosemarkerto', 'JM', 'KA Joglosemarkerto (Purwokerto – Tegal – Semarang – Solo Balapan)', 'ka_lokal', 'semarang_raya', '#1D4ED8', 180.0, 31.2, TRUE),
  ('smg:ka:kaligung',        'KG', 'KA Kaligung (Cirebon – Brebes – Tegal – Pekalongan – Semarang Tawang)', 'ka_lokal', 'semarang_raya', '#1D4ED8', 180.0, 30.0, TRUE)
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
-- 5. Route stops (idempotent replace for JM & KG, bidirectional)
-- ---------------------------------------------------------------------------
DELETE FROM route_stops
WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN ('smg:ka:joglosemarkerto', 'smg:ka:kaligung')
);

WITH rs_data(route_ext, stop_ext, dir_id, seq, dist_prev, cum_dist, est_min) AS (
  VALUES
    -- JM Direction 0: Purwokerto -> Solo Balapan (323.62 km Haversine, 405 min)
    ('smg:ka:joglosemarkerto', 'smg:ka:JM01', 0,  1,  0.00,   0.00,  0.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM02', 0,  2, 30.93,  30.93, 44.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM03', 0,  3, 13.06,  43.99, 20.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM04', 0,  4, 23.11,  67.10, 33.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM05', 0,  5, 12.76,  79.86, 25.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM06', 0,  6, 27.19, 107.05, 25.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM07', 0,  7, 30.50, 137.55, 29.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM08', 0,  8, 45.64, 183.19, 41.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM09', 0,  9, 38.08, 221.27, 35.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM10', 0, 10,  1.73, 223.00, 10.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM11', 0, 11, 12.43, 235.43, 18.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM12', 0, 12, 19.81, 255.24, 29.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM13', 0, 13, 29.81, 285.05, 42.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM14', 0, 14, 38.57, 323.62, 54.00),
    -- JM Direction 1: Solo Balapan -> Purwokerto (323.62 km Haversine, 405 min)
    ('smg:ka:joglosemarkerto', 'smg:ka:JM14', 1,  1,  0.00,   0.00,  0.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM13', 1,  2, 38.57,  38.57, 54.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM12', 1,  3, 29.81,  68.38, 42.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM11', 1,  4, 19.81,  88.19, 29.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM10', 1,  5, 12.43, 100.62, 18.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM09', 1,  6,  1.73, 102.35, 10.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM08', 1,  7, 38.08, 140.43, 35.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM07', 1,  8, 45.64, 186.07, 41.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM06', 1,  9, 30.50, 216.57, 29.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM05', 1, 10, 27.19, 243.76, 25.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM04', 1, 11, 12.76, 256.52, 25.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM03', 1, 12, 23.11, 279.63, 33.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM02', 1, 13, 13.06, 292.69, 20.00),
    ('smg:ka:joglosemarkerto', 'smg:ka:JM01', 1, 14, 30.93, 323.62, 44.00),

    -- KG Direction 0: Cirebon -> Semarang Tawang (211.21 km Haversine, 210 min)
    ('smg:ka:kaligung', 'smg:ka:KG01', 0, 1,  0.00,   0.00,  0.00),
    ('smg:ka:kaligung', 'smg:ka:KG02', 0, 2, 57.11,  57.11, 53.00),
    ('smg:ka:kaligung', 'smg:ka:KG03', 0, 3, 10.96,  68.07, 17.00),
    ('smg:ka:kaligung', 'smg:ka:KG04', 0, 4, 27.19,  95.26, 25.00),
    ('smg:ka:kaligung', 'smg:ka:KG05', 0, 5, 30.50, 125.76, 29.00),
    ('smg:ka:kaligung', 'smg:ka:KG06', 0, 6, 45.64, 171.40, 41.00),
    ('smg:ka:kaligung', 'smg:ka:KG07', 0, 7, 38.08, 209.48, 35.00),
    ('smg:ka:kaligung', 'smg:ka:KG08', 0, 8,  1.73, 211.21, 10.00),
    -- KG Direction 1: Semarang Tawang -> Cirebon (211.21 km Haversine, 210 min)
    ('smg:ka:kaligung', 'smg:ka:KG08', 1, 1,  0.00,   0.00,  0.00),
    ('smg:ka:kaligung', 'smg:ka:KG07', 1, 2,  1.73,   1.73, 10.00),
    ('smg:ka:kaligung', 'smg:ka:KG06', 1, 3, 38.08,  39.81, 35.00),
    ('smg:ka:kaligung', 'smg:ka:KG05', 1, 4, 45.64,  85.45, 41.00),
    ('smg:ka:kaligung', 'smg:ka:KG04', 1, 5, 30.50, 115.95, 29.00),
    ('smg:ka:kaligung', 'smg:ka:KG03', 1, 6, 27.19, 143.14, 25.00),
    ('smg:ka:kaligung', 'smg:ka:KG02', 1, 7, 10.96, 154.10, 17.00),
    ('smg:ka:kaligung', 'smg:ka:KG01', 1, 8, 57.11, 211.21, 53.00)
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, s.id, d.dir_id, d.seq, d.dist_prev, d.cum_dist, d.est_min
FROM rs_data d
JOIN routes r ON r.external_id = d.route_ext
JOIN stops  s ON s.external_id = d.stop_ext;

-- ---------------------------------------------------------------------------
-- 6. Service windows (WIB / UTC+7)
-- ---------------------------------------------------------------------------
INSERT INTO route_service_windows (
  route_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
)
SELECT r.id, w.day_type, w.start_min, w.end_min, w.headway,
       w.is_assumed, w.source_name, w.source_url, w.verified_at, w.notes
FROM (
  VALUES
    (
      'smg:ka:joglosemarkerto', 'all', 310, 1439, 180.0, FALSE,
      'PT KAI Gapeka 2025 / Access by KAI', 'https://booking.kai.id/', DATE '2026-12-07',
      'Jadwal harian KA Joglosemarkerto lingkar Jawa Tengah Purwokerto – Tegal – Pekalongan – Semarang – Solo Balapan (05:10–23:59 WIB).'
    ),
    (
      'smg:ka:kaligung', 'all', 300, 1320, 180.0, FALSE,
      'PT KAI Gapeka 2025 / Access by KAI', 'https://booking.kai.id/', DATE '2026-12-07',
      'Jadwal harian KA Kaligung Pantura Jawa Tengah Cirebon – Brebes – Tegal – Pekalongan – Semarang Tawang (05:00–22:00 WIB).'
    )
) AS w(route_ext, day_type, start_min, end_min, headway, is_assumed, source_name, source_url, verified_at, notes)
JOIN routes r ON r.external_id = w.route_ext
ON CONFLICT (route_id, day_type, start_minute, end_minute) DO UPDATE SET
  headway_minutes = EXCLUDED.headway_minutes,
  is_assumed      = EXCLUDED.is_assumed,
  source_name     = EXCLUDED.source_name,
  source_url      = EXCLUDED.source_url,
  verified_at     = EXCLUDED.verified_at,
  notes           = EXCLUDED.notes;

-- ---------------------------------------------------------------------------
-- 7. Verified platform transfers (12 bidirectional pairs, all 0 m <= 450 m)
-- ---------------------------------------------------------------------------
WITH tx(from_ext, to_ext, walk_m, walk_min, notes) AS (
  VALUES
    -- Purwokerto hub (JM01 <-> FU07; 0 m)
    ('smg:ka:JM01', 'bdg:ka:FU07', 0, 3.0, 'Transit peron di Stasiun Purwokerto antara KA Joglosemarkerto dan KA Fajar Utama Solo'),
    -- Cirebon hub (KG01 <-> GJ07 & FU06; 0 m; NO fake transfer to TC-K2 since 861 m > 450 m)
    ('smg:ka:KG01', 'bdg:ka:GJ07', 0, 3.0, 'Transit peron di Stasiun Cirebon antara KA Kaligung dan KA Gunungjati / Cakrabuana'),
    ('smg:ka:KG01', 'bdg:ka:FU06', 0, 3.0, 'Transit peron di Stasiun Cirebon antara KA Kaligung dan KA Fajar Utama Solo'),
    -- Solo Balapan hub (JM14 <-> KRL DIY SLO, LD16, FU14; 0 m)
    ('smg:ka:JM14', 'diy:krl:SLO', 0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Joglosemarkerto dan KRL Yogyakarta–Palur'),
    ('smg:ka:JM14', 'bdg:ka:LD16', 0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Joglosemarkerto dan KA Lodaya'),
    ('smg:ka:JM14', 'bdg:ka:FU14', 0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Joglosemarkerto dan KA Fajar Utama Solo'),
    -- Shared Pantura Central Java stations (JM <-> KG; 0 m)
    ('smg:ka:JM05', 'smg:ka:KG03', 0, 3.0, 'Transit peron di Stasiun Tegal antara KA Joglosemarkerto dan KA Kaligung'),
    ('smg:ka:JM06', 'smg:ka:KG04', 0, 3.0, 'Transit peron di Stasiun Pemalang antara KA Joglosemarkerto dan KA Kaligung'),
    ('smg:ka:JM07', 'smg:ka:KG05', 0, 3.0, 'Transit peron di Stasiun Pekalongan antara KA Joglosemarkerto dan KA Kaligung'),
    ('smg:ka:JM08', 'smg:ka:KG06', 0, 3.0, 'Transit peron di Stasiun Weleri antara KA Joglosemarkerto dan KA Kaligung'),
    ('smg:ka:JM09', 'smg:ka:KG07', 0, 3.0, 'Transit peron di Stasiun Semarang Poncol antara KA Joglosemarkerto dan KA Kaligung'),
    ('smg:ka:JM10', 'smg:ka:KG08', 0, 3.0, 'Transit peron di Stasiun Semarang Tawang antara KA Joglosemarkerto dan KA Kaligung')
)
INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
SELECT sf.id, st.id, tx.walk_m, tx.walk_min, TRUE, tx.notes
FROM tx
JOIN stops sf ON sf.external_id = tx.from_ext
JOIN stops st ON st.external_id = tx.to_ext
ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET
  walk_distance_m  = EXCLUDED.walk_distance_m,
  walk_minutes     = EXCLUDED.walk_minutes,
  is_bidirectional = EXCLUDED.is_bidirectional,
  notes            = EXCLUDED.notes;

-- ---------------------------------------------------------------------------
-- 8. Data sources attribution (/tentang)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'jtg-ka-joglosemarkerto', 'ka_lokal', 'semarang_raya',
    'KA Joglosemarkerto (Lingkar Jateng: Purwokerto – Semarang – Solo)',
    'PT KAI (Access by KAI) & OpenStreetMap (Nominatim)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (PT KAI)',
    DATE '2026-12-07',
    '14 stasiun nyata koridor lingkar Jawa Tengah (Purwokerto – Bumiayu – Prupuk – Slawi – Tegal – Pemalang – Pekalongan – Weleri – Semarang Poncol – Semarang Tawang – Brumbung – Kedungjati – Gundih – Solo Balapan; estimasi ~405 mnt, 05:10–23:59 WIB). Tarif acuan Ekonomi mulai Rp130.000 (estimasi); pesan tiket di Access by KAI.',
    'data/jateng_rail_sources.md',
    'verified'
  ),
  (
    'jtg-ka-kaligung', 'ka_lokal', 'semarang_raya',
    'KA Kaligung (Pantura Jateng: Cirebon – Tegal – Semarang Tawang)',
    'PT KAI (Access by KAI) & OpenStreetMap (Nominatim)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (PT KAI)',
    DATE '2026-12-07',
    '8 stasiun nyata koridor Pantura Jawa Tengah (Cirebon – Brebes – Tegal – Pemalang – Pekalongan – Weleri – Semarang Poncol – Semarang Tawang; estimasi ~210 mnt, 05:00–22:00 WIB). Tarif acuan Ekonomi mulai Rp110.000 (estimasi); pesan tiket di Access by KAI.',
    'data/jateng_rail_sources.md',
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
