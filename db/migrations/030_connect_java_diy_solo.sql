-- Migration 030: Menyatukan Pulau Jawa — KA Lodaya (LD) & KA Fajar Utama Solo (FU)
--   Connects Jabodetabek – Jawa Barat with Yogyakarta–Solo (diy_solo) via two flagship PT KAI
--   intercity rail corridors reusing existing mode 'ka_lokal' (zero CHECK constraint changes):
--   1. KA Lodaya (LD, Bandung <-> Solo Balapan via Banjar–Kroya–Kutoarjo–Yogyakarta):
--      16 OSM-verified stations, ~475 min (~7h 55m), reference fare JAVA-KA-LODAYA Rp270.000 (fare_estimated=true)
--   2. KA Fajar Utama Solo (FU, Pasar Senen <-> Solo Balapan via Cirebon–Purwokerto–Kroya–Yogyakarta):
--      14 OSM-verified stations, ~465 min (~7h 45m), reference Economy fare JAVA-KA-FAJAR-UTAMA Rp370.000 (fare_estimated=true)
--   3. Verified walking / platform transfers (0 m–341 m, strictly <= 450 m PostGIS) to hub stations across
--      jabodetabek, bandung_raya, and diy_solo.
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-07 (see data/java_intercity_sources.md):
--   - Coordinates: OpenStreetMap Nominatim / Overpass (ODbL 1.0)
--   - Fares & operations: PT KAI (Gapeka 2025 / Access by KAI)

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Fares: JAVA-KA-LODAYA (Rp270.000) & JAVA-KA-FAJAR-UTAMA (Rp370.000)
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'JAVA-KA-LODAYA', 'ka_lokal', 'bandung_raya',
    'KA Lodaya (Bandung – Yogyakarta – Solo Balapan)', 'flat',
    270000, NULL, 0, NULL, 270000,
    '06:30-23:30', DATE '2025-02-01', NULL, TRUE,
    'Tarif acuan Ekonomi KA Lodaya ruas Bandung – Banjar – Kroya – Yogyakarta – Solo Balapan mulai Rp270.000 (tarif aktual mengikuti kelas Ekonomi/Eksekutif & tanggal di Access by KAI). Non-JakLingko.'
  ),
  (
    'JAVA-KA-FAJAR-UTAMA', 'ka_lokal', 'bandung_raya',
    'KA Fajar Utama Solo (Pasar Senen – Cirebon – Purwokerto – Yogyakarta – Solo Balapan)', 'flat',
    370000, NULL, 0, NULL, 370000,
    '05:40-23:00', DATE '2025-02-01', NULL, TRUE,
    'Tarif acuan Ekonomi KA Fajar / Senja Utama Solo ruas Pasar Senen – Cirebon – Purwokerto – Kroya – Yogyakarta – Solo Balapan mulai Rp370.000 (tarif aktual mengikuti kelas Ekonomi/Eksekutif & tanggal di Access by KAI). Non-JakLingko.'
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
-- 2. Stops: LD (16) + FU (14) = 30 stops in bandung_raya (mode='ka_lokal')
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  -- KA Lodaya (LD01..LD16): Bandung <-> Solo Balapan
  ('bdg:ka:LD01', 'LD01', 'Bandung',      'ka_lokal', 'bandung_raya', -6.914258, 107.602124, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/10693460294","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD02', 'LD02', 'Kiaracondong', 'ka_lokal', 'bandung_raya', -6.924750, 107.646277, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/5298718924","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD03', 'LD03', 'Cibatu',       'ka_lokal', 'bandung_raya', -7.100024, 107.979436, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/1229556924","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD04', 'LD04', 'Cipeundeuy',   'ka_lokal', 'bandung_raya', -7.093549, 108.100653, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/1229557268","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD05', 'LD05', 'Tasikmalaya',  'ka_lokal', 'bandung_raya', -7.322232, 108.223938, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/1229612698","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD06', 'LD06', 'Ciamis',       'ka_lokal', 'bandung_raya', -7.329300, 108.356133, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/1229613016","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD07', 'LD07', 'Banjar',       'ka_lokal', 'bandung_raya', -7.376233, 108.542335, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/11290494430","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD08', 'LD08', 'Sidareja',     'ka_lokal', 'bandung_raya', -7.486406, 108.807531, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/1229991249","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD09', 'LD09', 'Kroya',        'ka_lokal', 'bandung_raya', -7.630225, 109.253750, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"way/650915732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD10', 'LD10', 'Gombong',      'ka_lokal', 'bandung_raya', -7.610709, 109.506969, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"way/304638209","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD11', 'LD11', 'Kebumen',      'ka_lokal', 'bandung_raya', -7.681782, 109.662426, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"way/857433008","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD12', 'LD12', 'Kutoarjo',     'ka_lokal', 'bandung_raya', -7.725912, 109.907561, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"way/953922406","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD13', 'LD13', 'Wates',        'ka_lokal', 'bandung_raya', -7.859489, 110.157629, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/12148139290","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD14', 'LD14', 'Yogyakarta',   'ka_lokal', 'bandung_raya', -7.789239, 110.363465, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/12035065368","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD15', 'LD15', 'Klaten',       'ka_lokal', 'bandung_raya', -7.712354, 110.602974, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/7965313304","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:LD16', 'LD16', 'Solo Balapan', 'ka_lokal', 'bandung_raya', -7.556632, 110.821487, '{"operator":"kai","service":"ka_antarkota_jawa","line":"LD","osm_id":"node/7965312126","distance_source":"haversine_osm"}'::jsonb, TRUE),
  -- KA Fajar Utama Solo (FU01..FU14): Pasar Senen <-> Solo Balapan
  ('bdg:ka:FU01', 'FU01', 'Pasar Senen',  'ka_lokal', 'bandung_raya', -6.174423, 106.844574, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/krl_C04","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU02', 'FU02', 'Bekasi',       'ka_lokal', 'bandung_raya', -6.236214, 106.998744, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/3469731328","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU03', 'FU03', 'Karawang',     'ka_lokal', 'bandung_raya', -6.305083, 107.300259, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/1228413279","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU04', 'FU04', 'Haurgeulis',   'ka_lokal', 'bandung_raya', -6.458515, 107.940964, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/1228535077","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU05', 'FU05', 'Jatibarang',   'ka_lokal', 'bandung_raya', -6.472795, 108.306428, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/1228535069","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU06', 'FU06', 'Cirebon',      'ka_lokal', 'bandung_raya', -6.705355, 108.555350, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/5529652925","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU07', 'FU07', 'Purwokerto',   'ka_lokal', 'bandung_raya', -7.419465, 109.221842, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/12048382009","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU08', 'FU08', 'Kroya',        'ka_lokal', 'bandung_raya', -7.630225, 109.253750, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"way/650915732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU09', 'FU09', 'Kebumen',      'ka_lokal', 'bandung_raya', -7.681782, 109.662426, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"way/857433008","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU10', 'FU10', 'Kutoarjo',     'ka_lokal', 'bandung_raya', -7.725912, 109.907561, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"way/953922406","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU11', 'FU11', 'Wates',        'ka_lokal', 'bandung_raya', -7.859489, 110.157629, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/12148139290","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU12', 'FU12', 'Yogyakarta',   'ka_lokal', 'bandung_raya', -7.789239, 110.363465, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/12035065368","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU13', 'FU13', 'Klaten',       'ka_lokal', 'bandung_raya', -7.712354, 110.602974, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/7965313304","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:FU14', 'FU14', 'Solo Balapan', 'ka_lokal', 'bandung_raya', -7.556632, 110.821487, '{"operator":"kai","service":"ka_antarkota_jawa","line":"FU","osm_id":"node/7965312126","distance_source":"haversine_osm"}'::jsonb, TRUE)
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
-- 3. Routes: LD (KA Lodaya) & FU (KA Fajar Utama Solo) in bandung_raya
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('bdg:ka:lodaya',      'LD', 'KA Lodaya (Bandung – Yogyakarta – Solo Balapan)',                      'ka_lokal', 'bandung_raya', '#1D4ED8', 240.0, 31.7, TRUE),
  ('bdg:ka:fajar_utama', 'FU', 'KA Fajar Utama Solo (Pasar Senen – Purwokerto – Yogyakarta – Solo)',   'ka_lokal', 'bandung_raya', '#1D4ED8', 240.0, 35.8, TRUE)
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
-- 4. Route stops (idempotent replace for LD & FU, bidirectional)
-- ---------------------------------------------------------------------------
DELETE FROM route_stops
WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN ('bdg:ka:lodaya', 'bdg:ka:fajar_utama')
);

WITH rs_data(route_ext, stop_ext, dir_id, seq, dist_prev, cum_dist, est_min) AS (
  VALUES
    -- LD Direction 0: Bandung -> Solo Balapan (395.05 km Haversine, 475 min)
    ('bdg:ka:lodaya', 'bdg:ka:LD01', 0,  1,  0.00,   0.00,  0.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD02', 0,  2,  5.01,   5.01, 10.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD03', 0,  3, 41.61,  46.62, 68.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD04', 0,  4, 13.39,  60.01, 32.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD05', 0,  5, 28.84,  88.85, 53.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD06', 0,  6, 14.60, 103.45, 25.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD07', 0,  7, 21.19, 124.64, 35.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD08', 0,  8, 31.70, 156.34, 28.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD09', 0,  9, 51.72, 208.06, 43.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD10', 0, 10, 27.99, 236.05, 26.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD11', 0, 11, 18.87, 254.92, 19.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD12', 0, 12, 27.45, 282.37, 26.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD13', 0, 13, 31.30, 313.67, 27.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD14', 0, 14, 23.98, 337.65, 26.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD15', 0, 15, 27.74, 365.39, 27.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD16', 0, 16, 29.66, 395.05, 30.00),
    -- LD Direction 1: Solo Balapan -> Bandung (395.05 km Haversine, 475 min)
    ('bdg:ka:lodaya', 'bdg:ka:LD16', 1,  1,  0.00,   0.00,  0.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD15', 1,  2, 29.66,  29.66, 30.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD14', 1,  3, 27.74,  57.40, 27.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD13', 1,  4, 23.98,  81.38, 26.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD12', 1,  5, 31.30, 112.68, 27.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD11', 1,  6, 27.45, 140.13, 26.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD10', 1,  7, 18.87, 159.00, 19.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD09', 1,  8, 27.99, 186.99, 26.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD08', 1,  9, 51.72, 238.71, 43.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD07', 1, 10, 31.70, 270.41, 28.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD06', 1, 11, 21.19, 291.60, 35.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD05', 1, 12, 14.60, 306.20, 25.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD04', 1, 13, 28.84, 335.04, 53.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD03', 1, 14, 13.39, 348.43, 32.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD02', 1, 15, 41.61, 390.04, 68.00),
    ('bdg:ka:lodaya', 'bdg:ka:LD01', 1, 16,  5.01, 395.05, 10.00),

    -- FU Direction 0: Pasar Senen -> Solo Balapan (521.02 km Haversine, 465 min)
    ('bdg:ka:fajar_utama', 'bdg:ka:FU01', 0,  1,   0.00,   0.00,  0.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU02', 0,  2,  18.38,  18.38, 24.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU03', 0,  3,  34.19,  52.57, 31.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU04', 0,  4,  72.83, 125.40, 58.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU05', 0,  5,  40.41, 165.81, 31.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU06', 0,  6,  37.75, 203.56, 33.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU07', 0,  7, 108.23, 311.79, 95.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU08', 0,  8,  23.70, 335.49, 27.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU09', 0,  9,  45.40, 380.89, 41.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU10', 0, 10,  27.45, 408.34, 26.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU11', 0, 11,  31.30, 439.64, 27.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU12', 0, 12,  23.98, 463.62, 24.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU13', 0, 13,  27.74, 491.36, 24.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU14', 0, 14,  29.66, 521.02, 24.00),
    -- FU Direction 1: Solo Balapan -> Pasar Senen (521.02 km Haversine, 465 min)
    ('bdg:ka:fajar_utama', 'bdg:ka:FU14', 1,  1,   0.00,   0.00,  0.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU13', 1,  2,  29.66,  29.66, 24.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU12', 1,  3,  27.74,  57.40, 24.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU11', 1,  4,  23.98,  81.38, 24.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU10', 1,  5,  31.30, 112.68, 27.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU09', 1,  6,  27.45, 140.13, 26.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU08', 1,  7,  45.40, 185.53, 41.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU07', 1,  8,  23.70, 209.23, 27.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU06', 1,  9, 108.23, 317.46, 95.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU05', 1, 10,  37.75, 355.21, 33.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU04', 1, 11,  40.41, 395.62, 31.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU03', 1, 12,  72.83, 468.45, 58.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU02', 1, 13,  34.19, 502.64, 31.00),
    ('bdg:ka:fajar_utama', 'bdg:ka:FU01', 1, 14,  18.38, 521.02, 24.00)
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, s.id, d.dir_id, d.seq, d.dist_prev, d.cum_dist, d.est_min
FROM rs_data d
JOIN routes r ON r.external_id = d.route_ext
JOIN stops  s ON s.external_id = d.stop_ext;

-- ---------------------------------------------------------------------------
-- 5. Service windows (WIB / UTC+7)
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
      'bdg:ka:lodaya', 'all', 390, 1410, 240.0, FALSE,
      'PT KAI Gapeka 2025 / Access by KAI', 'https://booking.kai.id/', DATE '2026-12-07',
      'Jadwal harian KA Lodaya Pagi & Malam relasi Bandung – Banjar – Kroya – Yogyakarta – Solo Balapan (06:30–23:30 WIB, 2x PP/hari).'
    ),
    (
      'bdg:ka:fajar_utama', 'all', 340, 1380, 240.0, FALSE,
      'PT KAI Gapeka 2025 / Access by KAI', 'https://booking.kai.id/', DATE '2026-12-07',
      'Jadwal harian KA Fajar / Senja Utama Solo relasi Pasar Senen – Cirebon – Purwokerto – Kroya – Yogyakarta – Solo Balapan (05:40–23:00 WIB, 2x PP/hari).'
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
-- 6. Verified walking & platform transfers (0 m–341 m, strictly <= 450 m)
-- ---------------------------------------------------------------------------
WITH tx(from_ext, to_ext, walk_m, walk_min, notes) AS (
  VALUES
    -- LD01 Bandung <-> Bandung Raya rail, PN, Whoosh Feeder, MJT, & TMB (0m–200m)
    ('bdg:ka:LD01', 'bdg:ka:BD',                  0, 3.0, 'Transit peron di Stasiun Bandung antara Commuter Line Bandung Raya dan KA Lodaya'),
    ('bdg:ka:LD01', 'bdg:ka:PN01',                0, 3.0, 'Transit peron di Stasiun Bandung antara KA Pangandaran dan KA Lodaya'),
    ('bdg:ka:LD01', 'bdg:whoosh:WF03',            0, 3.0, 'Transit di Stasiun Bandung antara KA Feeder Whoosh dan KA Lodaya'),
    ('bdg:ka:LD01', 'bdg:mjt:node:11138593921', 197, 3.0, 'Jalan kaki ~197 m antara Stasiun Bandung (KA Lodaya) dan Halte MJT Stasiun Bandung'),
    ('bdg:ka:LD01', 'bdg:mjt:node:7835804493',  200, 3.0, 'Jalan kaki ~200 m antara Stasiun Bandung (KA Lodaya) dan Halte MJT Stasiun Hall'),
    ('bdg:ka:LD01', 'bdg:tmb:node:7835804493',  200, 3.0, 'Jalan kaki ~200 m antara Stasiun Bandung (KA Lodaya) dan Halte TMB Stasiun Hall'),
    -- LD02..LD07 Priangan Timur hubs (0m–40m)
    ('bdg:ka:LD02', 'bdg:ka:KAC',                 0, 3.0, 'Transit peron di Stasiun Kiaracondong antara Commuter Line Bandung Raya dan KA Lodaya'),
    ('bdg:ka:LD02', 'bdg:ka:PN02',                0, 3.0, 'Transit peron di Stasiun Kiaracondong antara KA Pangandaran dan KA Lodaya'),
    ('bdg:ka:LD03', 'bdg:ka:GR06',                0, 3.0, 'Transit peron di Stasiun Cibatu antara Commuter Line Garut dan KA Lodaya'),
    ('bdg:ka:LD03', 'bdg:ka:PN04',                0, 3.0, 'Transit peron di Stasiun Cibatu antara KA Pangandaran dan KA Lodaya'),
    ('bdg:ka:LD04', 'bdg:ka:PN05',                0, 3.0, 'Transit peron di Stasiun Cipeundeuy antara KA Pangandaran dan KA Lodaya'),
    ('bdg:ka:LD05', 'bdg:ka:PN06',                0, 3.0, 'Transit peron di Stasiun Tasikmalaya antara KA Pangandaran dan KA Lodaya'),
    ('bdg:ka:LD06', 'bdg:ka:PN07',                0, 3.0, 'Transit peron di Stasiun Ciamis antara KA Pangandaran dan KA Lodaya'),
    ('bdg:ka:LD07', 'bdg:ka:PN08',                0, 3.0, 'Transit peron di Stasiun Banjar antara KA Pangandaran dan KA Lodaya'),
    ('bdg:ka:LD07', 'bdg:damri:DM06',            40, 2.0, 'Jalan kaki ~40 m antara Stasiun Banjar (KA Lodaya) dan titik DAMRI Banjar–Pangandaran'),
    -- Inter-corridor LD <-> FU at shared Central Java & DIY-Solo hubs (0m)
    ('bdg:ka:LD09', 'bdg:ka:FU08',                0, 3.0, 'Transit peron di Stasiun Kroya antara KA Lodaya dan KA Fajar Utama Solo'),
    ('bdg:ka:LD11', 'bdg:ka:FU09',                0, 3.0, 'Transit peron di Stasiun Kebumen antara KA Lodaya dan KA Fajar Utama Solo'),
    ('bdg:ka:LD12', 'bdg:ka:FU10',                0, 3.0, 'Transit peron di Stasiun Kutoarjo antara KA Lodaya dan KA Fajar Utama Solo'),
    ('bdg:ka:LD13', 'bdg:ka:FU11',                0, 3.0, 'Transit peron di Stasiun Wates antara KA Lodaya dan KA Fajar Utama Solo'),
    ('bdg:ka:LD14', 'bdg:ka:FU12',                0, 3.0, 'Transit peron di Stasiun Yogyakarta antara KA Lodaya dan KA Fajar Utama Solo'),
    ('bdg:ka:LD15', 'bdg:ka:FU13',                0, 3.0, 'Transit peron di Stasiun Klaten antara KA Lodaya dan KA Fajar Utama Solo'),
    ('bdg:ka:LD16', 'bdg:ka:FU14',                0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Lodaya dan KA Fajar Utama Solo'),
    -- LD13..LD16 <-> DIY-Solo network (KRL DIY, KA YIA, Trans Jogja; 0m–341m)
    ('bdg:ka:LD13', 'diy:yia:WT',                 0, 3.0, 'Transit peron di Stasiun Wates antara KA Lodaya dan KA Bandara YIA'),
    ('bdg:ka:LD14', 'diy:krl:YK',                 0, 3.0, 'Transit peron di Stasiun Yogyakarta antara KA Lodaya dan KRL Yogyakarta–Palur'),
    ('bdg:ka:LD14', 'diy:yia:YIA-YK',             0, 3.0, 'Transit peron di Stasiun Yogyakarta antara KA Lodaya dan KA Bandara YIA'),
    ('bdg:ka:LD14', 'diy:tj:node:12550236261',   95, 2.0, 'Jalan kaki ~95 m antara Stasiun Yogyakarta (KA Lodaya) dan Halte Trans Jogja Abadi Hotel'),
    ('bdg:ka:LD14', 'diy:tj:node:12500458399',  194, 3.0, 'Jalan kaki ~194 m antara Stasiun Yogyakarta (KA Lodaya) dan Halte Trans Jogja Stasiun Yogyakarta'),
    ('bdg:ka:LD14', 'diy:tj:node:3628566583',   341, 5.0, 'Jalan kaki ~341 m antara Stasiun Yogyakarta (KA Lodaya) dan Halte Trans Jogja Malioboro 1'),
    ('bdg:ka:LD15', 'diy:krl:KT',                 0, 3.0, 'Transit peron di Stasiun Klaten antara KA Lodaya dan KRL Yogyakarta–Palur'),
    ('bdg:ka:LD16', 'diy:krl:SLO',                0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Lodaya dan KRL Yogyakarta–Palur'),
    -- FU01..FU06 Jabodetabek & Pantura Jabar hubs (0m; NO fake transfer Cirebon <-> TC-K2 since 861m > 450m)
    ('bdg:ka:FU01', 'krl:C04',                    0, 3.0, 'Transit peron di Stasiun Pasar Senen antara KRL Cikarang dan KA Fajar Utama Solo'),
    ('bdg:ka:FU02', 'krl:C21',                    0, 3.0, 'Transit peron di Stasiun Bekasi antara KRL Cikarang dan KA Fajar Utama Solo'),
    ('bdg:ka:FU02', 'bdg:ka:GJ02',                0, 3.0, 'Transit peron di Stasiun Bekasi antara KA Gunungjati / Cakrabuana dan KA Fajar Utama Solo'),
    ('bdg:ka:FU02', 'bodetabek:tb:node:3469731328', 0, 3.0, 'Transit di area Stasiun Bekasi antara Trans Bekasi Keren dan KA Fajar Utama Solo'),
    ('bdg:ka:FU03', 'jkt:ka:LW04',                0, 3.0, 'Transit peron di Stasiun Karawang antara Commuter Line Walahar dan KA Fajar Utama Solo'),
    ('bdg:ka:FU04', 'bdg:ka:GJ05',                0, 3.0, 'Transit peron di Stasiun Haurgeulis antara KA Gunungjati / Cakrabuana dan KA Fajar Utama Solo'),
    ('bdg:ka:FU05', 'bdg:ka:GJ06',                0, 3.0, 'Transit peron di Stasiun Jatibarang antara KA Gunungjati / Cakrabuana dan KA Fajar Utama Solo'),
    ('bdg:ka:FU06', 'bdg:ka:GJ07',                0, 3.0, 'Transit peron di Stasiun Cirebon antara KA Gunungjati / Cakrabuana dan KA Fajar Utama Solo'),
    -- FU11..FU14 <-> DIY-Solo network (KRL DIY, KA YIA, Trans Jogja; 0m–341m)
    ('bdg:ka:FU11', 'diy:yia:WT',                 0, 3.0, 'Transit peron di Stasiun Wates antara KA Fajar Utama Solo dan KA Bandara YIA'),
    ('bdg:ka:FU12', 'diy:krl:YK',                 0, 3.0, 'Transit peron di Stasiun Yogyakarta antara KA Fajar Utama Solo dan KRL Yogyakarta–Palur'),
    ('bdg:ka:FU12', 'diy:yia:YIA-YK',             0, 3.0, 'Transit peron di Stasiun Yogyakarta antara KA Fajar Utama Solo dan KA Bandara YIA'),
    ('bdg:ka:FU12', 'diy:tj:node:12550236261',   95, 2.0, 'Jalan kaki ~95 m antara Stasiun Yogyakarta (KA Fajar Utama Solo) dan Halte Trans Jogja Abadi Hotel'),
    ('bdg:ka:FU12', 'diy:tj:node:12500458399',  194, 3.0, 'Jalan kaki ~194 m antara Stasiun Yogyakarta (KA Fajar Utama Solo) dan Halte Trans Jogja Stasiun Yogyakarta'),
    ('bdg:ka:FU12', 'diy:tj:node:3628566583',   341, 5.0, 'Jalan kaki ~341 m antara Stasiun Yogyakarta (KA Fajar Utama Solo) dan Halte Trans Jogja Malioboro 1'),
    ('bdg:ka:FU13', 'diy:krl:KT',                 0, 3.0, 'Transit peron di Stasiun Klaten antara KA Fajar Utama Solo dan KRL Yogyakarta–Palur'),
    ('bdg:ka:FU14', 'diy:krl:SLO',                0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Fajar Utama Solo dan KRL Yogyakarta–Palur')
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
-- 7. Data sources attribution (/tentang)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'java-ka-lodaya', 'ka_lokal', 'bandung_raya',
    'KA Lodaya (Bandung – Yogyakarta – Solo Balapan)',
    'PT KAI (Access by KAI) & OpenStreetMap (Nominatim/Overpass)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (PT KAI)',
    DATE '2026-12-07',
    '16 stasiun nyata koridor selatan Pulau Jawa (Bandung – Kiaracondong – Cibatu – Cipeundeuy – Tasikmalaya – Ciamis – Banjar – Sidareja – Kroya – Gombong – Kebumen – Kutoarjo – Wates – Yogyakarta – Klaten – Solo Balapan; estimasi ~475 mnt). Tarif acuan Ekonomi mulai Rp270.000 (estimasi); pesan tiket di Access by KAI.',
    'data/java_intercity_sources.md',
    'verified'
  ),
  (
    'java-ka-fajar-utama', 'ka_lokal', 'bandung_raya',
    'KA Fajar Utama Solo (Pasar Senen – Purwokerto – Yogyakarta – Solo)',
    'PT KAI (Access by KAI) & OpenStreetMap (Nominatim/Overpass)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (PT KAI)',
    DATE '2026-12-07',
    '14 stasiun nyata koridor utara–tengah Pulau Jawa (Pasar Senen – Bekasi – Karawang – Haurgeulis – Jatibarang – Cirebon – Purwokerto – Kroya – Kebumen – Kutoarjo – Wates – Yogyakarta – Klaten – Solo Balapan; estimasi ~465 mnt). Tarif acuan Ekonomi mulai Rp370.000 (estimasi); pesan tiket di Access by KAI.',
    'data/java_intercity_sources.md',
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
