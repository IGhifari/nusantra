-- Migration 024: Add Kereta Cepat Whoosh (WH) & KA Feeder Whoosh (WF)
--   - Expands mode CHECK constraints across stops, routes, fares, data_sources to add 'whoosh'
--   - Whoosh (WH): 4 OSM-verified stations: Halim & Karawang (jabodetabek),
--     Padalarang & Tegalluar Summarecon (bandung_raya); dynamic fares (fare_estimated=true),
--     06:00-21:00 WIB (~30m headway), ~32 min Halim-Padalarang, ~47 min Halim-Tegalluar
--   - KA Feeder Whoosh (WF): 3 OSM-verified stations: Padalarang, Cimahi, Bandung (bandung_raya),
--     Rp0 free for Whoosh ticket holders only (restricted in pathfinder.js to trips riding WH),
--     06:00-21:30 WIB (~20m headway), ~19 min Padalarang-Bandung
--   - Verified walking transfers <= 450m only (no artificial walk transfers for WH02 Karawang 11.1km or WH04 Tegalluar 1.66km)
-- Idempotent: safe to run multiple times via db/scripts/migrate.mjs and db/scripts/load-all.sh.
-- Sources verified 2026-12-06 (see data/whoosh_sources.md):
--   - Coordinates: OpenStreetMap Nominatim (ODbL 1.0)
--   - Operations & fares: PT KCIC (Whoosh) & PT KAI (KA Feeder Whoosh)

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
      AND pg_get_constraintdef(oid) LIKE '%whoosh%'
  ) THEN
    ALTER TABLE stops DROP CONSTRAINT IF EXISTS stops_mode_check;
    ALTER TABLE stops
      ADD CONSTRAINT stops_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'routes'::regclass
      AND conname = 'routes_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%whoosh%'
  ) THEN
    ALTER TABLE routes DROP CONSTRAINT IF EXISTS routes_mode_check;
    ALTER TABLE routes
      ADD CONSTRAINT routes_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'fares'::regclass
      AND conname = 'fares_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%whoosh%'
  ) THEN
    ALTER TABLE fares DROP CONSTRAINT IF EXISTS fares_mode_check;
    ALTER TABLE fares
      ADD CONSTRAINT fares_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'data_sources'::regclass
      AND conname = 'data_sources_mode_check'
      AND pg_get_constraintdef(oid) LIKE '%whoosh%'
  ) THEN
    ALTER TABLE data_sources DROP CONSTRAINT IF EXISTS data_sources_mode_check;
    ALTER TABLE data_sources
      ADD CONSTRAINT data_sources_mode_check
      CHECK (mode IN ('krl', 'transjakarta', 'mrt', 'lrt', 'ka_lokal', 'mjt', 'krl_diy', 'ka_yia', 'trans_jogja', 'bus_bodetabek', 'whoosh', 'all'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Fares (mode = whoosh; dynamic estimates for WH, Rp0 integrated for WF)
-- ---------------------------------------------------------------------------
INSERT INTO fares (
  code, mode, region_code, service_name, scheme,
  base_fare_idr, base_distance_km, step_fare_idr, step_distance_km, max_fare_idr,
  active_hours, valid_from, valid_to, is_active, notes
) VALUES
  (
    'JKT-WHOOSH', 'whoosh', 'jabodetabek',
    'Kereta Cepat Whoosh (Halim – Karawang – Padalarang – Tegalluar)', 'flat',
    250000, NULL, 0, NULL, 350000,
    '06:00-21:00', DATE '2024-02-01', NULL, TRUE,
    'Tarif dinamis Whoosh KCIC Premium Economy (estimasi mulai Rp125.000 Halim↔Karawang, Rp250.000 Halim↔Padalarang/Tegalluar [kisaran Rp150.000–Rp350.000], Rp175.000 Karawang↔Padalarang/Tegalluar, Rp75.000 Padalarang↔Tegalluar). Pesan tiket di ticket.kcic.co.id / aplikasi Whoosh. Non-JakLingko.'
  ),
  (
    'BDG-WHOOSH', 'whoosh', 'bandung_raya',
    'Kereta Cepat Whoosh (Padalarang – Tegalluar Summarecon)', 'flat',
    75000, NULL, 0, NULL, 100000,
    '06:00-21:00', DATE '2024-02-01', NULL, TRUE,
    'Tarif dinamis Whoosh KCIC segmen Bandung Raya (Padalarang ↔ Tegalluar Summarecon) estimasi mulai Rp75.000. Pesan tiket di ticket.kcic.co.id / aplikasi Whoosh. Non-JakLingko.'
  ),
  (
    'BDG-WHOOSH-FEEDER', 'whoosh', 'bandung_raya',
    'KA Feeder Whoosh (Padalarang – Cimahi – Bandung)', 'flat',
    0, NULL, 0, NULL, 0,
    '06:00-21:30', DATE '2023-10-17', NULL, TRUE,
    'Tarif Rp0 (gratis khusus pemegang tiket Kereta Cepat Whoosh relasi dari/ke Stasiun Padalarang). Tidak tersedia untuk penumpang lokal tanpa tiket Whoosh.'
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
-- 3. Stops: Whoosh WH (4 stations) & KA Feeder WF (3 stations)
-- ---------------------------------------------------------------------------
INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active) VALUES
  -- Whoosh (WH) — Jabodetabek (2 stations)
  ('jkt:whoosh:WH01', 'WH01', 'Halim (Whoosh)', 'whoosh', 'jabodetabek', -6.245613, 106.884624, '{"operator":"kcic","service":"whoosh","line":"whoosh","osm_id":"way/1213782524","distance_source":"haversine_osm","notes":"Terhubung skybridge ke Stasiun LRT Jabodebek Halim (~276m)"}'::jsonb, TRUE),
  ('jkt:whoosh:WH02', 'WH02', 'Karawang (Whoosh)', 'whoosh', 'jabodetabek', -6.364438, 107.219357, '{"operator":"kcic","service":"whoosh","line":"whoosh","osm_id":"way/917251096","distance_source":"haversine_osm","notes":"Jarak ke Stasiun Karawang KAI >11 km; akses lanjutan via shuttle/kendaraan daring"}'::jsonb, TRUE),
  -- Whoosh (WH) — Bandung Raya (2 stations)
  ('bdg:whoosh:WH03', 'WH03', 'Padalarang (Whoosh)', 'whoosh', 'bandung_raya', -6.842864, 107.496612, '{"operator":"kcic","service":"whoosh","line":"whoosh","osm_id":"node/11536873493","distance_source":"haversine_osm","notes":"Terpadu dengan KA Feeder Whoosh (WF01), Commuter Line Bandung Raya (PDL), Lintas Garut (CG10), dan Halte MJT K2"}'::jsonb, TRUE),
  ('bdg:whoosh:WH04', 'WH04', 'Tegalluar Summarecon (Whoosh)', 'whoosh', 'bandung_raya', -6.963812, 107.714698, '{"operator":"kcic","service":"whoosh","line":"whoosh","osm_id":"node/5851210256","distance_source":"haversine_osm","notes":"Jarak ke Stasiun Cimekar ~1,66 km; akses lanjutan via shuttle DAMRI / kendaraan daring"}'::jsonb, TRUE),
  -- KA Feeder Whoosh (WF) — Bandung Raya (3 stations)
  ('bdg:whoosh:WF01', 'WF01', 'Padalarang (KA Feeder)', 'whoosh', 'bandung_raya', -6.842266, 107.496909, '{"operator":"kai_feeder","service":"whoosh_feeder","line":"whoosh_feeder","osm_id":"node/10693460259","distance_source":"haversine_osm","notes":"Khusus pemegang tiket Whoosh (gratis Rp0)"}'::jsonb, TRUE),
  ('bdg:whoosh:WF02', 'WF02', 'Cimahi (KA Feeder)', 'whoosh', 'bandung_raya', -6.885879, 107.536037, '{"operator":"kai_feeder","service":"whoosh_feeder","line":"whoosh_feeder","osm_id":"node/3370786793","distance_source":"haversine_osm","notes":"Khusus pemegang tiket Whoosh (gratis Rp0); satu kompleks Stasiun Cimahi"}'::jsonb, TRUE),
  ('bdg:whoosh:WF03', 'WF03', 'Bandung (KA Feeder)', 'whoosh', 'bandung_raya', -6.914258, 107.602124, '{"operator":"kai_feeder","service":"whoosh_feeder","line":"whoosh_feeder","osm_id":"node/10693460294","distance_source":"haversine_osm","notes":"Khusus pemegang tiket Whoosh (gratis Rp0); terhubung Stasiun Bandung & Halte MJT"}'::jsonb, TRUE)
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
-- 4. Routes:
--    - jkt:whoosh:main (jabodetabek, WH01..WH04 full cross-region & Halim-Karawang)
--    - bdg:whoosh:padalarang-tegalluar (bandung_raya, WH03..WH04 intra-Bandung Raya)
--    - bdg:whoosh:feeder (bandung_raya, WF01..WF03 KA Feeder Whoosh)
-- ---------------------------------------------------------------------------
INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active) VALUES
  ('jkt:whoosh:main', 'WH', 'Kereta Cepat Whoosh (Halim – Tegalluar)', 'whoosh', 'jabodetabek', '#9F1239', 30.00, 15.67, TRUE),
  ('bdg:whoosh:padalarang-tegalluar', 'WH', 'Kereta Cepat Whoosh (Padalarang – Tegalluar)', 'whoosh', 'bandung_raya', '#9F1239', 30.00, 15.00, TRUE),
  ('bdg:whoosh:feeder', 'WF', 'KA Feeder Whoosh (Padalarang – Bandung)', 'whoosh', 'bandung_raya', '#9F1239', 20.00, 9.50, TRUE)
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
-- 5. Route Stops (bidirectional sequences with realistic KCIC & Feeder times)
-- ---------------------------------------------------------------------------
WITH seed_route_stops (route_ext_id, stop_ext_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev) AS (
  VALUES
    -- jkt:whoosh:main Direction 0: Halim -> Karawang -> Padalarang -> Tegalluar (47 min total, 32 min Halim-Padalarang)
    ('jkt:whoosh:main', 'jkt:whoosh:WH01', 0, 1,  0.00,   0.00,  0.00),
    ('jkt:whoosh:main', 'jkt:whoosh:WH02', 0, 2, 39.28,  39.28, 15.00),
    ('jkt:whoosh:main', 'bdg:whoosh:WH03', 0, 3, 61.38, 100.66, 17.00),
    ('jkt:whoosh:main', 'bdg:whoosh:WH04', 0, 4, 27.58, 128.24, 15.00),
    -- jkt:whoosh:main Direction 1: Tegalluar -> Padalarang -> Karawang -> Halim
    ('jkt:whoosh:main', 'bdg:whoosh:WH04', 1, 1,  0.00,   0.00,  0.00),
    ('jkt:whoosh:main', 'bdg:whoosh:WH03', 1, 2, 27.58,  27.58, 15.00),
    ('jkt:whoosh:main', 'jkt:whoosh:WH02', 1, 3, 61.38,  88.96, 17.00),
    ('jkt:whoosh:main', 'jkt:whoosh:WH01', 1, 4, 39.28, 128.24, 15.00),
    -- bdg:whoosh:padalarang-tegalluar Direction 0 & 1 (15 min)
    ('bdg:whoosh:padalarang-tegalluar', 'bdg:whoosh:WH03', 0, 1,  0.00,  0.00,  0.00),
    ('bdg:whoosh:padalarang-tegalluar', 'bdg:whoosh:WH04', 0, 2, 27.58, 27.58, 15.00),
    ('bdg:whoosh:padalarang-tegalluar', 'bdg:whoosh:WH04', 1, 1,  0.00,  0.00,  0.00),
    ('bdg:whoosh:padalarang-tegalluar', 'bdg:whoosh:WH03', 1, 2, 27.58, 27.58, 15.00),
    -- bdg:whoosh:feeder Direction 0: Padalarang -> Cimahi -> Bandung (19 min total)
    ('bdg:whoosh:feeder', 'bdg:whoosh:WF01', 0, 1, 0.00,  0.00,  0.00),
    ('bdg:whoosh:feeder', 'bdg:whoosh:WF02', 0, 2, 6.49,  6.49,  9.00),
    ('bdg:whoosh:feeder', 'bdg:whoosh:WF03', 0, 3, 7.95, 14.44, 10.00),
    -- bdg:whoosh:feeder Direction 1: Bandung -> Cimahi -> Padalarang (19 min total)
    ('bdg:whoosh:feeder', 'bdg:whoosh:WF03', 1, 1, 0.00,  0.00,  0.00),
    ('bdg:whoosh:feeder', 'bdg:whoosh:WF02', 1, 2, 7.95,  7.95, 10.00),
    ('bdg:whoosh:feeder', 'bdg:whoosh:WF01', 1, 3, 6.49, 14.44,  9.00)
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
-- 6. Route Service Windows (Whoosh 06:00-21:00 WIB; KA Feeder 06:00-21:30 WIB)
-- ---------------------------------------------------------------------------
WITH seed_windows (
  route_ext_id, day_type, start_minute, end_minute, headway_minutes,
  is_assumed, source_name, source_url, verified_at, notes
) AS (
  VALUES
    ('jkt:whoosh:main', 'all', 360, 1260, 30.00, FALSE,
      'PT KCIC (Kereta Cepat Whoosh)', 'https://kcic.co.id', DATE '2026-12-06',
      'Operasional harian Kereta Cepat Whoosh 06:00–21:00 WIB (~30 mnt/keberangkatan; gerbang boarding dibuka 30 mnt & ditutup 5 mnt sebelum jadwal berangkat)'),
    ('bdg:whoosh:padalarang-tegalluar', 'all', 360, 1260, 30.00, FALSE,
      'PT KCIC (Kereta Cepat Whoosh)', 'https://kcic.co.id', DATE '2026-12-06',
      'Operasional harian Kereta Cepat Whoosh ruas Padalarang–Tegalluar 06:00–21:00 WIB'),
    ('bdg:whoosh:feeder', 'all', 360, 1290, 20.00, FALSE,
      'PT KAI Daop 2 Bandung & PT KCIC', 'https://kcic.co.id', DATE '2026-12-06',
      'Operasional KA Feeder Whoosh Padalarang–Cimahi–Bandung 06:00–21:30 WIB mengikuti jadwal kedatangan/keberangkatan Whoosh (gratis khusus pemegang tiket Whoosh)')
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
-- 7. Verified Walking Transfers (strictly <= 450m from PostGIS coordinates)
--    No artificial walk transfers for WH02 Karawang (11.1 km) or WH04 Tegalluar (1.66 km).
-- ---------------------------------------------------------------------------
WITH seed_transfers (from_ext_id, to_ext_id, walk_distance_m, walk_minutes, notes) AS (
  VALUES
    -- Jabodetabek: WH01 Halim <-> LRT Jabodebek Halim (276 m)
    ('jkt:whoosh:WH01', 'lrt:BK09', 276, 4.5,
      'Skybridge integrasi Stasiun Kereta Cepat Whoosh Halim ↔ Stasiun LRT Jabodebek Halim (~276 m)'),
    -- Bandung Raya: WH03 Padalarang hub (4 verified transfers <= 75 m)
    ('bdg:whoosh:WH03', 'bdg:whoosh:WF01', 74, 3.0,
      'Koridor terpadu Stasiun Whoosh Padalarang ↔ Peron KA Feeder Whoosh Padalarang (~74 m)'),
    ('bdg:whoosh:WH03', 'bdg:ka:PDL', 74, 3.0,
      'Transfer Stasiun Whoosh Padalarang ↔ Stasiun Padalarang Commuter Line Bandung Raya (~74 m)'),
    ('bdg:whoosh:WH03', 'bdg:ka:CG10', 74, 3.0,
      'Transfer Stasiun Whoosh Padalarang ↔ Stasiun Padalarang Commuter Line Garut (~74 m)'),
    ('bdg:whoosh:WH03', 'bdg:mjt:node:11536873493', 20, 1.5,
      'Transfer plaza Stasiun Whoosh Padalarang ↔ Halte MJT K2 Stasiun Kereta Cepat Padalarang (~20 m)'),
    -- Bandung Raya: WF02 Cimahi <-> Stasiun Cimahi (same station complex; nearest MJT is 897 m > 450 m)
    ('bdg:whoosh:WF02', 'bdg:ka:CMI', 50, 2.5,
      'Transfer antar-peron Stasiun Cimahi (KA Feeder Whoosh ↔ Commuter Line Bandung Raya, ~50 m)'),
    -- Bandung Raya: WF03 Bandung <-> Stasiun Bandung & 3 nearby MJT stops (<= 287 m)
    ('bdg:whoosh:WF03', 'bdg:ka:BD', 50, 2.5,
      'Transfer antar-peron Stasiun Bandung (KA Feeder Whoosh ↔ Commuter Line Bandung Raya, ~50 m)'),
    ('bdg:whoosh:WF03', 'bdg:mjt:node:11138593921', 197, 3.0,
      'Jalan kaki Stasiun Bandung (KA Feeder Whoosh) ↔ Halte MJT Stasiun Bandung (~197 m)'),
    ('bdg:whoosh:WF03', 'bdg:mjt:node:7835804493', 200, 3.0,
      'Jalan kaki Stasiun Bandung (KA Feeder Whoosh) ↔ Halte MJT Stasiun Hall (~200 m)'),
    ('bdg:whoosh:WF03', 'bdg:mjt:node:10778347105', 287, 4.0,
      'Jalan kaki Stasiun Bandung (KA Feeder Whoosh) ↔ Halte MJT Stasiun Timur (~287 m)')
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
-- 8. Data Source Attribution (Jabodetabek & Bandung Raya)
-- ---------------------------------------------------------------------------
INSERT INTO data_sources (
  code, mode, region_code, service_label, source_name, source_url,
  license, verified_at, coverage_notes, doc_path, status
) VALUES
  (
    'jkt-whoosh', 'whoosh', 'jabodetabek',
    'Kereta Cepat Whoosh (Halim – Karawang – Padalarang – Tegalluar)',
    'PT KCIC (Whoosh) & OpenStreetMap (Nominatim)',
    'https://kcic.co.id',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    '4/4 stasiun Whoosh (Halim & Karawang di Jabodetabek; Padalarang & Tegalluar Summarecon di Bandung Raya), tarif dinamis Premium Economy mulai Rp125.000–Rp250.000 (kisaran Rp150.000–Rp350.000 Halim–Bandung, estimasi), operasional 06:00–21:00 WIB. Pesan tiket di ticket.kcic.co.id / aplikasi Whoosh.',
    'data/whoosh_sources.md',
    'partial'
  ),
  (
    'bdg-whoosh', 'whoosh', 'bandung_raya',
    'Kereta Cepat Whoosh (Bandung Raya) & KA Feeder Whoosh',
    'PT KCIC, PT KAI Daop 2 Bandung & OpenStreetMap (Nominatim)',
    'https://kcic.co.id',
    'Informasi publik operator; koordinat ODbL 1.0 (OpenStreetMap)',
    DATE '2026-12-06',
    'Stasiun Whoosh Padalarang & Tegalluar Summarecon (estimasi Rp75.000) serta KA Feeder Whoosh Padalarang–Cimahi–Bandung (~19 mnt, Rp0 khusus pemegang tiket Whoosh, 06:00–21:30 WIB).',
    'data/whoosh_sources.md',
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
