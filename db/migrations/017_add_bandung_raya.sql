-- Migration 017: Add Bandung Raya region (Commuter Line Bandung Raya + Metro Jabar Trans K1-K6)
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-06 (see data/bandung_raya_sources.md):
--   - Coordinates: OpenStreetMap API v0.6 / Overpass (ODbL 1.0)
--   - Operations & fares: KAI Commuter Wilayah 2 Bandung & Dishub Jabar / Metro Jabar Trans

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Expand mode CHECK constraints (idempotent; forward-compatible guard)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'stops'::regclass
      AND conname = 'stops_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%ka_lokal%'
      AND pg_get_constraintdef(oid) LIKE '%mjt%'
  ) THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops
      ADD CONSTRAINT stops_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'routes'::regclass
      AND conname = 'routes_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%ka_lokal%'
      AND pg_get_constraintdef(oid) LIKE '%mjt%'
  ) THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes
      ADD CONSTRAINT routes_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fares'::regclass
      AND conname = 'fares_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%ka_lokal%'
      AND pg_get_constraintdef(oid) LIKE '%mjt%'
  ) THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares
      ADD CONSTRAINT fares_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'data_sources'::regclass
      AND conname = 'data_sources_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%ka_lokal%'
      AND pg_get_constraintdef(oid) LIKE '%mjt%'
  ) THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
    ALTER TABLE data_sources
      ADD CONSTRAINT data_sources_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'all'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Region: Bandung Raya (active, WIB)
-- ---------------------------------------------------------------------------
INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
VALUES ('bandung_raya', 'Bandung Raya', 'Jawa', 'Asia/Jakarta', -6.9175, 107.6191, 12, 'active')
ON CONFLICT (code) DO UPDATE SET
  name         = EXCLUDED.name,
  island       = EXCLUDED.island,
  timezone     = EXCLUDED.timezone,
  center_lat   = EXCLUDED.center_lat,
  center_lng   = EXCLUDED.center_lng,
  default_zoom = EXCLUDED.default_zoom,
  status       = EXCLUDED.status;

