-- Migration 034: Surabaya Raya & East Java Rail Backbone — SC, AE, PN, PW, JG
--   Opens active region 'surabaya_raya' (connected into the 5-region Java rail spine)
--   reusing existing mode 'ka_lokal' (zero CHECK constraint changes, zero new mode buttons):
--   1. Region 'surabaya_raya' (Surabaya Raya, Jawa, Asia/Jakarta, center -7.2575, 112.7521, zoom 11, active)
--   2. KA Sancaka (SC, Yogyakarta <-> Surabaya Gubeng via Klaten–Solo Balapan–Madiun–Nganjuk–Jombang–Mojokerto):
--      8 OSM-verified stations, ~279.7 km, ~240 min, 06:35-22:15 WIB, reference Economy fare JTG-KA-SANCAKA Rp220.000
--   3. KA Ambarawa Ekspres (AE, Semarang Poncol <-> Surabaya Pasarturi via Semarang Tawang–Ngrombo–Kradenan–
--      Randublatung–Cepu–Bojonegoro–Babat–Lamongan): 10 OSM-verified stations, ~264.3 km, ~265 min,
--      06:15-16:28 WIB (approx.), reference Economy fare JTG-KA-AMBARAWA Rp100.000
--   4. Commuter Line Penataran (PN, Surabaya Kota <-> Malang via Surabaya Gubeng–Wonokromo–Waru–Sidoarjo–
--      Porong–Bangil–Lawang–Singosari): 10 OSM-verified stations, ~89.5 km, ~185 min, 04:15-23:18 WIB,
--      distance PSO fare JTG-CL-PENATARAN Rp10.000 + Rp2.000/48 km (max Rp30.000)
--   5. KA Probowangi (PW, Surabaya Gubeng <-> Ketapang via Sidoarjo–Bangil–Pasuruan–Probolinggo–Lumajang
--      (eks-Klakah)–Tanggul–Rambipuji–Jember–Kalisat–Kalibaru–Kalisetail–Rogojampi–Banyuwangi Kota):
--      15 OSM-verified stations, ~270.8 km, ~398 min, 05:20-23:56 WIB, reference full-route fare JTG-KA-PROBOWANGI Rp56.000
--   6. Commuter Line Jenggala (JG, Surabaya Pasarturi <-> Mojokerto via Surabaya Gubeng–Wonokromo):
--      4 OSM-verified boarding stops, ~46.0 km, ~84 min, 03:25-21:45 WIB, flat fare JTG-CL-JENGGALA Rp5.000.
--      NOTE: Surabaya Kota is a pass-through ("Pos Surabaya Kota ls") on GAPEKA 2026 Jenggala, not a boarding stop.
--   7. Verified 0 m platform transfers at Yogyakarta, Solo Balapan, Semarang Poncol/Tawang, Surabaya Gubeng,
--      Surabaya Pasarturi, Wonokromo, Mojokerto, Sidoarjo, and Bangil (all <= 450 m PostGIS).
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-08 (see data/jatim_rail_sources.md):
--   - Coordinates: OpenStreetMap Nominatim / OSM API (ODbL 1.0)
--   - Fares & operations: PT KAI / KAI Commuter GAPEKA 2026, 168Railway, Traveloka, tiket.com

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Region: Surabaya Raya (active, WIB)
-- ---------------------------------------------------------------------------
INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('surabaya_raya', 'Surabaya Raya', 'Jawa', 'Asia/Jakarta', -7.2575, 112.7521, 11, 'active')
ON CONFLICT (code) DO UPDATE SET
  name         = EXCLUDED.name,
  island       = EXCLUDED.island,
  timezone     = EXCLUDED.timezone,
  center_lat   = EXCLUDED.center_lat,
  center_lng   = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status       = EXCLUDED.status;

