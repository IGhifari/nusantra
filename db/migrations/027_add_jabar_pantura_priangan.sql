-- Migration 027: Paket B Jawa Barat — Pantura (Subang, Indramayu, Cirebon + BRT Trans Cirebon) & Priangan Timur (Tasikmalaya, Ciamis, Banjar)
--   - Expands mode CHECK constraints across stops, routes, fares, data_sources to add 'trans_cirebon'
--   - KA Gunungjati / Cakrabuana (GJ): 7 OSM-verified stations (Gambir – Bekasi – Cikampek – Pegadenbaru – Haurgeulis – Jatibarang – Cirebon),
--     region_code='bandung_raya', mode='ka_lokal', reference Economy fare Rp150.000 (fare_estimated=true), 05:40-22:00 WIB (~150m headway)
--   - KA Pangandaran (PN): 8 OSM-verified stations (Bandung – Kiaracondong – Leles – Cibatu – Cipeundeuy – Tasikmalaya – Ciamis – Banjar),
--     region_code='bandung_raya', mode='ka_lokal', reference Economy fare Rp100.000 (fare_estimated=true), 09:00-22:30 WIB (~240m headway)
--   - BRT Trans Cirebon Koridor 2 (TC-K2): 44 OSM-verified stops from rel/19526732 (Terminal Harjamukti loop via CSB Mall, Grage Mall, PGC, Keraton Kacirebonan),
--     region_code='bandung_raya', mode='trans_cirebon', flat Rp5.000 (non-JakLingko & non-MJT 120m), 06:00-18:00 WIB (~20m headway)
--   - Verified walking transfers <= 450m only (Opsi A: NO fake walk transfer GJ07 Cirebon <-> TC-K2 since closest stop SDN Kebon Baru is 861m > 450m)
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-07 (see data/jabar_pantura_priangan_sources.md):
--   - Coordinates & BRT relation: OpenStreetMap Overpass / Nominatim (ODbL 1.0)
--   - Fares & operations: PT KAI (Access by KAI) & Dishub Kota Cirebon (BRT Trans Cirebon)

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
      AND pg_get_constraintdef(oid) LIKE '%trans_cirebon%'
  ) THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops
      ADD CONSTRAINT stops_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'routes'::regclass
      AND conname = 'routes_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%trans_cirebon%'
  ) THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes
      ADD CONSTRAINT routes_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fares'::regclass
      AND conname = 'fares_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%trans_cirebon%'
  ) THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares
      ADD CONSTRAINT fares_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'data_sources'::regclass
      AND conname = 'data_sources_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%trans_cirebon%'
  ) THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
    ALTER TABLE data_sources
      ADD CONSTRAINT data_sources_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'trans_cirebon', 'all'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Fares: JBR-KA-PANTURA, JBR-KA-PANGANDARAN, JBR-TRANS-CIREBON
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'JBR-KA-PANTURA', 'ka_lokal', 'bandung_raya',
    'KA Gunungjati / Cakrabuana (Pantura Jabar)', 'flat',
    150000, NULL, 0, NULL, 150000,
    '05:40-22:00', DATE '2025-02-01', NULL, TRUE,
    'Tarif acuan Ekonomi KA Gunungjati / Cakrabuana ruas Gambir – Bekasi – Cikampek – Pegadenbaru – Haurgeulis – Jatibarang – Cirebon mulai Rp150.000 (tarif aktual mengikuti kelas Ekonomi/Eksekutif & tanggal di Access by KAI). Non-JakLingko.'
  ),
  (
    'JBR-KA-PANGANDARAN', 'ka_lokal', 'bandung_raya',
    'KA Pangandaran (Bandung – Tasikmalaya – Banjar)', 'flat',
    100000, NULL, 0, NULL, 100000,
    '09:00-22:30', DATE '2024-01-24', NULL, TRUE,
    'Tarif acuan Ekonomi KA Pangandaran ruas Bandung – Kiaracondong – Leles – Cibatu – Cipeundeuy – Tasikmalaya – Ciamis – Banjar mulai Rp100.000 (tarif aktual mengikuti kelas Ekonomi/Eksekutif & tanggal di Access by KAI). Non-JakLingko.'
  ),
  (
    'JBR-TRANS-CIREBON', 'trans_cirebon', 'bandung_raya',
    'BRT Trans Cirebon (Koridor 2)', 'flat',
    5000, NULL, 0, NULL, 5000,
    '06:00-18:00', DATE '2023-07-17', NULL, TRUE,
    'Tarif flat umum BRT Trans Cirebon Rp5.000 (pelajar/mahasiswa Rp3.500). Non-JakLingko dan tidak termasuk integrasi 120 menit Metro Jabar Trans.'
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
-- 3. Stops: GJ (7), PN (8), TC-K2 (44) = 59 stops in bandung_raya
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  ('bdg:ka:GJ01', 'GJ01', 'Gambir', 'ka_lokal', 'bandung_raya', -6.176655, 106.830647, '{"operator":"kai","service":"ka_antarkota_pantura","line":"GJ","osm_id":"node/4891132084","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GJ02', 'GJ02', 'Bekasi', 'ka_lokal', 'bandung_raya', -6.236214, 106.998744, '{"operator":"kai","service":"ka_antarkota_pantura","line":"GJ","osm_id":"node/3469731328","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GJ03', 'GJ03', 'Cikampek', 'ka_lokal', 'bandung_raya', -6.406430, 107.458907, '{"operator":"kai","service":"ka_antarkota_pantura","line":"GJ","osm_id":"node/7835804886","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GJ04', 'GJ04', 'Pegadenbaru', 'ka_lokal', 'bandung_raya', -6.453601, 107.817096, '{"operator":"kai","service":"ka_antarkota_pantura","line":"GJ","osm_id":"node/7849142891","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GJ05', 'GJ05', 'Haurgeulis', 'ka_lokal', 'bandung_raya', -6.458515, 107.940964, '{"operator":"kai","service":"ka_antarkota_pantura","line":"GJ","osm_id":"node/1228535077","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GJ06', 'GJ06', 'Jatibarang', 'ka_lokal', 'bandung_raya', -6.472795, 108.306428, '{"operator":"kai","service":"ka_antarkota_pantura","line":"GJ","osm_id":"node/1228535069","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:GJ07', 'GJ07', 'Cirebon', 'ka_lokal', 'bandung_raya', -6.705355, 108.555350, '{"operator":"kai","service":"ka_antarkota_pantura","line":"GJ","osm_id":"node/5529652925","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:PN01', 'PN01', 'Bandung', 'ka_lokal', 'bandung_raya', -6.914258, 107.602124, '{"operator":"kai","service":"ka_antarkota_priangan","line":"PN","osm_id":"node/10693460294","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:PN02', 'PN02', 'Kiaracondong', 'ka_lokal', 'bandung_raya', -6.924750, 107.646277, '{"operator":"kai","service":"ka_antarkota_priangan","line":"PN","osm_id":"node/5298718924","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:PN03', 'PN03', 'Leles', 'ka_lokal', 'bandung_raya', -7.084442, 107.899761, '{"operator":"kai","service":"ka_antarkota_priangan","line":"PN","osm_id":"node/10312427697","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:PN04', 'PN04', 'Cibatu', 'ka_lokal', 'bandung_raya', -7.100024, 107.979436, '{"operator":"kai","service":"ka_antarkota_priangan","line":"PN","osm_id":"node/1229556924","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:PN05', 'PN05', 'Cipeundeuy', 'ka_lokal', 'bandung_raya', -7.093549, 108.100653, '{"operator":"kai","service":"ka_antarkota_priangan","line":"PN","osm_id":"node/1229557268","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:PN06', 'PN06', 'Tasikmalaya', 'ka_lokal', 'bandung_raya', -7.322232, 108.223938, '{"operator":"kai","service":"ka_antarkota_priangan","line":"PN","osm_id":"node/1229612698","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:PN07', 'PN07', 'Ciamis', 'ka_lokal', 'bandung_raya', -7.329300, 108.356133, '{"operator":"kai","service":"ka_antarkota_priangan","line":"PN","osm_id":"node/1229613016","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:ka:PN08', 'PN08', 'Banjar', 'ka_lokal', 'bandung_raya', -7.376233, 108.542335, '{"operator":"kai","service":"ka_antarkota_priangan","line":"PN","osm_id":"node/11290494430","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046327', 'TC01', 'Terminal Harjamukti', 'trans_cirebon', 'bandung_raya', -6.738968, 108.553629, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046327","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046328', 'TC02', 'Hotel Sapadia', 'trans_cirebon', 'bandung_raya', -6.741010, 108.552597, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046328","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046261', 'TC03', 'Baznas', 'trans_cirebon', 'bandung_raya', -6.741299, 108.546494, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046261","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046341', 'TC04', 'Pasar Harjamukti (Mega Baja)', 'trans_cirebon', 'bandung_raya', -6.747473, 108.542003, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046341","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046330', 'TC05', 'SDN Penggung Utara', 'trans_cirebon', 'bandung_raya', -6.747782, 108.545181, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046330","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046280', 'TC06', 'Perum Buana Kalijaga', 'trans_cirebon', 'bandung_raya', -6.746481, 108.549727, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046280","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046278', 'TC07', 'Wisata Kalijaga Monyet', 'trans_cirebon', 'bandung_raya', -6.748122, 108.551491, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046278","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046276', 'TC08', 'SD Pesantren', 'trans_cirebon', 'bandung_raya', -6.751936, 108.550939, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046276","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046274', 'TC09', 'KUA Kec. Harjamukti', 'trans_cirebon', 'bandung_raya', -6.754281, 108.548902, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046274","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046271', 'TC10', 'Lapangan Kebon Pelok', 'trans_cirebon', 'bandung_raya', -6.756617, 108.547169, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046271","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046268', 'TC11', 'SDN Argapura', 'trans_cirebon', 'bandung_raya', -6.759779, 108.545755, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046268","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046266', 'TC12', 'Kelurahan Argasunya', 'trans_cirebon', 'bandung_raya', -6.767414, 108.548268, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046266","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046264', 'TC13', 'Pertigaan Kopi Luhur', 'trans_cirebon', 'bandung_raya', -6.785588, 108.539805, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046264","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046270', 'TC14', 'Andalus City', 'trans_cirebon', 'bandung_raya', -6.756124, 108.546259, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046270","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046333', 'TC15', 'Pasar Harjamukti', 'trans_cirebon', 'bandung_raya', -6.747667, 108.541748, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046333","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046337', 'TC16', 'Masjid Pasar Harjamukti', 'trans_cirebon', 'bandung_raya', -6.745310, 108.542833, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046337","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046340', 'TC17', 'Apotek Pratama 2', 'trans_cirebon', 'bandung_raya', -6.744851, 108.541559, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046340","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046336', 'TC18', 'RS Medimas', 'trans_cirebon', 'bandung_raya', -6.743215, 108.540279, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046336","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046335', 'TC19', 'STTC', 'trans_cirebon', 'bandung_raya', -6.740440, 108.542914, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046335","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046344', 'TC20', 'A.S.S Mall', 'trans_cirebon', 'bandung_raya', -6.737725, 108.542851, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046344","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046334', 'TC21', 'Monumen Juang', 'trans_cirebon', 'bandung_raya', -6.733958, 108.540912, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046334","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046325', 'TC22', 'BBWS Cimanuk Cisanggarung', 'trans_cirebon', 'bandung_raya', -6.730517, 108.542080, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046325","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046324', 'TC23', 'SMK Veteran', 'trans_cirebon', 'bandung_raya', -6.729109, 108.546732, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046324","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046322', 'TC24', 'Disnaker', 'trans_cirebon', 'bandung_raya', -6.726564, 108.550159, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046322","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046320', 'TC25', 'SMKN 2 Cirebon', 'trans_cirebon', 'bandung_raya', -6.723613, 108.550243, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046320","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046318', 'TC26', 'CSB Mall', 'trans_cirebon', 'bandung_raya', -6.718085, 108.550500, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046318","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046316', 'TC27', 'SMAN 2 Cirebon', 'trans_cirebon', 'bandung_raya', -6.714664, 108.550659, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046316","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046314', 'TC28', 'Grage Mall', 'trans_cirebon', 'bandung_raya', -6.713742, 108.551916, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046314","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046312', 'TC29', 'Bubursop Mang Kapi', 'trans_cirebon', 'bandung_raya', -6.715311, 108.555080, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046312","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046310', 'TC30', 'Plang Toko Oleh-oleh Pangestu', 'trans_cirebon', 'bandung_raya', -6.715543, 108.559325, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046310","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046308', 'TC31', 'PGC', 'trans_cirebon', 'bandung_raya', -6.713065, 108.561711, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046308","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046306', 'TC32', 'SDN Kebon Baru', 'trans_cirebon', 'bandung_raya', -6.709462, 108.561961, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046306","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046304', 'TC33', 'Dinas Perikanan dan Kelautan', 'trans_cirebon', 'bandung_raya', -6.710734, 108.565536, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046304","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046302', 'TC34', 'RS Pelabuhan', 'trans_cirebon', 'bandung_raya', -6.713664, 108.567078, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046302","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046300', 'TC35', 'Taman Kebumen', 'trans_cirebon', 'bandung_raya', -6.719887, 108.570673, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046300","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046298', 'TC36', 'SMPN 10 Cirebon', 'trans_cirebon', 'bandung_raya', -6.723786, 108.571392, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046298","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046296', 'TC37', 'Sekolah Advent', 'trans_cirebon', 'bandung_raya', -6.724020, 108.569740, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046296","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046294', 'TC38', 'Keraton Kacirebonan', 'trans_cirebon', 'bandung_raya', -6.724459, 108.565251, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046294","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046292', 'TC39', 'Tiki Jagasatru', 'trans_cirebon', 'bandung_raya', -6.725903, 108.564285, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046292","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046289', 'TC40', 'Indomaret Kutagara', 'trans_cirebon', 'bandung_raya', -6.728224, 108.565101, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046289","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046287', 'TC41', 'Pintu Belakang Perum Pegambiran Residence', 'trans_cirebon', 'bandung_raya', -6.732722, 108.564783, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046287","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046286', 'TC42', 'Libra Jaya', 'trans_cirebon', 'bandung_raya', -6.736443, 108.563416, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046286","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046284', 'TC43', 'RM Sehati', 'trans_cirebon', 'bandung_raya', -6.741995, 108.562205, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046284","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE),
  ('bdg:tc:node:13098046282', 'TC44', 'SMPN 8 Cirebon', 'trans_cirebon', 'bandung_raya', -6.741128, 108.555663, '{"operator":"trans_cirebon","corridors":["TC-K2"],"osm_id":"node/13098046282","osm_relation":"rel/19526732","distance_source":"haversine_osm"}'::jsonb, TRUE)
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
-- 4. Routes: GJ, PN, TC-K2 (3 routes in bandung_raya)
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('bdg:ka:gunungjati', 'GJ', 'KA Gunungjati / Cakrabuana (Gambir – Cirebon)', 'ka_lokal', 'bandung_raya', '#1D4ED8', 150.0, 30.0, TRUE),
  ('bdg:ka:pangandaran', 'PN', 'KA Pangandaran (Bandung – Tasikmalaya – Banjar)', 'ka_lokal', 'bandung_raya', '#1D4ED8', 240.0, 31.0, TRUE),
  ('bdg:tc:k2', 'TC-K2', 'BRT Trans Cirebon Koridor 2 (Terminal Harjamukti – Pusat Kota – Keraton Kacirebonan)', 'trans_cirebon', 'bandung_raya', '#92400E', 20.0, 2.0, TRUE)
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
-- 5. Route stops (idempotent replace for GJ, PN, TC-K2)
-- ---------------------------------------------------------------------------
DELETE FROM route_stops
WHERE route_id IN (
  SELECT id FROM routes WHERE external_id IN ('bdg:ka:gunungjati', 'bdg:ka:pangandaran', 'bdg:tc:k2')
);

WITH rs_data(route_ext, stop_ext, dir_id, seq, dist_prev, cum_dist, est_min) AS (
  VALUES
    ('bdg:ka:gunungjati', 'bdg:ka:GJ01', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ02', 0, 2, 19.73, 19.73, 27.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ03', 0, 3, 54.26, 73.99, 45.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ04', 0, 4, 39.92, 113.91, 32.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ05', 0, 5, 13.70, 127.61, 13.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ06', 0, 6, 40.41, 168.02, 33.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ07', 0, 7, 37.75, 205.77, 30.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ07', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ06', 1, 2, 37.75, 37.75, 30.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ05', 1, 3, 40.41, 78.16, 33.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ04', 1, 4, 13.70, 91.86, 13.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ03', 1, 5, 39.92, 131.78, 32.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ02', 1, 6, 54.26, 186.04, 45.00),
    ('bdg:ka:gunungjati', 'bdg:ka:GJ01', 1, 7, 19.73, 205.77, 27.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN01', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN02', 0, 2, 5.01, 5.01, 10.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN03', 0, 3, 33.14, 38.15, 52.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN04', 0, 4, 8.96, 47.11, 16.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN05', 0, 5, 13.39, 60.50, 32.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN06', 0, 6, 28.84, 89.34, 52.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN07', 0, 7, 14.60, 103.94, 24.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN08', 0, 8, 21.19, 125.13, 34.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN08', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN07', 1, 2, 21.19, 21.19, 34.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN06', 1, 3, 14.60, 35.79, 24.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN05', 1, 4, 28.84, 64.63, 52.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN04', 1, 5, 13.39, 78.02, 32.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN03', 1, 6, 8.96, 86.98, 16.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN02', 1, 7, 33.14, 120.12, 52.00),
    ('bdg:ka:pangandaran', 'bdg:ka:PN01', 1, 8, 5.01, 125.13, 10.00),
    ('bdg:tc:k2', 'bdg:tc:node:13098046327', 0, 1, 0.00, 0.00, 0.00),
    ('bdg:tc:k2', 'bdg:tc:node:13098046328', 0, 2, 0.25, 0.25, 1.35),
    ('bdg:tc:k2', 'bdg:tc:node:13098046261', 0, 3, 0.67, 0.92, 2.78),
    ('bdg:tc:k2', 'bdg:tc:node:13098046341', 0, 4, 0.85, 1.77, 3.40),
    ('bdg:tc:k2', 'bdg:tc:node:13098046330', 0, 5, 0.35, 2.12, 1.69),
    ('bdg:tc:k2', 'bdg:tc:node:13098046280', 0, 6, 0.52, 2.64, 2.27),
    ('bdg:tc:k2', 'bdg:tc:node:13098046278', 0, 7, 0.27, 2.91, 1.42),
    ('bdg:tc:k2', 'bdg:tc:node:13098046276', 0, 8, 0.43, 3.34, 1.97),
    ('bdg:tc:k2', 'bdg:tc:node:13098046274', 0, 9, 0.34, 3.68, 1.66),
    ('bdg:tc:k2', 'bdg:tc:node:13098046271', 0, 10, 0.32, 4.00, 1.59),
    ('bdg:tc:k2', 'bdg:tc:node:13098046268', 0, 11, 0.38, 4.38, 1.80),
    ('bdg:tc:k2', 'bdg:tc:node:13098046266', 0, 12, 0.89, 5.27, 3.53),
    ('bdg:tc:k2', 'bdg:tc:node:13098046264', 0, 13, 2.23, 7.50, 8.10),
    ('bdg:tc:k2', 'bdg:tc:node:13098046270', 0, 14, 3.35, 10.85, 11.92),
    ('bdg:tc:k2', 'bdg:tc:node:13098046333', 0, 15, 1.06, 11.91, 4.11),
    ('bdg:tc:k2', 'bdg:tc:node:13098046337', 0, 16, 0.29, 12.20, 1.49),
    ('bdg:tc:k2', 'bdg:tc:node:13098046340', 0, 17, 0.15, 12.35, 1.01),
    ('bdg:tc:k2', 'bdg:tc:node:13098046336', 0, 18, 0.23, 12.58, 1.28),
    ('bdg:tc:k2', 'bdg:tc:node:13098046335', 0, 19, 0.42, 13.00, 1.93),
    ('bdg:tc:k2', 'bdg:tc:node:13098046344', 0, 20, 0.30, 13.30, 1.52),
    ('bdg:tc:k2', 'bdg:tc:node:13098046334', 0, 21, 0.47, 13.77, 2.10),
    ('bdg:tc:k2', 'bdg:tc:node:13098046325', 0, 22, 0.40, 14.17, 1.86),
    ('bdg:tc:k2', 'bdg:tc:node:13098046324', 0, 23, 0.54, 14.71, 2.34),
    ('bdg:tc:k2', 'bdg:tc:node:13098046322', 0, 24, 0.47, 15.18, 2.10),
    ('bdg:tc:k2', 'bdg:tc:node:13098046320', 0, 25, 0.33, 15.51, 1.63),
    ('bdg:tc:k2', 'bdg:tc:node:13098046318', 0, 26, 0.62, 16.13, 2.61),
    ('bdg:tc:k2', 'bdg:tc:node:13098046316', 0, 27, 0.38, 16.51, 1.80),
    ('bdg:tc:k2', 'bdg:tc:node:13098046314', 0, 28, 0.17, 16.68, 1.08),
    ('bdg:tc:k2', 'bdg:tc:node:13098046312', 0, 29, 0.39, 17.07, 1.83),
    ('bdg:tc:k2', 'bdg:tc:node:13098046310', 0, 30, 0.47, 17.54, 2.10),
    ('bdg:tc:k2', 'bdg:tc:node:13098046308', 0, 31, 0.38, 17.92, 1.80),
    ('bdg:tc:k2', 'bdg:tc:node:13098046306', 0, 32, 0.40, 18.32, 1.86),
    ('bdg:tc:k2', 'bdg:tc:node:13098046304', 0, 33, 0.42, 18.74, 1.93),
    ('bdg:tc:k2', 'bdg:tc:node:13098046302', 0, 34, 0.37, 19.11, 1.76),
    ('bdg:tc:k2', 'bdg:tc:node:13098046300', 0, 35, 0.80, 19.91, 3.23),
    ('bdg:tc:k2', 'bdg:tc:node:13098046298', 0, 36, 0.44, 20.35, 2.00),
    ('bdg:tc:k2', 'bdg:tc:node:13098046296', 0, 37, 0.18, 20.53, 1.11),
    ('bdg:tc:k2', 'bdg:tc:node:13098046294', 0, 38, 0.50, 21.03, 2.20),
    ('bdg:tc:k2', 'bdg:tc:node:13098046292', 0, 39, 0.19, 21.22, 1.15),
    ('bdg:tc:k2', 'bdg:tc:node:13098046289', 0, 40, 0.27, 21.49, 1.42),
    ('bdg:tc:k2', 'bdg:tc:node:13098046287', 0, 41, 0.50, 21.99, 2.20),
    ('bdg:tc:k2', 'bdg:tc:node:13098046286', 0, 42, 0.44, 22.43, 2.00),
    ('bdg:tc:k2', 'bdg:tc:node:13098046284', 0, 43, 0.63, 23.06, 2.65),
    ('bdg:tc:k2', 'bdg:tc:node:13098046282', 0, 44, 0.73, 23.79, 2.99),
    ('bdg:tc:k2', 'bdg:tc:node:13098046282', 1, 1, 0.00, 0.00, 0.00),
    ('bdg:tc:k2', 'bdg:tc:node:13098046327', 1, 2, 0.33, 0.33, 1.63)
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
      'bdg:ka:gunungjati', 'all', 340, 1320, 150.0, FALSE,
      'PT KAI Gapeka 2025 / Access by KAI', 'https://booking.kai.id/', DATE '2026-12-07',
      'Jadwal harian KA Gunungjati & KA Cakrabuana lintas Gambir – Cirebon (05:40–22:00 WIB, ~4-5 perjalanan/hari/arah).'
    ),
    (
      'bdg:ka:pangandaran', 'all', 540, 1350, 240.0, FALSE,
      'PT KAI Gapeka 2025 / Access by KAI', 'https://booking.kai.id/', DATE '2026-12-07',
      'Jadwal harian KA Pangandaran lintas Bandung – Tasikmalaya – Banjar (09:00–22:30 WIB).'
    ),
    (
      'bdg:tc:k2', 'all', 360, 1080, 20.0, TRUE,
      'Dishub Kota Cirebon / OpenStreetMap rel/19526732', 'https://www.openstreetmap.org/relation/19526732', DATE '2026-12-07',
      'Jam layanan BRT Trans Cirebon Koridor 2 (06:00–18:00 WIB, estimasi headway ~20 menit; catatan: Dishub Kota Cirebon sempat menghentikan operasional sementara sejak Jan 2026 untuk penataan BLUD).'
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
-- 7. Verified walking transfers (strictly <= 450 m in PostGIS; NO fake walk transfer at Cirebon)
-- ---------------------------------------------------------------------------
WITH tx(from_ext, to_ext, walk_m, walk_min, notes) AS (
  VALUES
    -- GJ01 Gambir <-> TransJakarta Gambir & Gambir 2 (228m & 256m)
    ('bdg:ka:GJ01', 'tj:G00113', 228, 4.0, 'Jalan kaki ~228 m antara Stasiun Gambir dan Halte TransJakarta Gambir'),
    ('bdg:ka:GJ01', 'tj:G00123', 256, 4.0, 'Jalan kaki ~256 m antara Stasiun Gambir dan Halte TransJakarta Gambir 2'),
    -- GJ02 Bekasi <-> KRL Bekasi (krl:C21) & Trans Bekasi Keren (0m)
    ('bdg:ka:GJ02', 'krl:C21', 0, 3.0, 'Transit peron di Stasiun Bekasi antara KRL Cikarang dan KA Gunungjati / Cakrabuana'),
    ('bdg:ka:GJ02', 'bodetabek:tb:node:3469731328', 0, 3.0, 'Transit di area Stasiun Bekasi antara Trans Bekasi Keren dan KA Gunungjati / Cakrabuana'),
    -- GJ03 Cikampek <-> KA Walahar Cikampek (jkt:ka:LW08, 0m)
    ('bdg:ka:GJ03', 'jkt:ka:LW08', 0, 3.0, 'Transit peron di Stasiun Cikampek antara KA Walahar dan KA Gunungjati / Cakrabuana'),
    -- PN01 Bandung <-> Commuter Line Bandung Raya, KA Feeder Whoosh, & MJT (0m–287m)
    ('bdg:ka:PN01', 'bdg:ka:BD', 0, 3.0, 'Transit peron di Stasiun Bandung antara Commuter Line Bandung Raya dan KA Pangandaran'),
    ('bdg:ka:PN01', 'bdg:whoosh:WF03', 0, 3.0, 'Transit di Stasiun Bandung antara KA Feeder Whoosh dan KA Pangandaran'),
    ('bdg:ka:PN01', 'bdg:mjt:node:11138593921', 197, 3.0, 'Jalan kaki ~197 m antara Stasiun Bandung (KA Pangandaran) dan Halte MJT Stasiun Bandung'),
    ('bdg:ka:PN01', 'bdg:mjt:node:7835804493', 200, 3.0, 'Jalan kaki ~200 m antara Stasiun Bandung (KA Pangandaran) dan Halte MJT Stasiun Hall'),
    ('bdg:ka:PN01', 'bdg:mjt:node:10778347105', 287, 4.0, 'Jalan kaki ~287 m antara Stasiun Bandung (KA Pangandaran) dan Halte MJT Stasiun Timur'),
    -- PN02 Kiaracondong <-> Commuter Line Bandung Raya Kiaracondong (0m)
    ('bdg:ka:PN02', 'bdg:ka:KAC', 0, 3.0, 'Transit peron di Stasiun Kiaracondong antara Commuter Line Bandung Raya dan KA Pangandaran'),
    -- PN03 Leles <-> Commuter Line Garut Leles (0m)
    ('bdg:ka:PN03', 'bdg:ka:GR03', 0, 3.0, 'Transit peron di Stasiun Leles antara Commuter Line Garut dan KA Pangandaran'),
    -- PN04 Cibatu <-> Commuter Line Garut Cibatu (0m)
    ('bdg:ka:PN04', 'bdg:ka:GR06', 0, 3.0, 'Transit peron di Stasiun Cibatu antara Commuter Line Garut dan KA Pangandaran')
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
    'jbr-ka-pantura', 'ka_lokal', 'bandung_raya',
    'KA Gunungjati / Cakrabuana (Pantura Jabar)',
    'PT KAI (Access by KAI) & OpenStreetMap (Nominatim/Overpass)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (PT KAI)',
    DATE '2026-12-07',
    '7 stasiun nyata Pantura Jabar (Gambir, Bekasi, Cikampek, Pegadenbaru, Haurgeulis, Jatibarang, Cirebon). Tarif acuan Ekonomi mulai Rp150.000 (estimasi); pesan tiket di Access by KAI.',
    'data/jabar_pantura_priangan_sources.md',
    'verified'
  ),
  (
    'jbr-ka-pangandaran', 'ka_lokal', 'bandung_raya',
    'KA Pangandaran (Priangan Timur)',
    'PT KAI (Access by KAI) & OpenStreetMap (Nominatim/Overpass)',
    'https://www.openstreetmap.org/',
    'ODbL 1.0 (OSM) / Public Fare Information (PT KAI)',
    DATE '2026-12-07',
    '8 stasiun nyata Priangan Timur (Bandung, Kiaracondong, Leles, Cibatu, Cipeundeuy, Tasikmalaya, Ciamis, Banjar). Tarif acuan Ekonomi Bandung–Banjar mulai Rp100.000 (estimasi); pesan tiket di Access by KAI.',
    'data/jabar_pantura_priangan_sources.md',
    'verified'
  ),
  (
    'jbr-trans-cirebon', 'trans_cirebon', 'bandung_raya',
    'BRT Trans Cirebon (Koridor 2)',
    'OpenStreetMap (rel/19526732) & Dishub Kota Cirebon',
    'https://www.openstreetmap.org/relation/19526732',
    'ODbL 1.0 (OSM) / Public Transit Information (Dishub Kota Cirebon)',
    DATE '2026-12-07',
    '44 halte nyata Koridor 2 (loop Terminal Harjamukti – CSB Mall – Grage Mall – PGC – Keraton Kacirebonan), tarif flat Rp5.000. Tidak ada transfer jalan kaki palsu ke Stasiun Cirebon Kejaksan (861 m > 450 m). Catatan: Dishub Kota Cirebon menghentikan sementara operasional sejak Jan 2026 untuk penataan BLUD.',
    'data/jabar_pantura_priangan_sources.md',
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