-- ---------------------------------------------------------------------------
-- 3. Fares (Bandung Raya: Commuter Line Rp5.000 flat, Metro Jabar Trans Rp4.900 flat)
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'BDG-KA-LOKAL', 'ka_lokal', 'bandung_raya',
    'Commuter Line Bandung Raya (Padalarang – Cicalengka)', 'flat',
    5000, NULL, 0, NULL, 5000,
    '04:00-23:30', DATE '2024-01-01', NULL, TRUE,
    'Tarif flat resmi KAI Commuter Wilayah 2 Bandung sebesar Rp5.000 per perjalanan.'
  ),
  (
    'BDG-MJT', 'mjt', 'bandung_raya',
    'Metro Jabar Trans (Koridor K1–K6)', 'flat',
    4900, NULL, 0, NULL, 4900,
    '04:30-20:30', DATE '2025-01-01', NULL, TRUE,
    'Tarif flat umum resmi Metro Jabar Trans sebesar Rp4.900 (non-tunai KUE/QRIS; tarif khusus pelajar/lansia/disabilitas Rp2.000 belum dimodelkan terpisah).'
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
-- 4. Stops: Commuter Line Bandung Raya (14 stations; Andir pass-through is_active=FALSE)
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('bdg:ka:PDL', 'PDL', 'Padalarang', 'ka_lokal', 'bandung_raya', -6.842265, 107.496909, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/10693460259","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GK', 'GK', 'Gadobangkong', 'ka_lokal', 'bandung_raya', -6.864674, 107.515199, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/10693460260","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CMI', 'CMI', 'Cimahi', 'ka_lokal', 'bandung_raya', -6.885879, 107.536037, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/3370786793","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CMD', 'CMD', 'Cimindi', 'ka_lokal', 'bandung_raya', -6.89611, 107.561158, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/10693460263","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:AND', 'AND', 'Andir', 'ka_lokal', 'bandung_raya', -6.908292, 107.579644, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/5299765139","distance_source":"haversine_osm","pass_through":true,"note":"Stasiun persinyalan operasional, tidak melayani naik-turun penumpang"}'::jsonb, FALSE),
  ('bdg:ka:CIR', 'CIR', 'Ciroyom', 'ka_lokal', 'bandung_raya', -6.914015, 107.590306, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/10693460292","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:BD', 'BD', 'Bandung', 'ka_lokal', 'bandung_raya', -6.914258, 107.602124, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/10693460294","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CTH', 'CTH', 'Cikudapateuh', 'ka_lokal', 'bandung_raya', -6.918805, 107.626051, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/10693460296","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:KAC', 'KAC', 'Kiaracondong', 'ka_lokal', 'bandung_raya', -6.92475, 107.646277, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/5298718924","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GDB', 'GDB', 'Gedebage', 'ka_lokal', 'bandung_raya', -6.940835, 107.689795, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/1228645035","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CMK', 'CMK', 'Cimekar', 'ka_lokal', 'bandung_raya', -6.948964, 107.712187, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/1228644985","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:RCK', 'RCK', 'Rancaekek', 'ka_lokal', 'bandung_raya', -6.96488, 107.755958, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/10693478234","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:HRP', 'HRP', 'Haurpugur', 'ka_lokal', 'bandung_raya', -6.98055, 107.799168, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/1228700016","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:CCL', 'CCL', 'Cicalengka', 'ka_lokal', 'bandung_raya', -6.981429, 107.832589, '{"operator":"kai_commuter","line":"bandung_raya","osm_id":"node/8022755448","distance_source":"haversine_osm"}'::jsonb, TRUE)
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
-- 5. Stops: Metro Jabar Trans K1-K6 (202 unique OSM platforms)
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('bdg:mjt:node:11953687683', 'MJT001', 'Terminal Leuwipanjang', 'mjt', 'bandung_raya', -6.94599, 107.593202, '{"operator":"metro_jabar_trans","corridors":["K1","K4","K6"],"osm_id":"node/11953687683"}'::jsonb, TRUE),
  ('bdg:mjt:node:11869564204', 'MJT002', 'Hotel Grand Pasundan', 'mjt', 'bandung_raya', -6.936121, 107.593387, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11869564204"}'::jsonb, TRUE),
  ('bdg:mjt:node:11869564205', 'MJT003', 'Bumi Kopo Kencana', 'mjt', 'bandung_raya', -6.93359, 107.590512, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11869564205"}'::jsonb, TRUE),
  ('bdg:mjt:node:9737570945', 'MJT004', 'Festival Citylink', 'mjt', 'bandung_raya', -6.929183, 107.587161, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/9737570945"}'::jsonb, TRUE),
  ('bdg:mjt:node:11869564206', 'MJT005', 'Simpang Pasir Koja', 'mjt', 'bandung_raya', -6.927087, 107.58497, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11869564206"}'::jsonb, TRUE),
  ('bdg:mjt:node:11869564207', 'MJT006', 'SPBU Pasir Koja', 'mjt', 'bandung_raya', -6.929279, 107.579296, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11869564207"}'::jsonb, TRUE),
  ('bdg:mjt:node:11341347401', 'MJT007', 'Hotel Soreang A', 'mjt', 'bandung_raya', -7.014135, 107.530988, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11341347401"}'::jsonb, TRUE),
  ('bdg:mjt:node:11341347399', 'MJT008', 'Mall Pelayanan Publik', 'mjt', 'bandung_raya', -7.020659, 107.52927, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11341347399"}'::jsonb, TRUE),
  ('bdg:mjt:node:3464313648', 'MJT009', 'Plaza Pemkab Bandung', 'mjt', 'bandung_raya', -7.023331, 107.530414, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/3464313648"}'::jsonb, TRUE),
  ('bdg:mjt:node:11341347379', 'MJT010', 'Simpang Desa Soreang', 'mjt', 'bandung_raya', -7.028814, 107.528818, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11341347379"}'::jsonb, TRUE),
  ('bdg:mjt:node:13623613977', 'MJT011', 'Pasar Ikan Modern', 'mjt', 'bandung_raya', -7.03075, 107.5406, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/13623613977"}'::jsonb, TRUE),
  ('bdg:mjt:node:11341347360', 'MJT012', 'RSUD Otto Iskandar Dinata', 'mjt', 'bandung_raya', -7.027302, 107.542471, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11341347360"}'::jsonb, TRUE),
  ('bdg:mjt:node:11869564208', 'MJT013', 'Samsat Soreang', 'mjt', 'bandung_raya', -7.021873, 107.54159, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11869564208"}'::jsonb, TRUE),
  ('bdg:mjt:node:11341347359', 'MJT014', 'Geo Dipa Energi', 'mjt', 'bandung_raya', -7.015533, 107.53629, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11341347359"}'::jsonb, TRUE),
  ('bdg:mjt:node:11341347403', 'MJT015', 'Terusan Soroja', 'mjt', 'bandung_raya', -7.016461, 107.530288, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11341347403"}'::jsonb, TRUE),
  ('bdg:mjt:node:11341347402', 'MJT016', 'Hotel Soreang B', 'mjt', 'bandung_raya', -7.014171, 107.530696, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11341347402"}'::jsonb, TRUE),
  ('bdg:mjt:node:11869564209', 'MJT017', 'Sumber Sari Junction', 'mjt', 'bandung_raya', -6.932392, 107.576704, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11869564209"}'::jsonb, TRUE),
  ('bdg:mjt:node:11869564210', 'MJT018', 'Pasar Induk Caringin', 'mjt', 'bandung_raya', -6.941866, 107.583169, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/11869564210"}'::jsonb, TRUE),
  ('bdg:mjt:node:3384018115', 'MJT019', 'Leuwipanjang Soekarno Hatta', 'mjt', 'bandung_raya', -6.946792, 107.593445, '{"operator":"metro_jabar_trans","corridors":["K1"],"osm_id":"node/3384018115"}'::jsonb, TRUE),
  ('bdg:mjt:node:1013421519', 'MJT020', 'Alun-alun Bandung', 'mjt', 'bandung_raya', -6.921285, 107.607149, '{"operator":"metro_jabar_trans","corridors":["K2","K3"],"osm_id":"node/1013421519"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711275749', 'MJT021', 'KEB Hana Bank', 'mjt', 'bandung_raya', -6.920606, 107.602061, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11711275749"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711275747', 'MJT022', 'GKI Anugerah', 'mjt', 'bandung_raya', -6.920065, 107.59751, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11711275747"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711275754', 'MJT023', 'Mayapada Tower', 'mjt', 'bandung_raya', -6.919394, 107.59173, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11711275754"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711275756', 'MJT024', 'Toko Ambon', 'mjt', 'bandung_raya', -6.918669, 107.585517, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11711275756"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711275762', 'MJT025', 'Kemenag Kanwil Jabar', 'mjt', 'bandung_raya', -6.917645, 107.57711, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11711275762"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711275768', 'MJT026', 'Optik Krida', 'mjt', 'bandung_raya', -6.915578, 107.572002, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11711275768"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711326970', 'MJT027', 'Sudirman 3', 'mjt', 'bandung_raya', -6.911543, 107.569585, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11711326970"}'::jsonb, TRUE),
  ('bdg:mjt:node:5509712946', 'MJT028', 'Kebon Kopi', 'mjt', 'bandung_raya', -6.906322, 107.566441, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/5509712946"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256980', 'MJT029', 'SMAN 13 Bandung B', 'mjt', 'bandung_raya', -6.90342, 107.564683, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256980"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256978', 'MJT030', 'Cilembar', 'mjt', 'bandung_raya', -6.892361, 107.557958, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256978"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256975', 'MJT031', 'RS Mitra Kasih', 'mjt', 'bandung_raya', -6.883768, 107.552791, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256975"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256974', 'MJT032', 'RSUD Cibabat B', 'mjt', 'bandung_raya', -6.879681, 107.550287, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256974"}'::jsonb, TRUE),
  ('bdg:mjt:node:9908576007', 'MJT033', 'SMPN 6 Cimahi', 'mjt', 'bandung_raya', -6.87732, 107.545278, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/9908576007"}'::jsonb, TRUE),
  ('bdg:mjt:node:9908576006', 'MJT034', 'Gedung 4', 'mjt', 'bandung_raya', -6.880067, 107.541697, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/9908576006"}'::jsonb, TRUE),
  ('bdg:mjt:node:3733985925', 'MJT035', 'Buana', 'mjt', 'bandung_raya', -6.87598, 107.540632, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/3733985925"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256964', 'MJT036', 'PLN Cisangkan B', 'mjt', 'bandung_raya', -6.870524, 107.536476, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256964"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256962', 'MJT037', 'Ranca Belut B', 'mjt', 'bandung_raya', -6.868827, 107.531849, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256962"}'::jsonb, TRUE),
  ('bdg:mjt:node:2930735109', 'MJT038', 'Padasuka Indah B', 'mjt', 'bandung_raya', -6.868491, 107.526075, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/2930735109"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256958', 'MJT039', 'Masjid Ar Ridwan B', 'mjt', 'bandung_raya', -6.867682, 107.519116, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256958"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256957', 'MJT040', 'RS IMC B', 'mjt', 'bandung_raya', -6.863484, 107.51004, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256957"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256955', 'MJT041', 'RS Karisma Cimareme B', 'mjt', 'bandung_raya', -6.863093, 107.502957, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256955"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256953', 'MJT042', 'STEI LPPM B', 'mjt', 'bandung_raya', -6.857496, 107.498609, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256953"}'::jsonb, TRUE),
  ('bdg:mjt:node:1740402713', 'MJT043', 'Bale Pare B', 'mjt', 'bandung_raya', -6.856775, 107.490153, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/1740402713"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256949', 'MJT044', 'Tatar Wangsakerta B', 'mjt', 'bandung_raya', -6.861271, 107.481629, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256949"}'::jsonb, TRUE),
  ('bdg:mjt:node:12143596540', 'MJT045', 'Parahyangan Utara B', 'mjt', 'bandung_raya', -6.865196, 107.478311, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/12143596540"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256945', 'MJT046', 'Tatar Pitaloka (Parahyangan Selatan)', 'mjt', 'bandung_raya', -6.866582, 107.473824, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256945"}'::jsonb, TRUE),
  ('bdg:mjt:node:9857446207', 'MJT047', 'IKEA Kota Baru Parahyangan', 'mjt', 'bandung_raya', -6.866405, 107.46673, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/9857446207"}'::jsonb, TRUE),
  ('bdg:mjt:node:12143596538', 'MJT048', 'Wahoo Waterworld', 'mjt', 'bandung_raya', -6.865478, 107.465546, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/12143596538"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256943', 'MJT049', 'Parahyangan Timur', 'mjt', 'bandung_raya', -6.866303, 107.471214, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256943"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256946', 'MJT050', 'Rumah Sakit Cahaya Kawaluyaan', 'mjt', 'bandung_raya', -6.866498, 107.473382, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256946"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256947', 'MJT051', 'Masjid Al Irsyad', 'mjt', 'bandung_raya', -6.8648, 107.478263, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256947"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256948', 'MJT052', 'Tatar Wangsakerta A', 'mjt', 'bandung_raya', -6.861952, 107.480532, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256948"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256951', 'MJT053', 'Bale Pare A', 'mjt', 'bandung_raya', -6.856791, 107.48972, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256951"}'::jsonb, TRUE),
  ('bdg:mjt:node:11536873493', 'MJT054', 'Stasiun Kereta Cepat Padalarang', 'mjt', 'bandung_raya', -6.842864, 107.496612, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11536873493"}'::jsonb, TRUE),
  ('bdg:mjt:node:5472141476', 'MJT055', 'STEI LPPM A', 'mjt', 'bandung_raya', -6.857362, 107.498719, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/5472141476"}'::jsonb, TRUE),
  ('bdg:mjt:node:5852845123', 'MJT056', 'RS Karisma Cimareme A', 'mjt', 'bandung_raya', -6.862865, 107.502815, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/5852845123"}'::jsonb, TRUE),
  ('bdg:mjt:node:1837406607', 'MJT057', 'RS IMC A', 'mjt', 'bandung_raya', -6.863289, 107.509858, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/1837406607"}'::jsonb, TRUE),
  ('bdg:mjt:node:5852880746', 'MJT058', 'Masjid Ar Ridwan A', 'mjt', 'bandung_raya', -6.867545, 107.519032, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/5852880746"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256960', 'MJT059', 'Padasuka Indah A', 'mjt', 'bandung_raya', -6.868492, 107.5264, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256960"}'::jsonb, TRUE),
  ('bdg:mjt:node:8418027605', 'MJT060', 'Ranca Belut A', 'mjt', 'bandung_raya', -6.868751, 107.531949, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/8418027605"}'::jsonb, TRUE),
  ('bdg:mjt:node:9544208662', 'MJT061', 'PLN Cisangkan A', 'mjt', 'bandung_raya', -6.870376, 107.536407, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/9544208662"}'::jsonb, TRUE),
  ('bdg:mjt:node:5521580382', 'MJT062', 'BRI Cimahi', 'mjt', 'bandung_raya', -6.874821, 107.544312, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/5521580382"}'::jsonb, TRUE),
  ('bdg:mjt:node:3468354463', 'MJT063', 'RSUD Cibabat A', 'mjt', 'bandung_raya', -6.87968, 107.550432, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/3468354463"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256976', 'MJT064', 'Dinas Sosial', 'mjt', 'bandung_raya', -6.885973, 107.554315, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256976"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256977', 'MJT065', 'Jalan Budi', 'mjt', 'bandung_raya', -6.892179, 107.558061, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256977"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256979', 'MJT066', 'SMAN 13 Bandung A', 'mjt', 'bandung_raya', -6.903325, 107.564836, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256979"}'::jsonb, TRUE),
  ('bdg:mjt:node:3468354465', 'MJT067', 'Paledang', 'mjt', 'bandung_raya', -6.905803, 107.566368, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/3468354465"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256982', 'MJT068', 'Rajawali Barat', 'mjt', 'bandung_raya', -6.910891, 107.570169, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256982"}'::jsonb, TRUE),
  ('bdg:mjt:node:10680256987', 'MJT069', 'Plaza Telkom Rajawali', 'mjt', 'bandung_raya', -6.912911, 107.575404, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10680256987"}'::jsonb, TRUE),
  ('bdg:mjt:node:11735239263', 'MJT070', 'Rajawali 1', 'mjt', 'bandung_raya', -6.913709, 107.578208, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11735239263"}'::jsonb, TRUE),
  ('bdg:mjt:node:11735239265', 'MJT071', 'Dunguscariang', 'mjt', 'bandung_raya', -6.914862, 107.582907, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11735239265"}'::jsonb, TRUE),
  ('bdg:mjt:node:11735239267', 'MJT072', 'SMA Trinitas', 'mjt', 'bandung_raya', -6.916485, 107.591718, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11735239267"}'::jsonb, TRUE),
  ('bdg:mjt:node:11735248670', 'MJT073', 'Rumah Sakit Kebon Jati', 'mjt', 'bandung_raya', -6.916288, 107.596613, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11735248670"}'::jsonb, TRUE),
  ('bdg:mjt:node:11735248673', 'MJT074', 'SMA Pasundan', 'mjt', 'bandung_raya', -6.916165, 107.599586, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11735248673"}'::jsonb, TRUE),
  ('bdg:mjt:node:10778322187', 'MJT075', 'Perintis Kemerdekaan', 'mjt', 'bandung_raya', -6.913957, 107.607899, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/10778322187"}'::jsonb, TRUE),
  ('bdg:mjt:node:11735248676', 'MJT076', 'Lembong', 'mjt', 'bandung_raya', -6.916408, 107.60983, '{"operator":"metro_jabar_trans","corridors":["K2"],"osm_id":"node/11735248676"}'::jsonb, TRUE),
  ('bdg:mjt:node:11739021631', 'MJT077', 'Bandung Electronic Center', 'mjt', 'bandung_raya', -6.908157, 107.609429, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11739021631"}'::jsonb, TRUE),
  ('bdg:mjt:node:11549655660', 'MJT078', 'Museum Kota Bandung', 'mjt', 'bandung_raya', -6.910087, 107.609698, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11549655660"}'::jsonb, TRUE),
  ('bdg:mjt:node:10778322185', 'MJT079', 'Merdeka', 'mjt', 'bandung_raya', -6.912738, 107.610513, '{"operator":"metro_jabar_trans","corridors":["K3","K4"],"osm_id":"node/10778322185"}'::jsonb, TRUE),
  ('bdg:mjt:node:11739021638', 'MJT080', 'Toko Mas ABC', 'mjt', 'bandung_raya', -6.923032, 107.604001, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11739021638"}'::jsonb, TRUE),
  ('bdg:mjt:node:11739021640', 'MJT081', 'Simpang Ijan', 'mjt', 'bandung_raya', -6.928048, 107.603672, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11739021640"}'::jsonb, TRUE),
  ('bdg:mjt:node:10815698569', 'MJT082', 'Taman Tegallega', 'mjt', 'bandung_raya', -6.934006, 107.60333, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/10815698569"}'::jsonb, TRUE),
  ('bdg:mjt:node:10815724000', 'MJT083', 'Muhammad Toha 1 (PT INTI A)', 'mjt', 'bandung_raya', -6.939017, 107.606345, '{"operator":"metro_jabar_trans","corridors":["K3","K5","K6"],"osm_id":"node/10815724000"}'::jsonb, TRUE),
  ('bdg:mjt:node:11739021650', 'MJT084', 'Madurasa Tengah', 'mjt', 'bandung_raya', -6.94519, 107.608401, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11739021650"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871900166', 'MJT085', 'PLN UP3 Bandung B', 'mjt', 'bandung_raya', -6.948453, 107.612165, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871900166"}'::jsonb, TRUE),
  ('bdg:mjt:node:12626529701', 'MJT086', 'PT LEN Industri B', 'mjt', 'bandung_raya', -6.948928, 107.619168, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/12626529701"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871900167', 'MJT087', 'LPKIA B', 'mjt', 'bandung_raya', -6.949408, 107.624823, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871900167"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871900168', 'MJT088', 'Bangunan Mart B', 'mjt', 'bandung_raya', -6.949297, 107.628094, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871900168"}'::jsonb, TRUE),
  ('bdg:mjt:node:11079292221', 'MJT089', 'Taman Buah Batu', 'mjt', 'bandung_raya', -6.948451, 107.633965, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11079292221"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915369', 'MJT090', 'Swadarma BNI', 'mjt', 'bandung_raya', -6.950362, 107.635816, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915369"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915370', 'MJT091', 'Pasar Kordon B', 'mjt', 'bandung_raya', -6.953463, 107.638734, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915370"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915371', 'MJT092', 'Bluebird B', 'mjt', 'bandung_raya', -6.958413, 107.639529, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915371"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915372', 'MJT093', 'Puskesmas Kujangsari B', 'mjt', 'bandung_raya', -6.964974, 107.638154, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915372"}'::jsonb, TRUE),
  ('bdg:mjt:node:11102748150', 'MJT094', 'Transmart Buahbatu', 'mjt', 'bandung_raya', -6.967209, 107.63766, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11102748150"}'::jsonb, TRUE),
  ('bdg:mjt:node:3890313810', 'MJT095', 'Permata Buah Batu', 'mjt', 'bandung_raya', -6.972942, 107.636227, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/3890313810"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915373', 'MJT096', 'Podomoro', 'mjt', 'bandung_raya', -6.974988, 107.635672, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915373"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915374', 'MJT097', 'AHASS', 'mjt', 'bandung_raya', -6.981984, 107.633978, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915374"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915375', 'MJT098', 'Griya Bandung Asri', 'mjt', 'bandung_raya', -6.985739, 107.632888, '{"operator":"metro_jabar_trans","corridors":["K3","K6"],"osm_id":"node/11871915375"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915376', 'MJT099', 'Alfamart SPBU Bojongsoang', 'mjt', 'bandung_raya', -6.991439, 107.631704, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915376"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915377', 'MJT100', 'Masjid Jami'' Baitul Huda B', 'mjt', 'bandung_raya', -7.000306, 107.631883, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915377"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915378', 'MJT101', 'Apotek K24', 'mjt', 'bandung_raya', -7.005515, 107.630937, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915378"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915379', 'MJT102', 'KEJARI Bale Bandung', 'mjt', 'bandung_raya', -7.006015, 107.623605, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915379"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915380', 'MJT103', 'RS Al-Ihsan', 'mjt', 'bandung_raya', -7.007447, 107.624337, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915380"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871915381', 'MJT104', 'Baleendah', 'mjt', 'bandung_raya', -7.006678, 107.626088, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871915381"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512399', 'MJT105', 'Masjid Al-Amanah', 'mjt', 'bandung_raya', -7.005924, 107.628713, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512399"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512400', 'MJT106', 'Matahari Land', 'mjt', 'bandung_raya', -7.004023, 107.631182, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512400"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512401', 'MJT107', 'Masjid Jami'' Baitul Huda A', 'mjt', 'bandung_raya', -7.000214, 107.631841, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512401"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512402', 'MJT108', 'Bubur Ayam H. Amid', 'mjt', 'bandung_raya', -6.994673, 107.630756, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512402"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512404', 'MJT109', 'Borma Bojongsoang', 'mjt', 'bandung_raya', -6.984525, 107.633026, '{"operator":"metro_jabar_trans","corridors":["K3","K6"],"osm_id":"node/11876512404"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512406', 'MJT110', 'SD Negeri Lengkong', 'mjt', 'bandung_raya', -6.976377, 107.635151, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512406"}'::jsonb, TRUE),
  ('bdg:mjt:node:11102748151', 'MJT111', 'Puskesmas Bojongsoang', 'mjt', 'bandung_raya', -6.967603, 107.637407, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11102748151"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512409', 'MJT112', 'Bluebird A', 'mjt', 'bandung_raya', -6.957697, 107.639449, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512409"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512410', 'MJT113', 'Pasar Kordon A', 'mjt', 'bandung_raya', -6.9542, 107.638888, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512410"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512411', 'MJT114', 'JAPNAS', 'mjt', 'bandung_raya', -6.951253, 107.636447, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512411"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512412', 'MJT115', 'Medal Sekarwangi', 'mjt', 'bandung_raya', -6.948483, 107.632326, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512412"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512413', 'MJT116', 'Bangunan Mart A', 'mjt', 'bandung_raya', -6.949492, 107.628159, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512413"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512414', 'MJT117', 'LPKIA A', 'mjt', 'bandung_raya', -6.949558, 107.624234, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512414"}'::jsonb, TRUE),
  ('bdg:mjt:node:3384018112', 'MJT118', 'PT LEN Industri A', 'mjt', 'bandung_raya', -6.949139, 107.619027, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/3384018112"}'::jsonb, TRUE),
  ('bdg:mjt:node:11876512415', 'MJT119', 'PLN UP3 Bandung A', 'mjt', 'bandung_raya', -6.948657, 107.612089, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11876512415"}'::jsonb, TRUE),
  ('bdg:mjt:node:10815837029', 'MJT120', 'TK Kemala Bhayangkari', 'mjt', 'bandung_raya', -6.945422, 107.608327, '{"operator":"metro_jabar_trans","corridors":["K3","K6"],"osm_id":"node/10815837029"}'::jsonb, TRUE),
  ('bdg:mjt:node:3272569139', 'MJT121', 'Sekolah Ganesha', 'mjt', 'bandung_raya', -6.939103, 107.606224, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/3272569139"}'::jsonb, TRUE),
  ('bdg:mjt:node:11181449063', 'MJT122', 'Taman Tegalega 3', 'mjt', 'bandung_raya', -6.93656, 107.606223, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11181449063"}'::jsonb, TRUE),
  ('bdg:mjt:node:11883812980', 'MJT123', 'SDN Moh. Toha', 'mjt', 'bandung_raya', -6.930123, 107.606737, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11883812980"}'::jsonb, TRUE),
  ('bdg:mjt:node:10794770951', 'MJT124', 'ITC Kebon Kalapa', 'mjt', 'bandung_raya', -6.926731, 107.605909, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/10794770951"}'::jsonb, TRUE),
  ('bdg:mjt:node:11871900165', 'MJT125', 'Grand Yogya Kepatihan', 'mjt', 'bandung_raya', -6.923845, 107.606202, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11871900165"}'::jsonb, TRUE),
  ('bdg:mjt:node:29354882', 'MJT126', 'Banceuy', 'mjt', 'bandung_raya', -6.918757, 107.606558, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/29354882"}'::jsonb, TRUE),
  ('bdg:mjt:node:10778347105', 'MJT127', 'Stasiun Timur', 'mjt', 'bandung_raya', -6.915355, 107.60448, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/10778347105"}'::jsonb, TRUE),
  ('bdg:mjt:node:11138593921', 'MJT128', 'Stasiun Bandung', 'mjt', 'bandung_raya', -6.91266, 107.60292, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11138593921"}'::jsonb, TRUE),
  ('bdg:mjt:node:11739021628', 'MJT129', 'SMAN 6 Bandung', 'mjt', 'bandung_raya', -6.911418, 107.597859, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11739021628"}'::jsonb, TRUE),
  ('bdg:mjt:node:11138593914', 'MJT130', 'SDN Pajajaran', 'mjt', 'bandung_raya', -6.906799, 107.600047, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/11138593914"}'::jsonb, TRUE),
  ('bdg:mjt:node:3376669070', 'MJT131', 'STHB', 'mjt', 'bandung_raya', -6.906237, 107.604301, '{"operator":"metro_jabar_trans","corridors":["K3","K4"],"osm_id":"node/3376669070"}'::jsonb, TRUE),
  ('bdg:mjt:node:3376669074', 'MJT132', 'Pasar Kembang Wastukencana', 'mjt', 'bandung_raya', -6.904888, 107.607291, '{"operator":"metro_jabar_trans","corridors":["K3"],"osm_id":"node/3376669074"}'::jsonb, TRUE),
  ('bdg:mjt:node:11739021651', 'MJT133', 'Rumah Sakit Immanuel A', 'mjt', 'bandung_raya', -6.937191, 107.595685, '{"operator":"metro_jabar_trans","corridors":["K4","K6"],"osm_id":"node/11739021651"}'::jsonb, TRUE),
  ('bdg:mjt:node:11739021645', 'MJT134', 'Taman Tegallega', 'mjt', 'bandung_raya', -6.936487, 107.603015, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11739021645"}'::jsonb, TRUE),
  ('bdg:mjt:node:11181449075', 'MJT135', 'Pintu Masuk Terminal Tegallega', 'mjt', 'bandung_raya', -6.933875, 107.602393, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11181449075"}'::jsonb, TRUE),
  ('bdg:mjt:node:11690954337', 'MJT136', 'Astana Anyar RSIA Kota Bandung', 'mjt', 'bandung_raya', -6.929373, 107.600639, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11690954337"}'::jsonb, TRUE),
  ('bdg:mjt:node:7835804493', 'MJT137', 'Stasiun Hall', 'mjt', 'bandung_raya', -6.91604, 107.602443, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/7835804493"}'::jsonb, TRUE),
  ('bdg:mjt:node:9805665836', 'MJT138', 'SMK Negeri 1 Bandung', 'mjt', 'bandung_raya', -6.913012, 107.608986, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/9805665836"}'::jsonb, TRUE),
  ('bdg:mjt:node:10793008228', 'MJT139', 'Riau XL', 'mjt', 'bandung_raya', -6.906798, 107.609623, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/10793008228"}'::jsonb, TRUE),
  ('bdg:mjt:node:11739021635', 'MJT140', 'Hotel The-One-O-One A', 'mjt', 'bandung_raya', -6.906482, 107.610499, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11739021635"}'::jsonb, TRUE),
  ('bdg:mjt:node:11944002068', 'MJT141', 'Taman Radio A', 'mjt', 'bandung_raya', -6.902475, 107.611497, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11944002068"}'::jsonb, TRUE),
  ('bdg:mjt:node:10778322180', 'MJT142', 'Kartikasari A', 'mjt', 'bandung_raya', -6.897522, 107.612753, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/10778322180"}'::jsonb, TRUE),
  ('bdg:mjt:node:1663274764', 'MJT143', 'Rumah Sakit Santo Borromeus A', 'mjt', 'bandung_raya', -6.894469, 107.612928, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/1663274764"}'::jsonb, TRUE),
  ('bdg:mjt:node:9739234183', 'MJT144', 'Masjid Baiturrahman', 'mjt', 'bandung_raya', -6.886608, 107.615013, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/9739234183"}'::jsonb, TRUE),
  ('bdg:mjt:node:3797907525', 'MJT145', 'Dipatiukur', 'mjt', 'bandung_raya', -6.892304, 107.61783, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/3797907525"}'::jsonb, TRUE),
  ('bdg:mjt:node:25448775', 'MJT146', 'Rumah Sakit Santo Borromeus B', 'mjt', 'bandung_raya', -6.894877, 107.613435, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/25448775"}'::jsonb, TRUE),
  ('bdg:mjt:node:11104718109', 'MJT147', 'Kartikasari B', 'mjt', 'bandung_raya', -6.897518, 107.612914, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11104718109"}'::jsonb, TRUE),
  ('bdg:mjt:node:11944002067', 'MJT148', 'Taman Radio B', 'mjt', 'bandung_raya', -6.902529, 107.611628, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11944002067"}'::jsonb, TRUE),
  ('bdg:mjt:node:11739021636', 'MJT149', 'Hotel The-One-O-One B', 'mjt', 'bandung_raya', -6.906597, 107.610693, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11739021636"}'::jsonb, TRUE),
  ('bdg:mjt:node:10778322184', 'MJT150', 'Bandung Indah Plaza', 'mjt', 'bandung_raya', -6.908899, 107.610707, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/10778322184"}'::jsonb, TRUE),
  ('bdg:mjt:node:10778322186', 'MJT151', 'Bank Indonesia', 'mjt', 'bandung_raya', -6.914548, 107.609071, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/10778322186"}'::jsonb, TRUE),
  ('bdg:mjt:node:3476230982', 'MJT152', 'Pasar Baru', 'mjt', 'bandung_raya', -6.916446, 107.604528, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/3476230982"}'::jsonb, TRUE),
  ('bdg:mjt:node:11346470613', 'MJT153', 'Dalem Kaum', 'mjt', 'bandung_raya', -6.921992, 107.604064, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11346470613"}'::jsonb, TRUE),
  ('bdg:mjt:node:11690863390', 'MJT154', 'Jalan Ibu Inggit Garnasih', 'mjt', 'bandung_raya', -6.931449, 107.603926, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11690863390"}'::jsonb, TRUE),
  ('bdg:mjt:node:11181449064', 'MJT155', 'Pasar Tegalega', 'mjt', 'bandung_raya', -6.936852, 107.606322, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11181449064"}'::jsonb, TRUE),
  ('bdg:mjt:node:11690907978', 'MJT156', 'Simpang Mohamad Toha Biddokkes', 'mjt', 'bandung_raya', -6.937627, 107.605504, '{"operator":"metro_jabar_trans","corridors":["K4","K6"],"osm_id":"node/11690907978"}'::jsonb, TRUE),
  ('bdg:mjt:node:11690921606', 'MJT157', 'Rumah Sakit Immanuel B', 'mjt', 'bandung_raya', -6.937374, 107.595522, '{"operator":"metro_jabar_trans","corridors":["K4"],"osm_id":"node/11690921606"}'::jsonb, TRUE),
  ('bdg:mjt:node:3375793676', 'MJT158', 'UNPAD Dipatiukur', 'mjt', 'bandung_raya', -6.892885, 107.618083, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/3375793676"}'::jsonb, TRUE),
  ('bdg:mjt:node:12813237925', 'MJT159', 'ITB Ganesha A', 'mjt', 'bandung_raya', -6.893413, 107.609589, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/12813237925"}'::jsonb, TRUE),
  ('bdg:mjt:node:13027277061', 'MJT160', 'Dispora Kota Bandung', 'mjt', 'bandung_raya', -6.896382, 107.609568, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/13027277061"}'::jsonb, TRUE),
  ('bdg:mjt:node:13243220016', 'MJT161', 'Mahawarman', 'mjt', 'bandung_raya', -6.89895, 107.616373, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/13243220016"}'::jsonb, TRUE),
  ('bdg:mjt:node:3375793678', 'MJT162', 'Lapangan Gasibu A', 'mjt', 'bandung_raya', -6.901132, 107.619929, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/3375793678"}'::jsonb, TRUE),
  ('bdg:mjt:node:3375793682', 'MJT163', 'PUSDAI A', 'mjt', 'bandung_raya', -6.901014, 107.624189, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/3375793682"}'::jsonb, TRUE),
  ('bdg:mjt:node:9807953321', 'MJT164', 'SMPN 14 Bandung (Lapangan Supratman A)', 'mjt', 'bandung_raya', -6.908107, 107.630157, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/9807953321"}'::jsonb, TRUE),
  ('bdg:mjt:node:11346444843', 'MJT165', 'Taman Pramuka', 'mjt', 'bandung_raya', -6.910659, 107.627531, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/11346444843"}'::jsonb, TRUE),
  ('bdg:mjt:node:11707030834', 'MJT166', 'Hotel Grand Tebu', 'mjt', 'bandung_raya', -6.913418, 107.62916, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/11707030834"}'::jsonb, TRUE),
  ('bdg:mjt:node:11707030858', 'MJT167', 'Bandung Creative Hub A', 'mjt', 'bandung_raya', -6.918349, 107.631372, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/11707030858"}'::jsonb, TRUE),
  ('bdg:mjt:node:10771913954', 'MJT168', 'Hotel Horison A', 'mjt', 'bandung_raya', -6.934347, 107.625313, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/10771913954"}'::jsonb, TRUE),
  ('bdg:mjt:node:11707031626', 'MJT169', 'Simpang By Pass Soekarno Hatta A', 'mjt', 'bandung_raya', -6.947366, 107.609121, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/11707031626"}'::jsonb, TRUE),
  ('bdg:mjt:node:10771913960', 'MJT170', 'SPBU Moh. Toha', 'mjt', 'bandung_raya', -6.954605, 107.611567, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/10771913960"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711185186', 'MJT171', 'Cileunyi A', 'mjt', 'bandung_raya', -6.94112, 107.754103, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/11711185186"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711185190', 'MJT172', 'IPDN A', 'mjt', 'bandung_raya', -6.935571, 107.765187, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/11711185190"}'::jsonb, TRUE),
  ('bdg:mjt:node:13243247550', 'MJT173', 'ITB Jatinangor', 'mjt', 'bandung_raya', -6.933991, 107.768856, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/13243247550"}'::jsonb, TRUE),
  ('bdg:mjt:node:13243813955', 'MJT174', 'UNPAD Jatinangor', 'mjt', 'bandung_raya', -6.932317, 107.773232, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/13243813955"}'::jsonb, TRUE),
  ('bdg:mjt:node:10771913965', 'MJT175', 'Jatinangor Town Square', 'mjt', 'bandung_raya', -6.934012, 107.771246, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/10771913965"}'::jsonb, TRUE),
  ('bdg:mjt:node:11711185189', 'MJT176', 'IPDN B', 'mjt', 'bandung_raya', -6.935819, 107.765107, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/11711185189"}'::jsonb, TRUE),
  ('bdg:mjt:node:13243247552', 'MJT177', 'Rumah Sakit Umum Harapan Keluarga', 'mjt', 'bandung_raya', -6.950149, 107.762771, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/13243247552"}'::jsonb, TRUE),
  ('bdg:mjt:node:13243247554', 'MJT178', 'Al Ma''soem', 'mjt', 'bandung_raya', -6.947659, 107.759522, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/13243247554"}'::jsonb, TRUE),
  ('bdg:mjt:node:10771913966', 'MJT179', 'Cileunyi B', 'mjt', 'bandung_raya', -6.942859, 107.755937, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/10771913966"}'::jsonb, TRUE),
  ('bdg:mjt:node:3476277705', 'MJT180', 'Jalan Haji Tatang Sumantri', 'mjt', 'bandung_raya', -6.95468, 107.611432, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/3476277705"}'::jsonb, TRUE),
  ('bdg:mjt:node:10771913959', 'MJT181', 'Simpang By Pass Soekarno Hatta B', 'mjt', 'bandung_raya', -6.948398, 107.608747, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/10771913959"}'::jsonb, TRUE),
  ('bdg:mjt:node:3272569138', 'MJT182', 'PT INTI B (BKR 5)', 'mjt', 'bandung_raya', -6.937468, 107.606758, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/3272569138"}'::jsonb, TRUE),
  ('bdg:mjt:node:10771913955', 'MJT183', 'Hotel Horison B', 'mjt', 'bandung_raya', -6.934282, 107.625152, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/10771913955"}'::jsonb, TRUE),
  ('bdg:mjt:node:3375794696', 'MJT184', 'Bandung Creative Hub B', 'mjt', 'bandung_raya', -6.918466, 107.631219, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/3375794696"}'::jsonb, TRUE),
  ('bdg:mjt:node:10771913968', 'MJT185', 'SPBU Ahmad Yani', 'mjt', 'bandung_raya', -6.91295, 107.633925, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/10771913968"}'::jsonb, TRUE),
  ('bdg:mjt:node:9807948645', 'MJT186', 'SDN 062 Ciujung Bandung (Lapangan Supratman B)', 'mjt', 'bandung_raya', -6.907243, 107.62969, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/9807948645"}'::jsonb, TRUE),
  ('bdg:mjt:node:3377028653', 'MJT187', 'PUSDAI B', 'mjt', 'bandung_raya', -6.901208, 107.624172, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/3377028653"}'::jsonb, TRUE),
  ('bdg:mjt:node:3377028651', 'MJT188', 'Lapangan Gasibu B', 'mjt', 'bandung_raya', -6.901328, 107.620148, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/3377028651"}'::jsonb, TRUE),
  ('bdg:mjt:node:13243220020', 'MJT189', 'Baltos', 'mjt', 'bandung_raya', -6.899573, 107.609971, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/13243220020"}'::jsonb, TRUE),
  ('bdg:mjt:node:13243220022', 'MJT190', 'Diskominfo Jawa Barat', 'mjt', 'bandung_raya', -6.896233, 107.609474, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/13243220022"}'::jsonb, TRUE),
  ('bdg:mjt:node:12813237927', 'MJT191', 'ITB Ganesha B', 'mjt', 'bandung_raya', -6.893305, 107.609455, '{"operator":"metro_jabar_trans","corridors":["K5"],"osm_id":"node/12813237927"}'::jsonb, TRUE),
  ('bdg:mjt:node:9737570944', 'MJT192', 'SDN Babakan Tarogong', 'mjt', 'bandung_raya', -6.93847, 107.5941, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/9737570944"}'::jsonb, TRUE),
  ('bdg:mjt:node:12628930761', 'MJT193', 'Muara A', 'mjt', 'bandung_raya', -6.93705, 107.60203, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/12628930761"}'::jsonb, TRUE),
  ('bdg:mjt:node:12628930745', 'MJT194', 'Palasari Radio', 'mjt', 'bandung_raya', -6.974214, 107.618225, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/12628930745"}'::jsonb, TRUE),
  ('bdg:mjt:node:12628930747', 'MJT195', 'Zipur Dayeuhkolot', 'mjt', 'bandung_raya', -6.986112, 107.624842, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/12628930747"}'::jsonb, TRUE),
  ('bdg:mjt:node:12628930751', 'MJT196', 'Pasar Baleendah A', 'mjt', 'bandung_raya', -6.998933, 107.631664, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/12628930751"}'::jsonb, TRUE),
  ('bdg:mjt:node:12628930754', 'MJT197', 'Bumi Siliwangi', 'mjt', 'bandung_raya', -7.009923, 107.639746, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/12628930754"}'::jsonb, TRUE),
  ('bdg:mjt:node:12628930758', 'MJT198', 'Terminal Ciparay', 'mjt', 'bandung_raya', -7.035795, 107.713383, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/12628930758"}'::jsonb, TRUE),
  ('bdg:mjt:node:3888893413', 'MJT199', 'Terminal Majalaya', 'mjt', 'bandung_raya', -7.047802, 107.760172, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/3888893413"}'::jsonb, TRUE),
  ('bdg:mjt:node:12628930756', 'MJT200', 'Giriharja Jelekong', 'mjt', 'bandung_raya', -7.020778, 107.656361, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/12628930756"}'::jsonb, TRUE),
  ('bdg:mjt:node:12628930750', 'MJT201', 'Pasar Baleendah B', 'mjt', 'bandung_raya', -6.99904, 107.631585, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/12628930750"}'::jsonb, TRUE),
  ('bdg:mjt:node:3889011981', 'MJT202', 'Palasari Ceres', 'mjt', 'bandung_raya', -6.971981, 107.617306, '{"operator":"metro_jabar_trans","corridors":["K6"],"osm_id":"node/3889011981"}'::jsonb, TRUE)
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
-- 6. Routes (1 Commuter Line Bandung Raya + 6 Metro Jabar Trans corridors K1-K6)
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('bdg:ka:bandung-raya', 'B', 'Commuter Line Bandung Raya (Padalarang – Cicalengka)', 'ka_lokal', 'bandung_raya', '#1D4ED8', 30.00, 5.00, TRUE),
  ('bdg:mjt:k1', 'K1', 'MJT K1 (Leuwipanjang – Soreang)', 'mjt', 'bandung_raya', '#0D9488', 15.00, 4.50, TRUE),
  ('bdg:mjt:k2', 'K2', 'MJT K2 (Alun-Alun Bandung – Kota Baru Parahyangan)', 'mjt', 'bandung_raya', '#0284C7', 12.00, 3.00, TRUE),
  ('bdg:mjt:k3', 'K3', 'MJT K3 (BEC – Baleendah)', 'mjt', 'bandung_raya', '#D97706', 12.00, 2.50, TRUE),
  ('bdg:mjt:k4', 'K4', 'MJT K4 (Leuwipanjang – UNPAD Dipatiukur / Dago)', 'mjt', 'bandung_raya', '#7C3AED', 12.00, 3.00, TRUE),
  ('bdg:mjt:k5', 'K5', 'MJT K5 (UNPAD Dipatiukur – Jatinangor)', 'mjt', 'bandung_raya', '#DC2626', 15.00, 4.00, TRUE),
  ('bdg:mjt:k6', 'K6', 'MJT K6 (Leuwipanjang – Majalaya)', 'mjt', 'bandung_raya', '#16A34A', 20.00, 5.50, TRUE)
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
-- 7. Route Stops (255 ordered bidirectional entries with Haversine distances)
-- ---------------------------------------------------------------------------
WITH seed_route_stops (route_ext_id, stop_ext_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev) AS (
  VALUES
    ('bdg:ka:bandung-raya', 'bdg:ka:PDL', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:ka:bandung-raya', 'bdg:ka:GK', 0, 2, 3.21, 3.21, 5.87),
    ('bdg:ka:bandung-raya', 'bdg:ka:CMI', 0, 3, 3.29, 6.50, 5.99),
    ('bdg:ka:bandung-raya', 'bdg:ka:CMD', 0, 4, 3.00, 9.50, 5.54),
    ('bdg:ka:bandung-raya', 'bdg:ka:AND', 0, 5, 2.45, 11.95, 4.67),
    ('bdg:ka:bandung-raya', 'bdg:ka:CIR', 0, 6, 1.34, 13.29, 2.92),
    ('bdg:ka:bandung-raya', 'bdg:ka:BD', 0, 7, 1.30, 14.59, 2.85),
    ('bdg:ka:bandung-raya', 'bdg:ka:CTH', 0, 8, 2.69, 17.28, 5.05),
    ('bdg:ka:bandung-raya', 'bdg:ka:KAC', 0, 9, 2.33, 19.61, 4.48),
    ('bdg:ka:bandung-raya', 'bdg:ka:GDB', 0, 10, 5.13, 24.74, 8.90),
    ('bdg:ka:bandung-raya', 'bdg:ka:CMK', 0, 11, 2.63, 27.37, 4.95),
    ('bdg:ka:bandung-raya', 'bdg:ka:RCK', 0, 12, 5.15, 32.52, 8.93),
    ('bdg:ka:bandung-raya', 'bdg:ka:HRP', 0, 13, 5.08, 37.60, 8.82),
    ('bdg:ka:bandung-raya', 'bdg:ka:CCL', 0, 14, 3.69, 41.29, 6.63),
    ('bdg:ka:bandung-raya', 'bdg:ka:CCL', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:ka:bandung-raya', 'bdg:ka:HRP', 1, 2, 3.69, 3.69, 6.63),
    ('bdg:ka:bandung-raya', 'bdg:ka:RCK', 1, 3, 5.08, 8.77, 8.82),
    ('bdg:ka:bandung-raya', 'bdg:ka:CMK', 1, 4, 5.15, 13.92, 8.93),
    ('bdg:ka:bandung-raya', 'bdg:ka:GDB', 1, 5, 2.63, 16.55, 4.95),
    ('bdg:ka:bandung-raya', 'bdg:ka:KAC', 1, 6, 5.13, 21.68, 8.90),
    ('bdg:ka:bandung-raya', 'bdg:ka:CTH', 1, 7, 2.33, 24.01, 4.48),
    ('bdg:ka:bandung-raya', 'bdg:ka:BD', 1, 8, 2.69, 26.70, 5.05),
    ('bdg:ka:bandung-raya', 'bdg:ka:CIR', 1, 9, 1.30, 28.00, 2.85),
    ('bdg:ka:bandung-raya', 'bdg:ka:AND', 1, 10, 1.34, 29.34, 2.92),
    ('bdg:ka:bandung-raya', 'bdg:ka:CMD', 1, 11, 2.45, 31.79, 4.67),
    ('bdg:ka:bandung-raya', 'bdg:ka:CMI', 1, 12, 3.00, 34.79, 5.54),
    ('bdg:ka:bandung-raya', 'bdg:ka:GK', 1, 13, 3.29, 38.08, 5.99),
    ('bdg:ka:bandung-raya', 'bdg:ka:PDL', 1, 14, 3.21, 41.29, 5.87),
    ('bdg:mjt:k1', 'bdg:mjt:node:11953687683', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k1', 'bdg:mjt:node:11869564204', 0, 2, 1.10, 1.10, 3.80),
    ('bdg:mjt:k1', 'bdg:mjt:node:11869564205', 0, 3, 0.42, 1.52, 1.76),
    ('bdg:mjt:k1', 'bdg:mjt:node:9737570945', 0, 4, 0.61, 2.13, 2.33),
    ('bdg:mjt:k1', 'bdg:mjt:node:11869564206', 0, 5, 0.34, 2.47, 1.52),
    ('bdg:mjt:k1', 'bdg:mjt:node:11869564207', 0, 6, 0.67, 3.14, 2.51),
    ('bdg:mjt:k1', 'bdg:mjt:node:11341347401', 0, 7, 10.84, 13.98, 17.62),
    ('bdg:mjt:k1', 'bdg:mjt:node:11341347399', 0, 8, 0.75, 14.73, 2.75),
    ('bdg:mjt:k1', 'bdg:mjt:node:3464313648', 0, 9, 0.32, 15.05, 1.50),
    ('bdg:mjt:k1', 'bdg:mjt:node:11341347379', 0, 10, 0.63, 15.68, 2.39),
    ('bdg:mjt:k1', 'bdg:mjt:node:13623613977', 0, 11, 1.32, 17.00, 4.46),
    ('bdg:mjt:k1', 'bdg:mjt:node:13623613977', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k1', 'bdg:mjt:node:11341347360', 1, 2, 0.44, 0.44, 1.82),
    ('bdg:mjt:k1', 'bdg:mjt:node:11869564208', 1, 3, 0.61, 1.05, 2.33),
    ('bdg:mjt:k1', 'bdg:mjt:node:11341347359', 1, 4, 0.92, 1.97, 3.26),
    ('bdg:mjt:k1', 'bdg:mjt:node:11341347403', 1, 5, 0.67, 2.64, 2.51),
    ('bdg:mjt:k1', 'bdg:mjt:node:11341347402', 1, 6, 0.26, 2.90, 1.50),
    ('bdg:mjt:k1', 'bdg:mjt:node:11869564209', 1, 7, 10.42, 13.32, 16.95),
    ('bdg:mjt:k1', 'bdg:mjt:node:11869564210', 1, 8, 1.27, 14.59, 4.31),
    ('bdg:mjt:k1', 'bdg:mjt:node:3384018115', 1, 9, 1.26, 15.85, 4.28),
    ('bdg:mjt:k1', 'bdg:mjt:node:11953687683', 1, 10, 0.09, 15.94, 1.50),
    ('bdg:mjt:k2', 'bdg:mjt:node:1013421519', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k2', 'bdg:mjt:node:11711275749', 0, 2, 0.57, 0.57, 2.21),
    ('bdg:mjt:k2', 'bdg:mjt:node:11711275747', 0, 3, 0.51, 1.08, 2.03),
    ('bdg:mjt:k2', 'bdg:mjt:node:11711275754', 0, 4, 0.64, 1.72, 2.42),
    ('bdg:mjt:k2', 'bdg:mjt:node:11711275756', 0, 5, 0.69, 2.41, 2.57),
    ('bdg:mjt:k2', 'bdg:mjt:node:11711275762', 0, 6, 0.93, 3.34, 3.29),
    ('bdg:mjt:k2', 'bdg:mjt:node:11711275768', 0, 7, 0.61, 3.95, 2.33),
    ('bdg:mjt:k2', 'bdg:mjt:node:11711326970', 0, 8, 0.52, 4.47, 2.06),
    ('bdg:mjt:k2', 'bdg:mjt:node:5509712946', 0, 9, 0.68, 5.15, 2.54),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256980', 0, 10, 0.38, 5.53, 1.64),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256978', 0, 11, 1.44, 6.97, 4.82),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256975', 0, 12, 1.11, 8.08, 3.83),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256974', 0, 13, 0.53, 8.61, 2.09),
    ('bdg:mjt:k2', 'bdg:mjt:node:9908576007', 0, 14, 0.61, 9.22, 2.33),
    ('bdg:mjt:k2', 'bdg:mjt:node:9908576006', 0, 15, 0.50, 9.72, 2.00),
    ('bdg:mjt:k2', 'bdg:mjt:node:3733985925', 0, 16, 0.47, 10.19, 1.91),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256964', 0, 17, 0.76, 10.95, 2.78),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256962', 0, 18, 0.54, 11.49, 2.12),
    ('bdg:mjt:k2', 'bdg:mjt:node:2930735109', 0, 19, 0.64, 12.13, 2.42),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256958', 0, 20, 0.77, 12.90, 2.81),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256957', 0, 21, 1.11, 14.01, 3.83),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256955', 0, 22, 0.78, 14.79, 2.84),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256953', 0, 23, 0.79, 15.58, 2.87),
    ('bdg:mjt:k2', 'bdg:mjt:node:1740402713', 0, 24, 0.94, 16.52, 3.32),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256949', 0, 25, 1.07, 17.59, 3.71),
    ('bdg:mjt:k2', 'bdg:mjt:node:12143596540', 0, 26, 0.57, 18.16, 2.21),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256945', 0, 27, 0.52, 18.68, 2.06),
    ('bdg:mjt:k2', 'bdg:mjt:node:9857446207', 0, 28, 0.78, 19.46, 2.84),
    ('bdg:mjt:k2', 'bdg:mjt:node:9857446207', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k2', 'bdg:mjt:node:12143596538', 1, 2, 0.17, 0.17, 1.50),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256943', 1, 3, 0.63, 0.80, 2.39),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256946', 1, 4, 0.24, 1.04, 1.50),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256947', 1, 5, 0.57, 1.61, 2.21),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256948', 1, 6, 0.40, 2.01, 1.70),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256951', 1, 7, 1.17, 3.18, 4.01),
    ('bdg:mjt:k2', 'bdg:mjt:node:11536873493', 1, 8, 1.73, 4.91, 5.69),
    ('bdg:mjt:k2', 'bdg:mjt:node:5472141476', 1, 9, 1.63, 6.54, 5.39),
    ('bdg:mjt:k2', 'bdg:mjt:node:5852845123', 1, 10, 0.76, 7.30, 2.78),
    ('bdg:mjt:k2', 'bdg:mjt:node:1837406607', 1, 11, 0.78, 8.08, 2.84),
    ('bdg:mjt:k2', 'bdg:mjt:node:5852880746', 1, 12, 1.12, 9.20, 3.86),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256960', 1, 13, 0.82, 10.02, 2.96),
    ('bdg:mjt:k2', 'bdg:mjt:node:8418027605', 1, 14, 0.61, 10.63, 2.33),
    ('bdg:mjt:k2', 'bdg:mjt:node:9544208662', 1, 15, 0.52, 11.15, 2.06),
    ('bdg:mjt:k2', 'bdg:mjt:node:5521580382', 1, 16, 1.00, 12.15, 3.50),
    ('bdg:mjt:k2', 'bdg:mjt:node:3468354463', 1, 17, 0.87, 13.02, 3.11),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256976', 1, 18, 0.82, 13.84, 2.96),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256977', 1, 19, 0.80, 14.64, 2.90),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256979', 1, 20, 1.45, 16.09, 4.85),
    ('bdg:mjt:k2', 'bdg:mjt:node:3468354465', 1, 21, 0.32, 16.41, 1.50),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256982', 1, 22, 0.70, 17.11, 2.60),
    ('bdg:mjt:k2', 'bdg:mjt:node:10680256987', 1, 23, 0.62, 17.73, 2.36),
    ('bdg:mjt:k2', 'bdg:mjt:node:11735239263', 1, 24, 0.32, 18.05, 1.50),
    ('bdg:mjt:k2', 'bdg:mjt:node:11735239265', 1, 25, 0.53, 18.58, 2.09),
    ('bdg:mjt:k2', 'bdg:mjt:node:11735239267', 1, 26, 0.99, 19.57, 3.47),
    ('bdg:mjt:k2', 'bdg:mjt:node:11735248670', 1, 27, 0.54, 20.11, 2.12),
    ('bdg:mjt:k2', 'bdg:mjt:node:11735248673', 1, 28, 0.33, 20.44, 1.50),
    ('bdg:mjt:k2', 'bdg:mjt:node:10778322187', 1, 29, 0.95, 21.39, 3.35),
    ('bdg:mjt:k2', 'bdg:mjt:node:11735248676', 1, 30, 0.35, 21.74, 1.55),
    ('bdg:mjt:k2', 'bdg:mjt:node:1013421519', 1, 31, 0.62, 22.36, 2.36),
    ('bdg:mjt:k3', 'bdg:mjt:node:11739021631', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k3', 'bdg:mjt:node:11549655660', 0, 2, 0.22, 0.22, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:10778322185', 0, 3, 0.31, 0.53, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:1013421519', 0, 4, 1.02, 1.55, 3.56),
    ('bdg:mjt:k3', 'bdg:mjt:node:11739021638', 0, 5, 0.40, 1.95, 1.70),
    ('bdg:mjt:k3', 'bdg:mjt:node:11739021640', 0, 6, 0.56, 2.51, 2.18),
    ('bdg:mjt:k3', 'bdg:mjt:node:10815698569', 0, 7, 0.66, 3.17, 2.48),
    ('bdg:mjt:k3', 'bdg:mjt:node:10815724000', 0, 8, 0.65, 3.82, 2.45),
    ('bdg:mjt:k3', 'bdg:mjt:node:11739021650', 0, 9, 0.72, 4.54, 2.66),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871900166', 0, 10, 0.55, 5.09, 2.15),
    ('bdg:mjt:k3', 'bdg:mjt:node:12626529701', 0, 11, 0.77, 5.86, 2.81),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871900167', 0, 12, 0.63, 6.49, 2.39),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871900168', 0, 13, 0.36, 6.85, 1.58),
    ('bdg:mjt:k3', 'bdg:mjt:node:11079292221', 0, 14, 0.65, 7.50, 2.45),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915369', 0, 15, 0.29, 7.79, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915370', 0, 16, 0.47, 8.26, 1.91),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915371', 0, 17, 0.56, 8.82, 2.18),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915372', 0, 18, 0.75, 9.57, 2.75),
    ('bdg:mjt:k3', 'bdg:mjt:node:11102748150', 0, 19, 0.25, 9.82, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:3890313810', 0, 20, 0.66, 10.48, 2.48),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915373', 0, 21, 0.24, 10.72, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915374', 0, 22, 0.80, 11.52, 2.90),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915375', 0, 23, 0.43, 11.95, 1.79),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915376', 0, 24, 0.65, 12.60, 2.45),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915377', 0, 25, 0.99, 13.59, 3.47),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915378', 0, 26, 0.59, 14.18, 2.27),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915379', 0, 27, 0.81, 14.99, 2.93),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915380', 0, 28, 0.18, 15.17, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915381', 0, 29, 0.21, 15.38, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871915381', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512399', 1, 2, 0.30, 0.30, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512400', 1, 3, 0.34, 0.64, 1.52),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512401', 1, 4, 0.43, 1.07, 1.79),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512402', 1, 5, 0.63, 1.70, 2.39),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512404', 1, 6, 1.16, 2.86, 3.98),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512406', 1, 7, 0.94, 3.80, 3.32),
    ('bdg:mjt:k3', 'bdg:mjt:node:11102748151', 1, 8, 1.01, 4.81, 3.53),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512409', 1, 9, 1.12, 5.93, 3.86),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512410', 1, 10, 0.39, 6.32, 1.67),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512411', 1, 11, 0.42, 6.74, 1.76),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512412', 1, 12, 0.55, 7.29, 2.15),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512413', 1, 13, 0.47, 7.76, 1.91),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512414', 1, 14, 0.43, 8.19, 1.79),
    ('bdg:mjt:k3', 'bdg:mjt:node:3384018112', 1, 15, 0.58, 8.77, 2.24),
    ('bdg:mjt:k3', 'bdg:mjt:node:11876512415', 1, 16, 0.77, 9.54, 2.81),
    ('bdg:mjt:k3', 'bdg:mjt:node:10815837029', 1, 17, 0.55, 10.09, 2.15),
    ('bdg:mjt:k3', 'bdg:mjt:node:3272569139', 1, 18, 0.74, 10.83, 2.72),
    ('bdg:mjt:k3', 'bdg:mjt:node:11181449063', 1, 19, 0.28, 11.11, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:11883812980', 1, 20, 0.72, 11.83, 2.66),
    ('bdg:mjt:k3', 'bdg:mjt:node:10794770951', 1, 21, 0.39, 12.22, 1.67),
    ('bdg:mjt:k3', 'bdg:mjt:node:11871900165', 1, 22, 0.32, 12.54, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:1013421519', 1, 23, 0.30, 12.84, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:29354882', 1, 24, 0.29, 13.13, 1.50),
    ('bdg:mjt:k3', 'bdg:mjt:node:10778347105', 1, 25, 0.44, 13.57, 1.82),
    ('bdg:mjt:k3', 'bdg:mjt:node:11138593921', 1, 26, 0.35, 13.92, 1.55),
    ('bdg:mjt:k3', 'bdg:mjt:node:11739021628', 1, 27, 0.58, 14.50, 2.24),
    ('bdg:mjt:k3', 'bdg:mjt:node:11138593914', 1, 28, 0.57, 15.07, 2.21),
    ('bdg:mjt:k3', 'bdg:mjt:node:3376669070', 1, 29, 0.47, 15.54, 1.91),
    ('bdg:mjt:k3', 'bdg:mjt:node:3376669074', 1, 30, 0.36, 15.90, 1.58),
    ('bdg:mjt:k3', 'bdg:mjt:node:11739021631', 1, 31, 0.43, 16.33, 1.79),
    ('bdg:mjt:k4', 'bdg:mjt:node:11953687683', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k4', 'bdg:mjt:node:11739021651', 0, 2, 1.02, 1.02, 3.56),
    ('bdg:mjt:k4', 'bdg:mjt:node:11739021645', 0, 3, 0.81, 1.83, 2.93),
    ('bdg:mjt:k4', 'bdg:mjt:node:11181449075', 0, 4, 0.30, 2.13, 1.50),
    ('bdg:mjt:k4', 'bdg:mjt:node:11690954337', 0, 5, 0.54, 2.67, 2.12),
    ('bdg:mjt:k4', 'bdg:mjt:node:7835804493', 0, 6, 1.50, 4.17, 5.00),
    ('bdg:mjt:k4', 'bdg:mjt:node:9805665836', 0, 7, 0.80, 4.97, 2.90),
    ('bdg:mjt:k4', 'bdg:mjt:node:3376669070', 0, 8, 0.91, 5.88, 3.23),
    ('bdg:mjt:k4', 'bdg:mjt:node:10793008228', 0, 9, 0.59, 6.47, 2.27),
    ('bdg:mjt:k4', 'bdg:mjt:node:11739021635', 0, 10, 0.10, 6.57, 1.50),
    ('bdg:mjt:k4', 'bdg:mjt:node:11944002068', 0, 11, 0.46, 7.03, 1.88),
    ('bdg:mjt:k4', 'bdg:mjt:node:10778322180', 0, 12, 0.57, 7.60, 2.21),
    ('bdg:mjt:k4', 'bdg:mjt:node:1663274764', 0, 13, 0.34, 7.94, 1.52),
    ('bdg:mjt:k4', 'bdg:mjt:node:9739234183', 0, 14, 0.90, 8.84, 3.20),
    ('bdg:mjt:k4', 'bdg:mjt:node:3797907525', 0, 15, 0.71, 9.55, 2.63),
    ('bdg:mjt:k4', 'bdg:mjt:node:3797907525', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k4', 'bdg:mjt:node:25448775', 1, 2, 0.56, 0.56, 2.18),
    ('bdg:mjt:k4', 'bdg:mjt:node:11104718109', 1, 3, 0.30, 0.86, 1.50),
    ('bdg:mjt:k4', 'bdg:mjt:node:11944002067', 1, 4, 0.57, 1.43, 2.21),
    ('bdg:mjt:k4', 'bdg:mjt:node:11739021636', 1, 5, 0.46, 1.89, 1.88),
    ('bdg:mjt:k4', 'bdg:mjt:node:10778322184', 1, 6, 0.26, 2.15, 1.50),
    ('bdg:mjt:k4', 'bdg:mjt:node:10778322185', 1, 7, 0.43, 2.58, 1.79),
    ('bdg:mjt:k4', 'bdg:mjt:node:10778322186', 1, 8, 0.26, 2.84, 1.50),
    ('bdg:mjt:k4', 'bdg:mjt:node:3476230982', 1, 9, 0.54, 3.38, 2.12),
    ('bdg:mjt:k4', 'bdg:mjt:node:11346470613', 1, 10, 0.62, 4.00, 2.36),
    ('bdg:mjt:k4', 'bdg:mjt:node:11690863390', 1, 11, 1.05, 5.05, 3.65),
    ('bdg:mjt:k4', 'bdg:mjt:node:11181449064', 1, 12, 0.66, 5.71, 2.48),
    ('bdg:mjt:k4', 'bdg:mjt:node:11690907978', 1, 13, 0.12, 5.83, 1.50),
    ('bdg:mjt:k4', 'bdg:mjt:node:11690921606', 1, 14, 1.10, 6.93, 3.80),
    ('bdg:mjt:k4', 'bdg:mjt:node:11953687683', 1, 15, 0.99, 7.92, 3.47),
    ('bdg:mjt:k5', 'bdg:mjt:node:3375793676', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k5', 'bdg:mjt:node:12813237925', 0, 2, 0.94, 0.94, 3.32),
    ('bdg:mjt:k5', 'bdg:mjt:node:13027277061', 0, 3, 0.33, 1.27, 1.50),
    ('bdg:mjt:k5', 'bdg:mjt:node:13243220016', 0, 4, 0.80, 2.07, 2.90),
    ('bdg:mjt:k5', 'bdg:mjt:node:3375793678', 0, 5, 0.46, 2.53, 1.88),
    ('bdg:mjt:k5', 'bdg:mjt:node:3375793682', 0, 6, 0.47, 3.00, 1.91),
    ('bdg:mjt:k5', 'bdg:mjt:node:9807953321', 0, 7, 1.03, 4.03, 3.59),
    ('bdg:mjt:k5', 'bdg:mjt:node:11346444843', 0, 8, 0.41, 4.44, 1.73),
    ('bdg:mjt:k5', 'bdg:mjt:node:11707030834', 0, 9, 0.36, 4.80, 1.58),
    ('bdg:mjt:k5', 'bdg:mjt:node:11707030858', 0, 10, 0.60, 5.40, 2.30),
    ('bdg:mjt:k5', 'bdg:mjt:node:10771913954', 0, 11, 1.90, 7.30, 6.20),
    ('bdg:mjt:k5', 'bdg:mjt:node:10815724000', 0, 12, 2.16, 9.46, 6.98),
    ('bdg:mjt:k5', 'bdg:mjt:node:11707031626', 0, 13, 0.98, 10.44, 3.44),
    ('bdg:mjt:k5', 'bdg:mjt:node:10771913960', 0, 14, 0.85, 11.29, 3.05),
    ('bdg:mjt:k5', 'bdg:mjt:node:11711185186', 0, 15, 15.80, 27.09, 25.45),
    ('bdg:mjt:k5', 'bdg:mjt:node:11711185190', 0, 16, 1.37, 28.46, 4.61),
    ('bdg:mjt:k5', 'bdg:mjt:node:13243247550', 0, 17, 0.44, 28.90, 1.82),
    ('bdg:mjt:k5', 'bdg:mjt:node:13243813955', 0, 18, 0.52, 29.42, 2.06),
    ('bdg:mjt:k5', 'bdg:mjt:node:13243813955', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k5', 'bdg:mjt:node:10771913965', 1, 2, 0.29, 0.29, 1.50),
    ('bdg:mjt:k5', 'bdg:mjt:node:11711185189', 1, 3, 0.71, 1.00, 2.63),
    ('bdg:mjt:k5', 'bdg:mjt:node:13243247552', 1, 4, 1.61, 2.61, 5.33),
    ('bdg:mjt:k5', 'bdg:mjt:node:13243247554', 1, 5, 0.45, 3.06, 1.85),
    ('bdg:mjt:k5', 'bdg:mjt:node:10771913966', 1, 6, 0.66, 3.72, 2.48),
    ('bdg:mjt:k5', 'bdg:mjt:node:3476277705', 1, 7, 16.00, 19.72, 25.76),
    ('bdg:mjt:k5', 'bdg:mjt:node:10771913959', 1, 8, 0.76, 20.48, 2.78),
    ('bdg:mjt:k5', 'bdg:mjt:node:3272569138', 1, 9, 1.24, 21.72, 4.22),
    ('bdg:mjt:k5', 'bdg:mjt:node:10771913955', 1, 10, 2.06, 23.78, 6.68),
    ('bdg:mjt:k5', 'bdg:mjt:node:3375794696', 1, 11, 1.88, 25.66, 6.14),
    ('bdg:mjt:k5', 'bdg:mjt:node:10771913968', 1, 12, 0.68, 26.34, 2.54),
    ('bdg:mjt:k5', 'bdg:mjt:node:9807948645', 1, 13, 0.79, 27.13, 2.87),
    ('bdg:mjt:k5', 'bdg:mjt:node:3377028653', 1, 14, 0.91, 28.04, 3.23),
    ('bdg:mjt:k5', 'bdg:mjt:node:3377028651', 1, 15, 0.44, 28.48, 1.82),
    ('bdg:mjt:k5', 'bdg:mjt:node:13243220020', 1, 16, 1.14, 29.62, 3.92),
    ('bdg:mjt:k5', 'bdg:mjt:node:13243220022', 1, 17, 0.38, 30.00, 1.64),
    ('bdg:mjt:k5', 'bdg:mjt:node:12813237927', 1, 18, 0.33, 30.33, 1.50),
    ('bdg:mjt:k5', 'bdg:mjt:node:3375793676', 1, 19, 0.95, 31.28, 3.35),
    ('bdg:mjt:k6', 'bdg:mjt:node:11953687683', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k6', 'bdg:mjt:node:9737570944', 0, 2, 0.84, 0.84, 3.02),
    ('bdg:mjt:k6', 'bdg:mjt:node:11739021651', 0, 3, 0.23, 1.07, 1.50),
    ('bdg:mjt:k6', 'bdg:mjt:node:12628930761', 0, 4, 0.70, 1.77, 2.60),
    ('bdg:mjt:k6', 'bdg:mjt:node:10815724000', 0, 5, 0.52, 2.29, 2.06),
    ('bdg:mjt:k6', 'bdg:mjt:node:12628930745', 0, 6, 4.13, 6.42, 7.02),
    ('bdg:mjt:k6', 'bdg:mjt:node:12628930747', 0, 7, 1.51, 7.93, 5.03),
    ('bdg:mjt:k6', 'bdg:mjt:node:11871915375', 0, 8, 0.89, 8.82, 3.17),
    ('bdg:mjt:k6', 'bdg:mjt:node:12628930751', 0, 9, 1.47, 10.29, 4.91),
    ('bdg:mjt:k6', 'bdg:mjt:node:12628930754', 0, 10, 1.51, 11.80, 5.03),
    ('bdg:mjt:k6', 'bdg:mjt:node:12628930758', 0, 11, 8.62, 20.42, 14.11),
    ('bdg:mjt:k6', 'bdg:mjt:node:3888893413', 0, 12, 5.33, 25.75, 8.92),
    ('bdg:mjt:k6', 'bdg:mjt:node:3888893413', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:mjt:k6', 'bdg:mjt:node:12628930756', 1, 2, 11.84, 11.84, 19.19),
    ('bdg:mjt:k6', 'bdg:mjt:node:12628930750', 1, 3, 3.65, 15.49, 11.45),
    ('bdg:mjt:k6', 'bdg:mjt:node:11876512404', 1, 4, 1.62, 17.11, 5.36),
    ('bdg:mjt:k6', 'bdg:mjt:node:3889011981', 1, 5, 2.23, 19.34, 7.19),
    ('bdg:mjt:k6', 'bdg:mjt:node:10815837029', 1, 6, 3.12, 22.46, 9.86),
    ('bdg:mjt:k6', 'bdg:mjt:node:11690907978', 1, 7, 0.92, 23.38, 3.26),
    ('bdg:mjt:k6', 'bdg:mjt:node:11953687683', 1, 8, 1.65, 25.03, 5.45)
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
-- 8. Route Service Windows (WIB / UTC+7)
-- ---------------------------------------------------------------------------
WITH seed_windows (
  route_ext_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
) AS (
  VALUES
    ('bdg:ka:bandung-raya', 'all', 240, 1410, 30.00, TRUE,
      'KAI Commuter Wilayah 2 Bandung (Gapeka)', 'https://commuterline.id', DATE '2026-12-06',
      'Operasional harian ~04:00-23:30 WIB; headway rata-rata estimasi 30 menit'),
    ('bdg:mjt:k1', 'all', 280, 1230, 15.00, TRUE,
      'Dishub Jawa Barat / Metro Jabar Trans', 'https://www.openstreetmap.org', DATE '2026-12-06',
      'Jam operasional resmi MJT K1 04:40-20:30 WIB; headway estimasi 15 menit'),
    ('bdg:mjt:k2', 'all', 270, 1200, 12.00, TRUE,
      'Dishub Jawa Barat / Metro Jabar Trans', 'https://www.openstreetmap.org', DATE '2026-12-06',
      'Jam operasional resmi MJT K2 04:30-20:00 WIB; headway estimasi 12 menit'),
    ('bdg:mjt:k3', 'all', 270, 1200, 12.00, TRUE,
      'Dishub Jawa Barat / Metro Jabar Trans', 'https://www.openstreetmap.org', DATE '2026-12-06',
      'Jam operasional resmi MJT K3 04:30-20:00 WIB; headway estimasi 12 menit'),
    ('bdg:mjt:k4', 'all', 270, 1230, 12.00, TRUE,
      'Dishub Jawa Barat / Metro Jabar Trans', 'https://www.openstreetmap.org', DATE '2026-12-06',
      'Jam operasional resmi MJT K4 04:30-20:30 WIB; headway estimasi 12 menit'),
    ('bdg:mjt:k5', 'all', 270, 1170, 15.00, TRUE,
      'Dishub Jawa Barat / Metro Jabar Trans', 'https://www.openstreetmap.org', DATE '2026-12-06',
      'Jam operasional resmi MJT K5 04:30-19:30 WIB; headway estimasi 15 menit'),
    ('bdg:mjt:k6', 'all', 360, 840, 20.00, TRUE,
      'Dishub Jawa Barat / Metro Jabar Trans', 'https://www.openstreetmap.org', DATE '2026-12-06',
      'Jam operasional resmi MJT K6 06:00-14:00 WIB; arah pulang OSM parsial (8 halte); headway estimasi 20 menit')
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
-- 9. Walking Transfers (55 bidirectional pairs: 7 Rail<->MJT <=450m + 48 MJT<->MJT <=300m)
-- ---------------------------------------------------------------------------
WITH seed_transfers (from_ext_id, to_ext_id, walk_distance_m, walk_minutes, notes) AS (
  VALUES
    ('bdg:ka:PDL', 'bdg:mjt:node:11536873493', 74, 1.0, 'Transfer jalan kaki Stasiun Padalarang - Halte MJT Stasiun Kereta Cepat Padalarang (K2, ~74m)'),
    ('bdg:ka:CIR', 'bdg:mjt:node:11735239267', 316, 4.2, 'Transfer jalan kaki Stasiun Ciroyom - Halte MJT SMA Trinitas (K2, ~316m)'),
    ('bdg:ka:BD', 'bdg:mjt:node:11735248673', 351, 4.7, 'Transfer jalan kaki Stasiun Bandung - Halte MJT SMA Pasundan (K2, ~351m)'),
    ('bdg:ka:BD', 'bdg:mjt:node:10778347105', 287, 3.8, 'Transfer jalan kaki Stasiun Bandung - Halte MJT Stasiun Timur (K3, ~287m)'),
    ('bdg:ka:BD', 'bdg:mjt:node:11138593921', 198, 2.6, 'Transfer jalan kaki Stasiun Bandung - Halte MJT Stasiun Bandung (K3, ~198m)'),
    ('bdg:ka:BD', 'bdg:mjt:node:7835804493', 201, 2.7, 'Transfer jalan kaki Stasiun Bandung - Halte MJT Stasiun Hall (K4, ~201m)'),
    ('bdg:ka:BD', 'bdg:mjt:node:3476230982', 360, 4.8, 'Transfer jalan kaki Stasiun Bandung - Halte MJT Pasar Baru (K4, ~360m)'),
    ('bdg:mjt:node:11953687683', 'bdg:mjt:node:3384018115', 93, 1.2, 'Transfer MJT Terminal Leuwipanjang (K1/K4/K6) - Leuwipanjang Soekarno Hatta (K1, ~93m)'),
    ('bdg:mjt:node:11869564204', 'bdg:mjt:node:11739021651', 280, 3.7, 'Transfer MJT Hotel Grand Pasundan (K1) - Rumah Sakit Immanuel A (K4/K6, ~280m)'),
    ('bdg:mjt:node:11869564204', 'bdg:mjt:node:11690921606', 274, 3.7, 'Transfer MJT Hotel Grand Pasundan (K1) - Rumah Sakit Immanuel B (K4, ~274m)'),
    ('bdg:mjt:node:11869564204', 'bdg:mjt:node:9737570944', 273, 3.6, 'Transfer MJT Hotel Grand Pasundan (K1) - SDN Babakan Tarogong (K6, ~273m)'),
    ('bdg:mjt:node:1013421519', 'bdg:mjt:node:29354882', 289, 3.9, 'Transfer MJT Alun-alun Bandung (K2/K3) - Banceuy (K3, ~289m)'),
    ('bdg:mjt:node:11711275749', 'bdg:mjt:node:11346470613', 270, 3.6, 'Transfer MJT KEB Hana Bank (K2) - Dalem Kaum (K4, ~270m)'),
    ('bdg:mjt:node:10778322187', 'bdg:mjt:node:9805665836', 159, 2.1, 'Transfer MJT Perintis Kemerdekaan (K2) - SMK Negeri 1 Bandung (K4, ~159m)'),
    ('bdg:mjt:node:10778322187', 'bdg:mjt:node:10778322186', 145, 1.9, 'Transfer MJT Perintis Kemerdekaan (K2) - Bank Indonesia (K4, ~145m)'),
    ('bdg:mjt:node:11735248676', 'bdg:mjt:node:10778322186', 223, 3.0, 'Transfer MJT Lembong (K2) - Bank Indonesia (K4, ~223m)'),
    ('bdg:mjt:node:11739021631', 'bdg:mjt:node:10793008228', 153, 2.0, 'Transfer MJT Bandung Electronic Center (K3) - Riau XL (K4, ~153m)'),
    ('bdg:mjt:node:11739021631', 'bdg:mjt:node:11739021635', 221, 2.9, 'Transfer MJT Bandung Electronic Center (K3) - Hotel The-One-O-One A (K4, ~221m)'),
    ('bdg:mjt:node:11739021631', 'bdg:mjt:node:11739021636', 223, 3.0, 'Transfer MJT Bandung Electronic Center (K3) - Hotel The-One-O-One B (K4, ~223m)'),
    ('bdg:mjt:node:11739021631', 'bdg:mjt:node:10778322184', 163, 2.2, 'Transfer MJT Bandung Electronic Center (K3) - Bandung Indah Plaza (K4, ~163m)'),
    ('bdg:mjt:node:11549655660', 'bdg:mjt:node:10778322184', 173, 2.3, 'Transfer MJT Museum Kota Bandung (K3) - Bandung Indah Plaza (K4, ~173m)'),
    ('bdg:mjt:node:10778322185', 'bdg:mjt:node:9805665836', 171, 2.3, 'Transfer MJT Merdeka (K3/K4) - SMK Negeri 1 Bandung (K4, ~171m)'),
    ('bdg:mjt:node:10778322185', 'bdg:mjt:node:10778322186', 257, 3.4, 'Transfer MJT Merdeka (K3/K4) - Bank Indonesia (K4, ~257m)'),
    ('bdg:mjt:node:11739021638', 'bdg:mjt:node:11346470613', 116, 1.5, 'Transfer MJT Toko Mas ABC (K3) - Dalem Kaum (K4, ~116m)'),
    ('bdg:mjt:node:10815698569', 'bdg:mjt:node:11739021645', 278, 3.7, 'Transfer MJT Taman Tegallega (K3) - Taman Tegallega (K4, ~278m)'),
    ('bdg:mjt:node:10815698569', 'bdg:mjt:node:11181449075', 104, 1.4, 'Transfer MJT Taman Tegallega (K3) - Pintu Masuk Terminal Tegallega (K4, ~104m)'),
    ('bdg:mjt:node:10815698569', 'bdg:mjt:node:11690863390', 292, 3.9, 'Transfer MJT Taman Tegallega (K3) - Jalan Ibu Inggit Garnasih (K4, ~292m)'),
    ('bdg:mjt:node:10815724000', 'bdg:mjt:node:3272569139', 16, 1.0, 'Transfer MJT Muhammad Toha 1 (PT INTI A) (K3/K5/K6) - Sekolah Ganesha (K3, ~16m)'),
    ('bdg:mjt:node:10815724000', 'bdg:mjt:node:11181449063', 274, 3.7, 'Transfer MJT Muhammad Toha 1 (PT INTI A) (K3/K5/K6) - Taman Tegalega 3 (K3, ~274m)'),
    ('bdg:mjt:node:10815724000', 'bdg:mjt:node:11181449064', 241, 3.2, 'Transfer MJT Muhammad Toha 1 (PT INTI A) (K3/K5/K6) - Pasar Tegalega (K4, ~241m)'),
    ('bdg:mjt:node:10815724000', 'bdg:mjt:node:11690907978', 180, 2.4, 'Transfer MJT Muhammad Toha 1 (PT INTI A) (K3/K5/K6) - Simpang Mohamad Toha Biddokkes (K4/K6, ~180m)'),
    ('bdg:mjt:node:10815724000', 'bdg:mjt:node:3272569138', 178, 2.4, 'Transfer MJT Muhammad Toha 1 (PT INTI A) (K3/K5/K6) - PT INTI B (BKR 5) (K5, ~178m)'),
    ('bdg:mjt:node:11739021650', 'bdg:mjt:node:10815837029', 27, 1.0, 'Transfer MJT Madurasa Tengah (K3) - TK Kemala Bhayangkari (K3/K6, ~27m)'),
    ('bdg:mjt:node:11739021650', 'bdg:mjt:node:11707031626', 255, 3.4, 'Transfer MJT Madurasa Tengah (K3) - Simpang By Pass Soekarno Hatta A (K5, ~255m)'),
    ('bdg:mjt:node:11871915377', 'bdg:mjt:node:12628930751', 155, 2.1, 'Transfer MJT Masjid Jami'' Baitul Huda B (K3) - Pasar Baleendah A (K6, ~155m)'),
    ('bdg:mjt:node:11871915377', 'bdg:mjt:node:12628930750', 145, 1.9, 'Transfer MJT Masjid Jami'' Baitul Huda B (K3) - Pasar Baleendah B (K6, ~145m)'),
    ('bdg:mjt:node:11876512401', 'bdg:mjt:node:12628930751', 144, 1.9, 'Transfer MJT Masjid Jami'' Baitul Huda A (K3) - Pasar Baleendah A (K6, ~144m)'),
    ('bdg:mjt:node:11876512401', 'bdg:mjt:node:12628930750', 134, 1.8, 'Transfer MJT Masjid Jami'' Baitul Huda A (K3) - Pasar Baleendah B (K6, ~134m)'),
    ('bdg:mjt:node:10815837029', 'bdg:mjt:node:11707031626', 233, 3.1, 'Transfer MJT TK Kemala Bhayangkari (K3/K6) - Simpang By Pass Soekarno Hatta A (K5, ~233m)'),
    ('bdg:mjt:node:3272569139', 'bdg:mjt:node:11181449064', 251, 3.3, 'Transfer MJT Sekolah Ganesha (K3) - Pasar Tegalega (K4, ~251m)'),
    ('bdg:mjt:node:3272569139', 'bdg:mjt:node:11690907978', 182, 2.4, 'Transfer MJT Sekolah Ganesha (K3) - Simpang Mohamad Toha Biddokkes (K4/K6, ~182m)'),
    ('bdg:mjt:node:3272569139', 'bdg:mjt:node:3272569138', 191, 2.5, 'Transfer MJT Sekolah Ganesha (K3) - PT INTI B (BKR 5) (K5, ~191m)'),
    ('bdg:mjt:node:11181449063', 'bdg:mjt:node:11181449064', 34, 1.0, 'Transfer MJT Taman Tegalega 3 (K3) - Pasar Tegalega (K4, ~34m)'),
    ('bdg:mjt:node:11181449063', 'bdg:mjt:node:11690907978', 143, 1.9, 'Transfer MJT Taman Tegalega 3 (K3) - Simpang Mohamad Toha Biddokkes (K4/K6, ~143m)'),
    ('bdg:mjt:node:11181449063', 'bdg:mjt:node:3272569138', 117, 1.6, 'Transfer MJT Taman Tegalega 3 (K3) - PT INTI B (BKR 5) (K5, ~117m)'),
    ('bdg:mjt:node:10778347105', 'bdg:mjt:node:7835804493', 237, 3.2, 'Transfer MJT Stasiun Timur (K3) - Stasiun Hall (K4, ~237m)'),
    ('bdg:mjt:node:10778347105', 'bdg:mjt:node:3476230982', 121, 1.6, 'Transfer MJT Stasiun Timur (K3) - Pasar Baru (K4, ~121m)'),
    ('bdg:mjt:node:11739021651', 'bdg:mjt:node:11690921606', 27, 1.0, 'Transfer MJT Rumah Sakit Immanuel A (K4/K6) - Rumah Sakit Immanuel B (K4, ~27m)'),
    ('bdg:mjt:node:11739021651', 'bdg:mjt:node:9737570944', 225, 3.0, 'Transfer MJT Rumah Sakit Immanuel A (K4/K6) - SDN Babakan Tarogong (K6, ~225m)'),
    ('bdg:mjt:node:11739021645', 'bdg:mjt:node:12628930761', 125, 1.7, 'Transfer MJT Taman Tegallega (K4) - Muara A (K6, ~125m)'),
    ('bdg:mjt:node:3797907525', 'bdg:mjt:node:3375793676', 70, 1.0, 'Transfer MJT Dipatiukur (K4) - UNPAD Dipatiukur (K5, ~70m)'),
    ('bdg:mjt:node:11181449064', 'bdg:mjt:node:11690907978', 125, 1.7, 'Transfer MJT Pasar Tegalega (K4) - Simpang Mohamad Toha Biddokkes (K4/K6, ~125m)'),
    ('bdg:mjt:node:11181449064', 'bdg:mjt:node:3272569138', 84, 1.1, 'Transfer MJT Pasar Tegalega (K4) - PT INTI B (BKR 5) (K5, ~84m)'),
    ('bdg:mjt:node:11690907978', 'bdg:mjt:node:3272569138', 140, 1.9, 'Transfer MJT Simpang Mohamad Toha Biddokkes (K4/K6) - PT INTI B (BKR 5) (K5, ~140m)'),
    ('bdg:mjt:node:11690921606', 'bdg:mjt:node:9737570944', 199, 2.7, 'Transfer MJT Rumah Sakit Immanuel B (K4) - SDN Babakan Tarogong (K6, ~199m)')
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
-- 10. Data Sources Attribution (Bandung Raya)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'bdg-ka-lokal', 'ka_lokal', 'bandung_raya',
    'Commuter Line Bandung Raya (Padalarang – Cicalengka)',
    'KAI Commuter Wilayah 2 Bandung & OpenStreetMap (API v0.6 / Overpass)',
    'https://commuterline.id',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    '14 stasiun terverifikasi (13 aktif penumpang + Stasiun Andir pass-through non-penumpang), tarif flat Rp5.000; jarak Haversine & waktu tempuh segmen estimasi.',
    'data/bandung_raya_sources.md',
    'partial'
  ),
  (
    'bdg-mjt', 'mjt', 'bandung_raya',
    'Metro Jabar Trans (Koridor K1–K6)',
    'Dishub Jawa Barat / Metro Jabar Trans & OpenStreetMap (12 relasi rute)',
    'https://www.openstreetmap.org',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    '6 koridor utama K1-K6 dua arah (202 halte unik dari OSM), tarif flat umum Rp4.900, jam operasional resmi WIB per koridor; headway/waktu segmen estimasi dan K6 arah pulang OSM parsial (8 halte).',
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