-- ---------------------------------------------------------------------------
-- 2. Fares: SC, AE, PN, PW, JG
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'JTG-KA-SANCAKA', 'ka_lokal', 'surabaya_raya',
    'KA Sancaka (Yogyakarta – Surabaya Gubeng)', 'flat',
    220000, NULL, 0, NULL, 220000,
    '06:35-22:15', DATE '2026-12-01', NULL, TRUE,
    'Tarif acuan Ekonomi KA Sancaka mulai Rp220.000 (kisaran Ekonomi Rp220.000–Rp290.000; Eksekutif Rp285.000–Rp330.000, dinamis). Tarif aktual mengikuti relasi, kelas, dan tanggal di Access by KAI. Non-JakLingko.'
  ),
  (
    'JTG-KA-AMBARAWA', 'ka_lokal', 'surabaya_raya',
    'KA Ambarawa Ekspres (Semarang Poncol – Surabaya Pasarturi)', 'flat',
    100000, NULL, 0, NULL, 100000,
    '06:15-16:28', DATE '2026-12-01', NULL, TRUE,
    'Tarif acuan Ekonomi KA Ambarawa Ekspres mulai Rp100.000 (kisaran Rp100.000–Rp120.000). Jadwal 2026 dilaporkan bervariasi (08:00/13:15 vs 08:30/11:40) sehingga jendela layanan ditandai asumsi. Non-JakLingko.'
  ),
  (
    'JTG-CL-PENATARAN', 'ka_lokal', 'surabaya_raya',
    'Commuter Line Penataran (Surabaya Kota – Malang)', 'distance',
    10000, 47, 2000, 48, 30000,
    '04:15-23:18', DATE '2026-12-01', NULL, TRUE,
    'Tarif PSO berbasis jarak: Rp10.000 untuk <=47 km, +Rp2.000 per 48 km berikutnya, maksimum Rp30.000. Relasi Surabaya–Malang (~89,5 km) sekitar Rp12.000.'
  ),
  (
    'JTG-KA-PROBOWANGI', 'ka_lokal', 'surabaya_raya',
    'KA Probowangi (Surabaya Gubeng – Ketapang)', 'flat',
    56000, NULL, 0, NULL, 56000,
    '05:20-23:56', DATE '2026-12-01', NULL, TRUE,
    'Tarif acuan penuh KA Probowangi Rp56.000 (PSO: <=98 km Rp27.000; 98–209 km Rp29.000; >209 km Rp56.000). Tarif aktual mengikuti relasi dan tanggal di Access by KAI. Non-JakLingko.'
  ),
  (
    'JTG-CL-JENGGALA', 'ka_lokal', 'surabaya_raya',
    'Commuter Line Jenggala (Surabaya Pasarturi – Mojokerto)', 'flat',
    5000, NULL, 0, NULL, 5000,
    '03:25-21:45', DATE '2026-12-01', NULL, TRUE,
    'Tarif flat Commuter Line Jenggala Rp5.000 untuk relasi Surabaya Pasarturi – Mojokerto (via Surabaya Gubeng–Wonokromo). Surabaya Kota hanya dilintasi, bukan perhentian.'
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
-- 3. Stops: SC (8) + AE (10) + PN (10) + PW (15) + JG (4) = 47 stops
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  -- KA Sancaka (SC01..SC08): Yogyakarta <-> Surabaya Gubeng
  ('sby:ka:SC01', 'SC01', 'Yogyakarta',       'ka_lokal', 'surabaya_raya', -7.7892485, 110.3635936, '{"operator":"kai","service":"ka_jatim","line":"SC","osm_id":"way/292847500","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:SC02', 'SC02', 'Klaten',           'ka_lokal', 'surabaya_raya', -7.7123106, 110.6028892, '{"operator":"kai","service":"ka_jatim","line":"SC","osm_id":"way/509468227","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:SC03', 'SC03', 'Solo Balapan',     'ka_lokal', 'surabaya_raya', -7.5570655, 110.8213016, '{"operator":"kai","service":"ka_jatim","line":"SC","osm_id":"way/329867607","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:SC04', 'SC04', 'Madiun',           'ka_lokal', 'surabaya_raya', -7.6188370, 111.5246205, '{"operator":"kai","service":"ka_jatim","line":"SC","osm_id":"way/345716348","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:SC05', 'SC05', 'Nganjuk',          'ka_lokal', 'surabaya_raya', -7.6001167, 111.9029256, '{"operator":"kai","service":"ka_jatim","line":"SC","osm_id":"way/1191960162","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:SC06', 'SC06', 'Jombang',          'ka_lokal', 'surabaya_raya', -7.5580145, 112.2332659, '{"operator":"kai","service":"ka_jatim","line":"SC","osm_id":"way/367102622","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:SC07', 'SC07', 'Mojokerto',        'ka_lokal', 'surabaya_raya', -7.4723503, 112.4340497, '{"operator":"kai","service":"ka_jatim","line":"SC","osm_id":"way/464635360","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:SC08', 'SC08', 'Surabaya Gubeng',  'ka_lokal', 'surabaya_raya', -7.2653107, 112.7526427, '{"operator":"kai","service":"ka_jatim","line":"SC","osm_id":"way/314689113","distance_source":"haversine_osm"}'::jsonb, TRUE),
  -- KA Ambarawa Ekspres (AE01..AE10): Semarang Poncol <-> Surabaya Pasarturi
  ('sby:ka:AE01', 'AE01', 'Semarang Poncol',  'ka_lokal', 'surabaya_raya', -6.9730060, 110.4147552, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"way/23960267","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:AE02', 'AE02', 'Semarang Tawang',  'ka_lokal', 'surabaya_raya', -6.9644456, 110.4278594, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"way/23960262","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:AE03', 'AE03', 'Ngrombo',          'ka_lokal', 'surabaya_raya', -7.1452499, 110.9006662, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"way/1085772929","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:AE04', 'AE04', 'Kradenan',         'ka_lokal', 'surabaya_raya', -7.1479671, 111.1125498, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"node/7555372496","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:AE05', 'AE05', 'Randublatung',     'ka_lokal', 'surabaya_raya', -7.1923119, 111.3979532, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"way/1335865902","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:AE06', 'AE06', 'Cepu',             'ka_lokal', 'surabaya_raya', -7.1544472, 111.5906525, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"way/643727181","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:AE07', 'AE07', 'Bojonegoro',       'ka_lokal', 'surabaya_raya', -7.1642103, 111.8868232, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"way/515039716","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:AE08', 'AE08', 'Babat',            'ka_lokal', 'surabaya_raya', -7.1060402, 112.1687506, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"way/638560405","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:AE09', 'AE09', 'Lamongan',         'ka_lokal', 'surabaya_raya', -7.1125634, 112.4202193, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"way/635305055","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:AE10', 'AE10', 'Surabaya Pasarturi', 'ka_lokal', 'surabaya_raya', -7.2482618, 112.7311334, '{"operator":"kai","service":"ka_jatim","line":"AE","osm_id":"way/422325280","distance_source":"haversine_osm"}'::jsonb, TRUE),
  -- Commuter Line Penataran (PN01..PN10): Surabaya Kota <-> Malang
  ('sby:ka:PN01', 'PN01', 'Surabaya Kota',    'ka_lokal', 'surabaya_raya', -7.2429674, 112.7413172, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/279572424","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PN02', 'PN02', 'Surabaya Gubeng',  'ka_lokal', 'surabaya_raya', -7.2653107, 112.7526427, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/314689113","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PN03', 'PN03', 'Wonokromo',        'ka_lokal', 'surabaya_raya', -7.3019281, 112.7390947, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/376498697","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PN04', 'PN04', 'Waru',             'ka_lokal', 'surabaya_raya', -7.3526577, 112.7292664, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/485786537","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PN05', 'PN05', 'Sidoarjo',         'ka_lokal', 'surabaya_raya', -7.4570362, 112.7128212, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/367072983","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PN06', 'PN06', 'Porong',           'ka_lokal', 'surabaya_raya', -7.5383745, 112.7016659, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/815094692","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PN07', 'PN07', 'Bangil',           'ka_lokal', 'surabaya_raya', -7.5988368, 112.7784832, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/1099970105","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PN08', 'PN08', 'Lawang',           'ka_lokal', 'surabaya_raya', -7.8366700, 112.6977246, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/1337739609","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PN09', 'PN09', 'Singosari',        'ka_lokal', 'surabaya_raya', -7.8969745, 112.6660612, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/530717511","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PN10', 'PN10', 'Malang',           'ka_lokal', 'surabaya_raya', -7.9775053, 112.6370284, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"PN","osm_id":"way/427952883","distance_source":"haversine_osm"}'::jsonb, TRUE),
  -- KA Probowangi (PW01..PW15): Surabaya Gubeng <-> Ketapang
  ('sby:ka:PW01', 'PW01', 'Surabaya Gubeng',  'ka_lokal', 'surabaya_raya', -7.2653107, 112.7526427, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/314689113","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW02', 'PW02', 'Sidoarjo',         'ka_lokal', 'surabaya_raya', -7.4570362, 112.7128212, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/367072983","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW03', 'PW03', 'Bangil',           'ka_lokal', 'surabaya_raya', -7.5988368, 112.7784832, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/1099970105","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW04', 'PW04', 'Pasuruan',         'ka_lokal', 'surabaya_raya', -7.6378322, 112.9099571, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/1084071347","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW05', 'PW05', 'Probolinggo',      'ka_lokal', 'surabaya_raya', -7.7428954, 113.2159683, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/616519760","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW06', 'PW06', 'Lumajang (eks-Klakah)', 'ka_lokal', 'surabaya_raya', -7.9941566, 113.2493630, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"node/1360653416","old_name":"Klakah","ref":"KK","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW07', 'PW07', 'Tanggul',          'ka_lokal', 'surabaya_raya', -8.1626667, 113.4482998, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/637846977","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW08', 'PW08', 'Rambipuji',        'ka_lokal', 'surabaya_raya', -8.2033966, 113.6144165, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/648331130","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW09', 'PW09', 'Jember',           'ka_lokal', 'surabaya_raya', -8.1646637, 113.7037285, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/157804607","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW10', 'PW10', 'Kalisat',          'ka_lokal', 'surabaya_raya', -8.1269814, 113.8122902, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/1265000897","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW11', 'PW11', 'Kalibaru',         'ka_lokal', 'surabaya_raya', -8.2888554, 113.9844113, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/1346650219","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW12', 'PW12', 'Kalisetail',       'ka_lokal', 'surabaya_raya', -8.3028339, 114.1398184, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/363850437","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW13', 'PW13', 'Rogojampi',        'ka_lokal', 'surabaya_raya', -8.3047913, 114.2925468, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/641122957","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW14', 'PW14', 'Banyuwangi Kota',  'ka_lokal', 'surabaya_raya', -8.2229398, 114.3407993, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/650849013","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:PW15', 'PW15', 'Ketapang',         'ka_lokal', 'surabaya_raya', -8.1411798, 114.3972817, '{"operator":"kai","service":"ka_jatim","line":"PW","osm_id":"way/437989840","distance_source":"haversine_osm"}'::jsonb, TRUE),
  -- Commuter Line Jenggala (JG01..JG04): Surabaya Pasarturi <-> Mojokerto
  -- Surabaya Kota is intentionally excluded: GAPEKA 2026 shows "Pos Surabaya Kota ls" (pass-through).
  ('sby:ka:JG01', 'JG01', 'Surabaya Pasarturi', 'ka_lokal', 'surabaya_raya', -7.2482618, 112.7311334, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"JG","osm_id":"way/422325280","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:JG02', 'JG02', 'Surabaya Gubeng',  'ka_lokal', 'surabaya_raya', -7.2653107, 112.7526427, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"JG","osm_id":"way/314689113","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:JG03', 'JG03', 'Wonokromo',        'ka_lokal', 'surabaya_raya', -7.3019281, 112.7390947, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"JG","osm_id":"way/376498697","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('sby:ka:JG04', 'JG04', 'Mojokerto',        'ka_lokal', 'surabaya_raya', -7.4723503, 112.4340497, '{"operator":"kai_commuter","service":"commuter_surabaya","line":"JG","osm_id":"way/464635360","distance_source":"haversine_osm"}'::jsonb, TRUE)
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
-- 4. Routes: SC, AE, PN, PW, JG in surabaya_raya
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('sby:ka:sancaka',         'SC', 'KA Sancaka (Yogyakarta – Surabaya Gubeng)', 'ka_lokal', 'surabaya_raya', '#1D4ED8', 120.0, 30.0, TRUE),
  ('sby:ka:ambarawa-ekspres', 'AE', 'KA Ambarawa Ekspres (Semarang Poncol – Surabaya Pasarturi)', 'ka_lokal', 'surabaya_raya', '#0F766E', 240.0, 26.5, TRUE),
  ('sby:ka:penataran',        'PN', 'Commuter Line Penataran (Surabaya Kota – Malang)', 'ka_lokal', 'surabaya_raya', '#7C3AED', 120.0, 18.5, TRUE),
  ('sby:ka:probowangi',       'PW', 'KA Probowangi (Surabaya Gubeng – Ketapang)', 'ka_lokal', 'surabaya_raya', '#B45309', 720.0, 26.5, TRUE),
  ('sby:ka:jenggala',         'JG', 'Commuter Line Jenggala (Surabaya Pasarturi – Mojokerto)', 'ka_lokal', 'surabaya_raya', '#0EA5E9', 45.0, 21.0, TRUE)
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
-- 5. Route stops (idempotent replace for all 5 routes, bidirectional)
--    Distances and segment minutes are derived from the OSM coordinates so the
--    pattern stays normalized; JG has 4 boarding stops (no Surabaya Kota).
-- ---------------------------------------------------------------------------
DELETE FROM route_stops
WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN (
    'sby:ka:sancaka', 'sby:ka:ambarawa-ekspres', 'sby:ka:penataran', 'sby:ka:probowangi', 'sby:ka:jenggala'
  )
);

WITH fwd(route_ext, stop_ext, seq) AS (
  VALUES
    -- SC Direction 0: Yogyakarta -> Surabaya Gubeng
    ('sby:ka:sancaka', 'sby:ka:SC01', 1),
    ('sby:ka:sancaka', 'sby:ka:SC02', 2),
    ('sby:ka:sancaka', 'sby:ka:SC03', 3),
    ('sby:ka:sancaka', 'sby:ka:SC04', 4),
    ('sby:ka:sancaka', 'sby:ka:SC05', 5),
    ('sby:ka:sancaka', 'sby:ka:SC06', 6),
    ('sby:ka:sancaka', 'sby:ka:SC07', 7),
    ('sby:ka:sancaka', 'sby:ka:SC08', 8),
    -- AE Direction 0: Semarang Poncol -> Surabaya Pasarturi
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE01', 1),
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE02', 2),
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE03', 3),
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE04', 4),
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE05', 5),
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE06', 6),
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE07', 7),
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE08', 8),
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE09', 9),
    ('sby:ka:ambarawa-ekspres', 'sby:ka:AE10', 10),
    -- PN Direction 0: Surabaya Kota -> Malang
    ('sby:ka:penataran', 'sby:ka:PN01', 1),
    ('sby:ka:penataran', 'sby:ka:PN02', 2),
    ('sby:ka:penataran', 'sby:ka:PN03', 3),
    ('sby:ka:penataran', 'sby:ka:PN04', 4),
    ('sby:ka:penataran', 'sby:ka:PN05', 5),
    ('sby:ka:penataran', 'sby:ka:PN06', 6),
    ('sby:ka:penataran', 'sby:ka:PN07', 7),
    ('sby:ka:penataran', 'sby:ka:PN08', 8),
    ('sby:ka:penataran', 'sby:ka:PN09', 9),
    ('sby:ka:penataran', 'sby:ka:PN10', 10),
    -- PW Direction 0: Surabaya Gubeng -> Ketapang
    ('sby:ka:probowangi', 'sby:ka:PW01', 1),
    ('sby:ka:probowangi', 'sby:ka:PW02', 2),
    ('sby:ka:probowangi', 'sby:ka:PW03', 3),
    ('sby:ka:probowangi', 'sby:ka:PW04', 4),
    ('sby:ka:probowangi', 'sby:ka:PW05', 5),
    ('sby:ka:probowangi', 'sby:ka:PW06', 6),
    ('sby:ka:probowangi', 'sby:ka:PW07', 7),
    ('sby:ka:probowangi', 'sby:ka:PW08', 8),
    ('sby:ka:probowangi', 'sby:ka:PW09', 9),
    ('sby:ka:probowangi', 'sby:ka:PW10', 10),
    ('sby:ka:probowangi', 'sby:ka:PW11', 11),
    ('sby:ka:probowangi', 'sby:ka:PW12', 12),
    ('sby:ka:probowangi', 'sby:ka:PW13', 13),
    ('sby:ka:probowangi', 'sby:ka:PW14', 14),
    ('sby:ka:probowangi', 'sby:ka:PW15', 15),
    -- JG Direction 0: Surabaya Pasarturi -> Mojokerto (4 boarding stops)
    ('sby:ka:jenggala', 'sby:ka:JG01', 1),
    ('sby:ka:jenggala', 'sby:ka:JG02', 2),
    ('sby:ka:jenggala', 'sby:ka:JG03', 3),
    ('sby:ka:jenggala', 'sby:ka:JG04', 4)
),
patterns AS (
  SELECT route_ext, stop_ext, 0::int AS dir_id, seq FROM fwd
  UNION ALL
  SELECT route_ext, stop_ext, 1::int AS dir_id,
         (COUNT(*) OVER (PARTITION BY route_ext) + 1 - seq)::int AS seq
  FROM fwd
),
params(route_ext, total_minutes) AS (
  VALUES
    ('sby:ka:sancaka', 240),
    ('sby:ka:ambarawa-ekspres', 265),
    ('sby:ka:penataran', 185),
    ('sby:ka:probowangi', 398),
    ('sby:ka:jenggala', 84)
),
calc AS (
  SELECT p.route_ext, p.stop_ext, p.dir_id, p.seq, s.latitude, s.longitude,
    CASE
      WHEN LAG(s.longitude) OVER w IS NULL THEN NULL
      ELSE ST_DistanceSphere(
        ST_SetSRID(ST_MakePoint(LAG(s.longitude) OVER w, LAG(s.latitude) OVER w), 4326),
        ST_SetSRID(ST_MakePoint(s.longitude, s.latitude), 4326)
      ) / 1000.0
    END AS dist_prev
  FROM patterns p
  JOIN stops s ON s.external_id = p.stop_ext
  WINDOW w AS (PARTITION BY p.route_ext, p.dir_id ORDER BY p.seq)
),
tot AS (
  SELECT c.*,
    SUM(COALESCE(c.dist_prev, 0)) OVER (PARTITION BY c.route_ext, c.dir_id) AS total_dist
  FROM calc c
),
cum AS (
  SELECT t.*,
    SUM(COALESCE(t.dist_prev, 0)) OVER (PARTITION BY t.route_ext, t.dir_id ORDER BY t.seq) AS cum_dist,
    ROUND(
      (SUM(COALESCE(t.dist_prev, 0)) OVER (PARTITION BY t.route_ext, t.dir_id ORDER BY t.seq)
        / NULLIF(t.total_dist, 0) * p.total_minutes)::numeric,
      2
    ) AS cum_min
  FROM tot t
  JOIN params p ON p.route_ext = t.route_ext
)
INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
SELECT r.id, s.id, c.dir_id, c.seq,
  ROUND(COALESCE(c.dist_prev, 0)::numeric, 2),
  ROUND(c.cum_dist::numeric, 2),
  ROUND((c.cum_min - LAG(c.cum_min, 1, 0) OVER (PARTITION BY c.route_ext, c.dir_id ORDER BY c.seq))::numeric, 2)
FROM cum c
JOIN routes r ON r.external_id = c.route_ext
JOIN stops s ON s.external_id = c.stop_ext;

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
      'sby:ka:sancaka', 'all', 395, 1335, 120.0, FALSE,
      'PT KAI GAPEKA 2026 / Access by KAI', 'https://booking.kai.id/', DATE '2026-12-08',
      'KA Sancaka harian Yogyakarta – Surabaya Gubeng (06:35–22:15 WIB; 8 perjalanan/hari).'
    ),
    (
      'sby:ka:ambarawa-ekspres', 'all', 375, 988, 240.0, TRUE,
      'PT KAI GAPEKA 2026 / Traveloka & tiket.com', 'https://booking.kai.id/', DATE '2026-12-08',
      'KA Ambarawa Ekspres Semarang Poncol – Surabaya Pasarturi; jadwal 2026 dilaporkan bervariasi (08:00/13:15 vs 08:30/11:40), jendela 06:15–16:28 WIB adalah asumsi.'
    ),
    (
      'sby:ka:penataran', 'all', 255, 1398, 120.0, FALSE,
      'KAI Commuter GAPEKA 2026 (Wilayah 8 Surabaya)', 'https://kci.id/', DATE '2026-12-08',
      'Commuter Line Penataran Surabaya Kota – Malang (04:15–23:18 WIB; 8 perjalanan/hari).'
    ),
    (
      'sby:ka:probowangi', 'all', 320, 1436, 720.0, FALSE,
      'PT KAI GAPEKA 2026 / Access by KAI', 'https://booking.kai.id/', DATE '2026-12-08',
      'KA Probowangi Surabaya Gubeng – Ketapang (05:20–23:56 WIB; 2 perjalanan/hari).'
    ),
    (
      'sby:ka:jenggala', 'all', 205, 1305, 45.0, FALSE,
      'KAI Commuter GAPEKA 2026 / 168Railway', 'https://168railway.com/gapeka-2026/krl/jenggala', DATE '2026-12-08',
      'Commuter Line Jenggala 23 perjalanan/hari (03:25–21:45 WIB). Surabaya Kota hanya dilintasi ("Pos Surabaya Kota ls").'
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
-- 7. Verified platform transfers (22 bidirectional pairs, all 0 m <= 450 m)
-- ---------------------------------------------------------------------------
WITH tx(from_ext, to_ext, walk_m, walk_min, notes) AS (
  VALUES
    -- Yogyakarta hub (SC01 <-> KRL DIY YK, LD14, FU12; 0 m)
    ('sby:ka:SC01', 'diy:krl:YK',  0, 3.0, 'Transit peron di Stasiun Yogyakarta antara KA Sancaka dan KRL Yogyakarta–Palur'),
    ('sby:ka:SC01', 'bdg:ka:LD14', 0, 3.0, 'Transit peron di Stasiun Yogyakarta antara KA Sancaka dan KA Lodaya'),
    ('sby:ka:SC01', 'bdg:ka:FU12', 0, 3.0, 'Transit peron di Stasiun Yogyakarta antara KA Sancaka dan KA Fajar Utama Solo'),
    -- Solo Balapan hub (SC03 <-> KRL DIY SLO, LD16, FU14, JM14; 0 m)
    ('sby:ka:SC03', 'diy:krl:SLO', 0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Sancaka dan KRL Yogyakarta–Palur'),
    ('sby:ka:SC03', 'bdg:ka:LD16', 0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Sancaka dan KA Lodaya'),
    ('sby:ka:SC03', 'bdg:ka:FU14', 0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Sancaka dan KA Fajar Utama Solo'),
    ('sby:ka:SC03', 'smg:ka:JM14', 0, 3.0, 'Transit peron di Stasiun Solo Balapan antara KA Sancaka dan KA Joglosemarkerto'),
    -- Semarang hubs (AE01/02 <-> JM/KG; 0 m)
    ('sby:ka:AE01', 'smg:ka:JM09', 0, 3.0, 'Transit peron di Stasiun Semarang Poncol antara KA Ambarawa Ekspres dan KA Joglosemarkerto'),
    ('sby:ka:AE01', 'smg:ka:KG07', 0, 3.0, 'Transit peron di Stasiun Semarang Poncol antara KA Ambarawa Ekspres dan KA Kaligung'),
    ('sby:ka:AE02', 'smg:ka:JM10', 0, 3.0, 'Transit peron di Stasiun Semarang Tawang antara KA Ambarawa Ekspres dan KA Joglosemarkerto'),
    ('sby:ka:AE02', 'smg:ka:KG08', 0, 3.0, 'Transit peron di Stasiun Semarang Tawang antara KA Ambarawa Ekspres dan KA Kaligung'),
    -- Surabaya Gubeng hub (SC08, PN02, PW01, JG02; 6 pairs, 0 m)
    ('sby:ka:SC08', 'sby:ka:PN02', 0, 3.0, 'Transit peron di Stasiun Surabaya Gubeng antara KA Sancaka dan Commuter Line Penataran'),
    ('sby:ka:SC08', 'sby:ka:PW01', 0, 3.0, 'Transit peron di Stasiun Surabaya Gubeng antara KA Sancaka dan KA Probowangi'),
    ('sby:ka:SC08', 'sby:ka:JG02', 0, 3.0, 'Transit peron di Stasiun Surabaya Gubeng antara KA Sancaka dan Commuter Line Jenggala'),
    ('sby:ka:PN02', 'sby:ka:PW01', 0, 3.0, 'Transit peron di Stasiun Surabaya Gubeng antara Commuter Line Penataran dan KA Probowangi'),
    ('sby:ka:PN02', 'sby:ka:JG02', 0, 3.0, 'Transit peron di Stasiun Surabaya Gubeng antara Commuter Line Penataran dan Commuter Line Jenggala'),
    ('sby:ka:PW01', 'sby:ka:JG02', 0, 3.0, 'Transit peron di Stasiun Surabaya Gubeng antara KA Probowangi dan Commuter Line Jenggala'),
    -- Surabaya Pasarturi hub (AE10 <-> JG01; 0 m)
    ('sby:ka:AE10', 'sby:ka:JG01', 0, 3.0, 'Transit peron di Stasiun Surabaya Pasarturi antara KA Ambarawa Ekspres dan Commuter Line Jenggala'),
    -- Wonokromo (PN03 <-> JG03; 0 m)
    ('sby:ka:PN03', 'sby:ka:JG03', 0, 3.0, 'Transit peron di Stasiun Wonokromo antara Commuter Line Penataran dan Commuter Line Jenggala'),
    -- Mojokerto (SC07 <-> JG04; 0 m)
    ('sby:ka:SC07', 'sby:ka:JG04', 0, 3.0, 'Transit peron di Stasiun Mojokerto antara KA Sancaka dan Commuter Line Jenggala'),
    -- Sidoarjo (PN05 <-> PW02; 0 m)
    ('sby:ka:PN05', 'sby:ka:PW02', 0, 3.0, 'Transit peron di Stasiun Sidoarjo antara Commuter Line Penataran dan KA Probowangi'),
    -- Bangil (PN07 <-> PW03; 0 m)
    ('sby:ka:PN07', 'sby:ka:PW03', 0, 3.0, 'Transit peron di Stasiun Bangil antara Commuter Line Penataran dan KA Probowangi')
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
    'jtg-ka-sancaka', 'ka_lokal', 'surabaya_raya',
    'KA Sancaka (Yogyakarta – Surabaya Gubeng)',
    'PT KAI (GAPEKA 2026 / Access by KAI) & OpenStreetMap (Nominatim)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (PT KAI)',
    DATE '2026-12-08',
    '8 stasiun nyata koridor Yogyakarta – Klaten – Solo Balapan – Madiun – Nganjuk – Jombang – Mojokerto – Surabaya Gubeng (~279,7 km, ~240 mnt, 06:35–22:15 WIB; 8 perjalanan/hari). Tarif acuan Ekonomi mulai Rp220.000 (estimasi dinamis).',
    'data/jatim_rail_sources.md',
    'verified'
  ),
  (
    'jtg-ka-ambarawa-ekspres', 'ka_lokal', 'surabaya_raya',
    'KA Ambarawa Ekspres (Semarang Poncol – Surabaya Pasarturi)',
    'PT KAI (GAPEKA 2026 / Access by KAI) & OpenStreetMap (Nominatim)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (PT KAI)',
    DATE '2026-12-08',
    '10 stasiun nyata koridor Semarang Poncol – Semarang Tawang – Ngrombo – Kradenan – Randublatung – Cepu – Bojonegoro – Babat – Lamongan – Surabaya Pasarturi (~264,3 km, ~265 mnt). Jadwal 2026 bervariasi; jendela 06:15–16:28 WIB ditandai asumsi. Tarif acuan Ekonomi mulai Rp100.000.',
    'data/jatim_rail_sources.md',
    'verified'
  ),
  (
    'jtg-cl-penataran', 'ka_lokal', 'surabaya_raya',
    'Commuter Line Penataran (Surabaya Kota – Malang)',
    'KAI Commuter (GAPEKA 2026) & OpenStreetMap (Nominatim)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (KAI Commuter)',
    DATE '2026-12-08',
    '10 stasiun nyata koridor Surabaya Kota – Surabaya Gubeng – Wonokromo – Waru – Sidoarjo – Porong – Bangil – Lawang – Singosari – Malang (~89,5 km, ~185 mnt, 04:15–23:18 WIB). Tarif PSO jarak Rp10.000 (<=47 km), +Rp2.000/48 km, maks Rp30.000.',
    'data/jatim_rail_sources.md',
    'verified'
  ),
  (
    'jtg-ka-probowangi', 'ka_lokal', 'surabaya_raya',
    'KA Probowangi (Surabaya Gubeng – Ketapang)',
    'PT KAI (GAPEKA 2026 / Access by KAI) & OpenStreetMap (Nominatim)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (PT KAI)',
    DATE '2026-12-08',
    '15 stasiun nyata koridor Surabaya Gubeng – Sidoarjo – Bangil – Pasuruan – Probolinggo – Lumajang (eks-Klakah) – Tanggul – Rambipuji – Jember – Kalisat – Kalibaru – Kalisetail – Rogojampi – Banyuwangi Kota – Ketapang (~270,8 km, ~398 mnt, 05:20–23:56 WIB; 2 perjalanan/hari). Tarif acuan penuh Rp56.000 (PSO 27/29/56 ribu).',
    'data/jatim_rail_sources.md',
    'verified'
  ),
  (
    'jtg-cl-jenggala', 'ka_lokal', 'surabaya_raya',
    'Commuter Line Jenggala (Surabaya Pasarturi – Mojokerto)',
    'KAI Commuter (GAPEKA 2026) / 168Railway & OpenStreetMap (Nominatim)',
    'https://168railway.com/gapeka-2026/krl/jenggala',
    'ODbL 1.0 (OSM) / Public Fare Information (KAI Commuter)',
    DATE '2026-12-08',
    '4 perhentian nyata yang benar-benar melayani naik/turun: Surabaya Pasarturi – Surabaya Gubeng – Wonokromo – Mojokerto (~46,0 km, ~84 mnt, 03:25–21:45 WIB; 23 perjalanan/hari). Surabaya Kota hanya dilintasi ("Pos Surabaya Kota ls"), bukan perhentian. Tarif flat Rp5.000.',
    'data/jatim_rail_sources.md',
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
